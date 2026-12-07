import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

type MetricCallback = (metric: {
  name: string;
  value: number;
  rating: string;
  id: string;
  navigationType: string;
  attribution?: Record<string, unknown>;
}) => void;

const callbacks: Record<string, MetricCallback | null> = {
  LCP: null,
  INP: null,
  CLS: null,
};

vi.mock("web-vitals/attribution", () => ({
  onLCP: (cb: MetricCallback) => {
    callbacks.LCP = cb;
  },
  onINP: (cb: MetricCallback) => {
    callbacks.INP = cb;
  },
  onCLS: (cb: MetricCallback) => {
    callbacks.CLS = cb;
  },
}));

const apiTrackEventMock = vi.fn();
vi.mock("./analyticsApi", () => ({
  apiTrackEvent: (...args: unknown[]) => apiTrackEventMock(...args),
}));

import { initWebVitals } from "./webVitals";

describe("initWebVitals", () => {
  const originalPath = window.location.pathname + window.location.search;

  beforeEach(() => {
    apiTrackEventMock.mockClear();
    callbacks.LCP = null;
    callbacks.INP = null;
    callbacks.CLS = null;
  });

  afterEach(() => {
    window.history.replaceState({}, "", originalPath);
  });

  it("привязывает метрику к странице, где она измерена, а не к текущей", () => {
    window.history.replaceState({}, "", "/collections/best-books-2026");
    initWebVitals();

    // SPA-переход: пользователь уже на другой странице, но LCP относится к документу,
    // в котором загрузилось приложение.
    window.history.replaceState({}, "", "/books/oniksovyy-shtorm-rebekka-yarros");

    callbacks.LCP?.({
      name: "LCP",
      value: 528,
      rating: "good",
      id: "v6-test",
      navigationType: "navigate",
    });

    expect(apiTrackEventMock).toHaveBeenCalledWith(
      "web_vitals",
      expect.objectContaining({ name: "LCP", value: 528, rating: "good" }),
      "/collections/best-books-2026",
    );
  });

  it("передаёт поисковую строку страницы измерения", () => {
    window.history.replaceState({}, "", "/search?q=coffee");
    initWebVitals();
    window.history.replaceState({}, "", "/books/dune");

    callbacks.CLS?.({
      name: "CLS",
      value: 0.02,
      rating: "good",
      id: "v6-test-cls",
      navigationType: "navigate",
    });

    expect(apiTrackEventMock).toHaveBeenCalledWith(
      "web_vitals",
      expect.objectContaining({ name: "CLS" }),
      "/search?q=coffee",
    );
  });

  it("сохраняет точность CLS (не округляет до целого), а LCP/INP округляет до мс", () => {
    initWebVitals();

    callbacks.CLS?.({
      name: "CLS",
      value: 0.0234,
      rating: "good",
      id: "v6-cls",
      navigationType: "navigate",
    });
    callbacks.LCP?.({
      name: "LCP",
      value: 2500.6,
      rating: "good",
      id: "v6-lcp",
      navigationType: "navigate",
    });

    expect(apiTrackEventMock).toHaveBeenCalledWith(
      "web_vitals",
      expect.objectContaining({ name: "CLS", value: 0.023 }),
      expect.any(String),
    );
    expect(apiTrackEventMock).toHaveBeenCalledWith(
      "web_vitals",
      expect.objectContaining({ name: "LCP", value: 2501 }),
      expect.any(String),
    );
  });
});

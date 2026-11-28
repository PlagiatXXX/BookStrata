import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook } from "@testing-library/react";
import {
  MAX_DWELL_SECONDS,
  useBookPageDwellTime,
} from "./useBookPageDwellTime";

vi.mock("@/lib/analyticsApi", () => ({
  apiTrackEvent: vi.fn(),
  flushAnalyticsQueue: vi.fn(),
}));

vi.mock("@/lib/gtm", () => ({
  pushDataLayerEvent: vi.fn(),
}));

import { apiTrackEvent, flushAnalyticsQueue } from "@/lib/analyticsApi";

describe("useBookPageDwellTime", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("отправляет ab_book_exposure при старте и book_page_dwell при размонтировании", () => {
    const { unmount } = renderHook(() =>
      useBookPageDwellTime({
        slug: "dune",
        variant: "B",
        isOverride: false,
        enabled: true,
      }),
    );

    expect(apiTrackEvent).toHaveBeenCalledWith(
      "ab_book_exposure",
      {
        experiment: "book_page_comic_v1",
        variant: "B",
        slug: "dune",
      },
      "/books/dune",
    );

    vi.advanceTimersByTime(15_000);
    unmount();

    expect(apiTrackEvent).toHaveBeenCalledWith(
      "book_page_dwell",
      expect.objectContaining({
        experiment: "book_page_comic_v1",
        variant: "B",
        slug: "dune",
        activeSeconds: 15,
      }),
      "/books/dune",
    );
    expect(flushAnalyticsQueue).toHaveBeenCalled();
  });

  it("ставит таймер на паузу, когда вкладка скрыта (visibilityState = hidden)", () => {
    const { unmount } = renderHook(() =>
      useBookPageDwellTime({
        slug: "dune",
        variant: "A",
        isOverride: false,
        enabled: true,
      }),
    );

    // 10 секунд на видимой вкладке
    vi.advanceTimersByTime(10_000);

    // Пользователь переключился на другую вкладку на 60 секунд
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(60_000);

    // Вернулся ещё на 5 секунд
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    document.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(5_000);

    unmount();

    expect(apiTrackEvent).toHaveBeenCalledWith(
      "book_page_dwell",
      expect.objectContaining({
        variant: "A",
        activeSeconds: 15,
      }),
      "/books/dune",
    );
  });

  it("ограничивает активное время потолком MAX_DWELL_SECONDS (600 сек)", () => {
    const { unmount } = renderHook(() =>
      useBookPageDwellTime({
        slug: "dune",
        variant: "B",
        isOverride: false,
        enabled: true,
      }),
    );

    vi.advanceTimersByTime(1_200_000); // 20 минут
    unmount();

    expect(apiTrackEvent).toHaveBeenCalledWith(
      "book_page_dwell",
      expect.objectContaining({
        activeSeconds: MAX_DWELL_SECONDS,
      }),
      "/books/dune",
    );
  });

  it("не отправляет события при ручном ?ab_book оверрайде (isOverride = true)", () => {
    const { unmount } = renderHook(() =>
      useBookPageDwellTime({
        slug: "dune",
        variant: "B",
        isOverride: true,
        enabled: true,
      }),
    );

    vi.advanceTimersByTime(20_000);
    unmount();

    expect(apiTrackEvent).not.toHaveBeenCalled();
  });
});

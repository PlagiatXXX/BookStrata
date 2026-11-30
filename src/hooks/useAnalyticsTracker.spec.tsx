import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";

const apiTrackEventMock = vi.fn();
vi.mock("@/lib/analyticsApi", () => ({
  apiTrackEvent: (...args: unknown[]) => apiTrackEventMock(...args),
}));

vi.mock("@/lib/analyticsIdentity", () => ({
  getSessionContext: () => ({
    isNewSession: false,
    anonymousId: "anon-test",
    sessionId: "session-test",
  }),
}));

vi.mock("@/lib/gtm", () => ({
  pushDataLayerEvent: vi.fn(),
}));

vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: () => ({ isLoading: false }),
}));

import { useAnalyticsTracker } from "./useAnalyticsTracker";

function wrapper(path: string) {
  return ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
  );
}

describe("useAnalyticsTracker", () => {
  beforeEach(() => {
    apiTrackEventMock.mockClear();
    sessionStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T01:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    sessionStorage.clear();
  });

  it("отправляет page_view при первом просмотре", () => {
    renderHook(() => useAnalyticsTracker(), { wrapper: wrapper("/collections/best-books-2026") });

    expect(apiTrackEventMock).toHaveBeenCalledWith(
      "page_view",
      { path: "/collections/best-books-2026" },
      "/collections/best-books-2026",
    );
  });

  it("не дублирует page_view при повторном монтировании в течение окна (reload/bfcache)", () => {
    const first = renderHook(() => useAnalyticsTracker(), {
      wrapper: wrapper("/collections/best-books-2026"),
    });
    expect(apiTrackEventMock).toHaveBeenCalledTimes(1);
    first.unmount();

    // Имитация перезагрузки: новый экземпляр хука, sessionStorage сохраняется.
    renderHook(() => useAnalyticsTracker(), { wrapper: wrapper("/collections/best-books-2026") });

    expect(apiTrackEventMock).toHaveBeenCalledTimes(1);
  });

  it("отправляет page_view снова, когда окно дедупликации истекло", () => {
    const first = renderHook(() => useAnalyticsTracker(), {
      wrapper: wrapper("/collections/best-books-2026"),
    });
    first.unmount();

    vi.advanceTimersByTime(11_000);
    vi.setSystemTime(new Date("2026-12-01T01:00:11.000Z"));

    renderHook(() => useAnalyticsTracker(), { wrapper: wrapper("/collections/best-books-2026") });

    expect(apiTrackEventMock).toHaveBeenCalledTimes(2);
  });

  it("отправляет page_view для другого пути сразу", () => {
    const first = renderHook(() => useAnalyticsTracker(), {
      wrapper: wrapper("/collections/best-books-2026"),
    });
    first.unmount();

    renderHook(() => useAnalyticsTracker(), { wrapper: wrapper("/books/dune") });

    expect(apiTrackEventMock).toHaveBeenCalledTimes(2);
    expect(apiTrackEventMock).toHaveBeenLastCalledWith(
      "page_view",
      { path: "/books/dune" },
      "/books/dune",
    );
  });
});

import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { useAuth } from "@/hooks/useAuthContext";
import { useBookshelf } from "@/hooks/useBookshelf";
import { apiTrackEvent } from "@/lib/analyticsApi";
import { apiCreateReadingSession } from "@/lib/shelfApi";
import { useShelfReading } from "./useShelfReading";

vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/hooks/useBookshelf", () => ({
  useBookshelf: vi.fn(),
}));

vi.mock("@/lib/analyticsApi", () => ({
  apiTrackEvent: vi.fn(),
}));
vi.mock("@/lib/shelfApi", () => ({ apiCreateReadingSession: vi.fn() }));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe("useShelfReading — аналитика", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: false } as never);
    vi.mocked(useBookshelf).mockReturnValue({
      guestReadingSessions: { "42": [{ id: 1, clientId: "local-1", currentPage: 12 }], "9": [] },
      guestShelfReasons: { "42": "Уже читал" },
      guestPlannedStartDates: { "42": "2026-02-01" },
      updateGuestReadingSession: vi.fn(),
      createGuestReadingSession: vi.fn(),
      deleteGuestReadingSession: vi.fn(),
      clearGuestReadingSessions: vi.fn(),
      setGuestShelfReason: vi.fn(),
      updateGuestPlannedStartDate: vi.fn(),
    } as never);
  });

  it("пропускает недоступные гостевые операции", async () => {
    vi.mocked(useBookshelf).mockReturnValue({ guestReadingSessions: { "42": [{ id: 1 }] } } as never);
    const { result } = renderHook(() => useShelfReading(), { wrapper: createWrapper() });
    await result.current.deleteSession("42", 1);
    await result.current.clearSessions("42");
    await result.current.updateReason("42", "Личное");
    expect(apiTrackEvent).not.toHaveBeenCalled();
  });

  it("не учитывает повторное сохранение и отсутствующий ID в непустой истории", async () => {
    const { result } = renderHook(() => useShelfReading(), { wrapper: createWrapper() });
    await result.current.updateSession("42", "local-1", { currentPage: 12 });
    await result.current.updateSession("42", 99, { currentPage: 15 });
    await result.current.deleteSession("42", 99);
    await result.current.updateReason("42", "  Уже читал  ");
    await result.current.updateReason("9", "  ");
    await result.current.updatePlannedStartDate("42", "2026-02-01");
    expect(apiTrackEvent).not.toHaveBeenCalled();
  });

  it("учитывает изменение и удаление гостевой сессии по clientId", async () => {
    const { result } = renderHook(() => useShelfReading(), { wrapper: createWrapper() });
    await result.current.updateSession("42", "local-1", { currentPage: null });
    await result.current.deleteSession("42", "local-1");
    expect(vi.mocked(apiTrackEvent).mock.calls.map(([event]) => event)).toEqual([
      "shelf_reading_session_updated", "shelf_reading_session_deleted",
    ]);
  });

  it("не учитывает изменение отсутствующей сессии и очистку пустой истории", async () => {
    const { result } = renderHook(() => useShelfReading(), { wrapper: createWrapper() });
    await result.current.updateSession("9", 123, { currentPage: 1 });
    await result.current.deleteSession("9", 123);
    await result.current.clearSessions("9");
    expect(apiTrackEvent).not.toHaveBeenCalled();
  });

  it("не учитывает неудачное сохранение авторизованного пользователя", async () => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: true } as never);
    vi.mocked(apiCreateReadingSession).mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useShelfReading(), { wrapper: createWrapper() });
    await act(async () => {
      await expect(result.current.createSession("42", { currentPage: 12 })).rejects.toThrow("offline");
    });
    expect(apiTrackEvent).not.toHaveBeenCalled();
  });

  it("передаёт по одному событию без дат, прогресса и текста причины", async () => {
    const { result } = renderHook(() => useShelfReading(), { wrapper: createWrapper() });
    await result.current.updateSession("42", 1, { currentPage: 15 });
    await result.current.deleteSession("42", 1);
    await result.current.clearSessions("42");
    await result.current.updateReason("42", "Личное");
    await result.current.updatePlannedStartDate("42", "2026-01-01");
    const meta = { bookId: "42", source: "shelf_page", pageType: "own" };
    expect(vi.mocked(apiTrackEvent).mock.calls).toEqual([
      ["shelf_reading_session_updated", meta], ["shelf_reading_session_deleted", meta],
      ["shelf_reading_history_cleared", meta], ["shelf_anhol_reason_updated", meta],
      ["shelf_planned_start_updated", meta],
    ]);
  });

  it("фиксирует создание гостевой сессии чтения", async () => {
    const { result } = renderHook(() => useShelfReading(), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.createSession("42", {
        startedAt: "2026-01-01T00:00:00.000Z",
      });
    });

    expect(apiTrackEvent).toHaveBeenCalledWith(
      "shelf_reading_session_created",
      { bookId: "42", source: "shelf_page", pageType: "own" },
    );
  });
});

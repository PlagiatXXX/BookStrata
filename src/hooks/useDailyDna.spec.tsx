import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

vi.mock("@/lib/readingDnaApi", () => ({
  getDailyDna: vi.fn(),
  answerDaily: vi.fn(),
  replaceDaily: vi.fn(),
  dailyKey: (localDate: string) => ["reading-dna-daily", localDate] as const,
}));

import { answerDaily, getDailyDna, replaceDaily, dailyKey } from "@/lib/readingDnaApi";
import { useDailyDna } from "./useDailyDna";
import { matchedBooksKey } from "@/lib/matchApi";

function createWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

describe("useDailyDna", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("при enabled=false запрос не уходит и data undefined", async () => {
    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useDailyDna(false), { wrapper });
    expect(result.current.data).toBeUndefined();
    expect(vi.mocked(getDailyDna)).not.toHaveBeenCalled();
  });

  it("при enabled=true грузит состояние и передаёт локальную дату", async () => {
    vi.mocked(getDailyDna).mockResolvedValueOnce({ status: "unavailable" });
    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useDailyDna(true), { wrapper });

    await waitFor(() => expect(result.current.data?.status).toBe("unavailable"));
    const localDate = vi.mocked(getDailyDna).mock.calls[0]?.[0];
    expect(localDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("answer инвалидирует daily-запрос и запросы book-match (matchedBooksKey)", async () => {
    vi.mocked(getDailyDna).mockResolvedValue({ status: "unavailable" });
    vi.mocked(answerDaily).mockResolvedValue({ status: "unavailable" });
    const { client, wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const matchedKey = matchedBooksKey({}, 3);
    client.setQueryData(matchedKey, [{ id: 1 }]);

    const { result } = renderHook(() => useDailyDna(true), { wrapper });
    await waitFor(() => expect(result.current.data?.status).toBe("unavailable"));

    await act(async () => {
      await result.current.answerMutation.mutateAsync({ templateId: "t1", optionIndex: 0 });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: dailyKey(result.current.localDate),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["book-match"] });
    // Неактивный seeded-запрос не перефетчивается — остаётся помечен инвалидированным.
    expect(client.getQueryState(matchedKey)?.isInvalidated).toBe(true);
    expect(vi.mocked(answerDaily)).toHaveBeenCalledWith(
      expect.objectContaining({ templateId: "t1", optionIndex: 0, localDate: result.current.localDate }),
    );
  });

  it("replace инвалидирует daily-запрос и запросы book-match (matchedBooksKey)", async () => {
    vi.mocked(getDailyDna).mockResolvedValue({ status: "unavailable" });
    vi.mocked(replaceDaily).mockResolvedValue({ status: "unavailable" });
    const { client, wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const matchedKey = matchedBooksKey({}, 3);
    client.setQueryData(matchedKey, [{ id: 1 }]);

    const { result } = renderHook(() => useDailyDna(true), { wrapper });
    await waitFor(() => expect(result.current.data?.status).toBe("unavailable"));

    await act(async () => {
      await result.current.replaceMutation.mutateAsync();
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: dailyKey(result.current.localDate),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["book-match"] });
    expect(client.getQueryState(matchedKey)?.isInvalidated).toBe(true);
    expect(vi.mocked(replaceDaily).mock.calls[0]?.[0]).toBe(result.current.localDate);
  });
});

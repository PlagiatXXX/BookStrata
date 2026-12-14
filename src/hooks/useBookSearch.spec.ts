import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { searchGoogleBooks, searchSiteBooks } from "@/lib/bookSearchApi";
import { useBookSearch } from "./useBookSearch";

vi.mock("@/lib/bookSearchApi", () => ({ searchGoogleBooks: vi.fn(), searchSiteBooks: vi.fn() }));

describe("useBookSearch — результат поиска для аналитики", () => {
  const book = { openLibraryKey: "1", title: "Дюна", author: "Герберт", coverUrl: "/cover", coverUrlLarge: null };

  it("показывает книги второго источника при сбое первого", async () => {
    vi.mocked(searchSiteBooks).mockRejectedValueOnce(new Error("offline"));
    vi.mocked(searchGoogleBooks).mockResolvedValueOnce([book]);
    const { result } = renderHook(() => useBookSearch({ cacheEnabled: false }));
    await act(async () => {
      expect(await result.current.search("Дюна")).toBe(1);
    });
    expect(result.current.results).toEqual([book]);
    expect(result.current.searchFailed).toBe(false);
  });

  it("поздний ответ не меняет результат нового поиска", async () => {
    let finish!: (books: typeof book[]) => void;
    const delayed = new Promise<typeof book[]>((resolve) => { finish = resolve; });
    vi.mocked(searchSiteBooks).mockResolvedValue([]);
    vi.mocked(searchGoogleBooks).mockReturnValueOnce(delayed).mockResolvedValueOnce([]);
    const { result } = renderHook(() => useBookSearch({ cacheEnabled: false }));
    await act(async () => {
      const first = result.current.search("Дюна");
      expect(await result.current.search("Лето")).toBe(0);
      finish([book]);
      expect(await first).toBeNull();
    });
    expect(result.current.results).toEqual([]);
  });

  it("отличает сбой обоих источников от успешного поиска без результатов", async () => {
    vi.mocked(searchGoogleBooks).mockRejectedValue(new Error("offline"));
    vi.mocked(searchSiteBooks).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce([]);
    const { result } = renderHook(() => useBookSearch({ cacheEnabled: false }));
    await act(async () => {
      expect(await result.current.search("Дюна")).toBeNull();
    });
    expect(result.current.searchFailed).toBe(true);
    await act(async () => {
      expect(await result.current.search("Лето")).toBe(0);
    });
    expect(result.current.searchFailed).toBe(false);
  });

  it("игнорирует результат, если поиск закрыли до ответа", async () => {
    vi.mocked(searchSiteBooks).mockResolvedValue([]);
    vi.mocked(searchGoogleBooks).mockResolvedValue([]);
    const { result } = renderHook(() => useBookSearch({ cacheEnabled: false }));
    await act(async () => {
      const pending = result.current.search("Дюна");
      result.current.clearResults();
      expect(await pending).toBeNull();
    });
    expect(result.current.isLoading).toBe(false);
  });
});

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ShelfBookSearchModal } from "./ShelfBookSearchModal";
import { useBookSearch } from "@/hooks/useBookSearch";
import { useBookshelf } from "@/hooks/useBookshelf";

vi.mock("@/hooks/useBookSearch", () => ({
  useBookSearch: vi.fn(),
}));

vi.mock("@/hooks/useBookshelf", () => ({
  useBookshelf: vi.fn(),
}));

vi.mock("sileo", () => ({
  sileo: { success: vi.fn(), error: vi.fn() },
}));

describe("ShelfBookSearchModal", () => {
  const mockSearch = vi.fn().mockResolvedValue(1);
  const mockClearResults = vi.fn();
  const mockToggleStatus = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useBookSearch).mockReturnValue({
      search: mockSearch,
      loadMore: vi.fn(),
      results: [
        {
          openLibraryKey: "bs-101",
          source: "bookstrata",
          externalId: "101",
          title: "Мастер и Маргарита",
          author: "Михаил Булгаков",
          coverUrl: "/master.webp",
          coverUrlLarge: "/master-lg.webp",
        },
      ],
      isLoading: false,
      isLoadingMore: false,
      hasMore: false,
      totalResults: 1,
      clearResults: mockClearResults,
    });

    vi.mocked(useBookshelf).mockReturnValue({
      shelf: {},
      slugShelf: {},
      guestBookMeta: {},
      isLoading: false,
      totalCount: 0,
      readCount: 0,
      wantToReadCount: 0,
      toggleStatus: mockToggleStatus,
      setStatus: vi.fn(),
      removeStatus: vi.fn(),
      removeBooks: vi.fn(),
      clearShelf: vi.fn(),
      importLocalShelf: vi.fn(),
    });
  });

  it("выполняет поиск книги и добавляет на Полку как 'Прочитал' или 'Хочу прочитать'", () => {
    render(<ShelfBookSearchModal isOpen={true} onClose={vi.fn()} />);

    const input = screen.getByPlaceholderText(/название книги или автора/i);
    fireEvent.change(input, { target: { value: "Мастер" } });
    fireEvent.click(screen.getByRole("button", { name: "Найти" }));

    expect(mockSearch).toHaveBeenCalledWith("Мастер");

    fireEvent.click(screen.getByRole("button", { name: /^Прочитал$/i }));
    expect(mockToggleStatus).toHaveBeenCalledWith(
      "101",
      "read",
      expect.objectContaining({
        title: "Мастер и Маргарита",
        author: "Михаил Булгаков",
        coverImageUrl: "/master-lg.webp",
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: /^Хочу прочитать$/i }));
    expect(mockToggleStatus).toHaveBeenCalledWith(
      "101",
      "want_to_read",
      expect.objectContaining({ title: "Мастер и Маргарита" }),
    );
  });
});

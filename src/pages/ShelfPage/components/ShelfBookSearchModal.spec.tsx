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
  const mockSetStatus = vi.fn();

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
      readingCount: 0,
      guestReadingSessions: {},
      guestShelfReasons: {},
      anholCount: 0,
      guestPlannedStartDates: {},
      toggleStatus: vi.fn(),
      setStatus: mockSetStatus,
      updateGuestReadingSession: vi.fn(),
      createGuestReadingSession: vi.fn(),
      updateGuestPlannedStartDate: vi.fn(),
      removeStatus: vi.fn(),
      removeBooks: vi.fn(),
      clearShelf: vi.fn(),
      importLocalShelf: vi.fn(),
    });
  });

  it("добавляет книгу в статус активной вкладки, не снимая статус повторным нажатием", () => {
    render(
      <ShelfBookSearchModal
        isOpen={true}
        initialStatus="reading"
        onClose={vi.fn()}
      />,
    );

    const input = screen.getByPlaceholderText(/название книги или автора/i);
    fireEvent.change(input, { target: { value: "Мастер" } });
    fireEvent.click(screen.getByRole("button", { name: "Найти" }));

    expect(mockSearch).toHaveBeenCalledWith("Мастер");

    // Кнопка — нейтральная «На полку», а не название статуса («Читаю»):
    // куда книгу положить на полке, пользователь распределяет уже на самой полке.
    const addButton = screen.getByRole("button", { name: /добавить на полку/i });
    expect(addButton.textContent).toContain("На полку");
    expect(addButton.textContent).not.toContain("Читаю");

    fireEvent.click(addButton);
    expect(mockSetStatus).toHaveBeenCalledWith(
      "101",
      "reading",
      expect.objectContaining({
        title: "Мастер и Маргарита",
        author: "Михаил Булгаков",
        coverImageUrl: "/master-lg.webp",
      }),
    );

  });
});

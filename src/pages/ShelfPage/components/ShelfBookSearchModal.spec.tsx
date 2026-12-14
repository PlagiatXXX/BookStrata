import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { apiTrackEvent } from "@/lib/analyticsApi";
vi.mock("@/lib/analyticsApi", () => ({ apiTrackEvent: vi.fn() }));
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
      searchFailed: false,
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

  it("показывает статус найденной книги и исключает повторное добавление", () => {
    vi.mocked(useBookshelf).mockReturnValue({ ...useBookshelf(), shelf: { "101": "reading" } });
    render(<ShelfBookSearchModal isOpen initialStatus="reading" onClose={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText(/название книги или автора/i), { target: { value: "Мастер" } });
    fireEvent.click(screen.getByRole("button", { name: "Найти" }));
    expect(screen.getByRole("button", { name: /уже на полке.*читаю/i })).toBeDisabled();
  });

  it("не учитывает отмену или ошибку поиска как нулевую выдачу", async () => {
    mockSearch.mockResolvedValueOnce(null);
    render(<ShelfBookSearchModal isOpen initialStatus="reading" onClose={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText(/название книги или автора/i), { target: { value: "Дюна" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Найти" })); });
    expect(mockSearch).toHaveBeenCalledWith("Дюна");
    expect(apiTrackEvent).not.toHaveBeenCalled();
  });

  it("отправляет количество результатов поиска на полке без текста запроса", async () => {
    mockSearch.mockResolvedValueOnce(0);
    render(<ShelfBookSearchModal isOpen initialStatus="reading" onClose={vi.fn()} />);
    const input = screen.getByPlaceholderText(/название книги или автора/i);
    fireEvent.change(input, { target: { value: "Секретный запрос" } });
    fireEvent.click(screen.getByRole("button", { name: "Найти" }));
    await waitFor(() => expect(apiTrackEvent).toHaveBeenCalledExactlyOnceWith("book_search", {
      source: "shelf", pageType: "own", status: "reading", resultsCount: 0,
    }));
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
      { source: "shelf_search" },
    );

  });
});

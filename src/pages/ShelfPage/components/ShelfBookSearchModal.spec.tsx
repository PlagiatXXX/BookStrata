import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { sileo } from "sileo";
import { apiTrackEvent } from "@/lib/analyticsApi";
import { importFromLiveLib, type LiveLibBook } from "@/lib/bookSearchApi";
import {
  importLiveLibBooksToShelf,
  LiveLibShelfImportError,
} from "@/lib/liveLibShelfImport";

vi.mock("@/lib/analyticsApi", () => ({ apiTrackEvent: vi.fn() }));

const { mockInvalidateQueries } = vi.hoisted(() => ({
  mockInvalidateQueries: vi.fn(),
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: mockInvalidateQueries }),
}));

const { mockRefreshUser, mockAuthUser } = vi.hoisted(() => ({
  mockRefreshUser: vi.fn().mockResolvedValue(undefined),
  mockAuthUser: { value: { livelibUsername: "xlilrina" as string | null } },
}));
vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: () => ({
    user: { userId: 1, username: "xlilrina", ...mockAuthUser.value },
    isAuthenticated: true,
    refreshUser: mockRefreshUser,
  }),
}));

vi.mock("@/lib/bookSearchApi", () => ({
  importFromLiveLib: vi.fn(),
}));

vi.mock("@/lib/liveLibShelfImport", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/liveLibShelfImport")>();
  return {
    ...actual,
    importLiveLibBooksToShelf: vi.fn(),
  };
});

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
    mockAuthUser.value.livelibUsername = "xlilrina";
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

  it("показывает дружелюбное сообщение о молодом каталоге при пустой выдаче", async () => {
    vi.mocked(useBookSearch).mockReturnValue({
      search: mockSearch,
      loadMore: vi.fn(),
      results: [],
      isLoading: false,
      searchFailed: false,
      isLoadingMore: false,
      hasMore: false,
      totalResults: 0,
      clearResults: mockClearResults,
    });
    mockSearch.mockResolvedValueOnce(0);
    render(<ShelfBookSearchModal isOpen initialStatus="reading" onClose={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText(/название книги или автора/i), { target: { value: "Секретный Запрос" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Найти" })); });
    await waitFor(() => {
      expect(screen.getByText(/Книги «Секретный Запрос» сегодня нет/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/молодой сайт/i)).toBeInTheDocument();
    expect(screen.getByText(/ps\. Если она существует ;\)\)/i)).toBeInTheDocument();
    expect(
      screen.getByText(/проверьте правильность написания запроса/i),
    ).toBeInTheDocument();
  });

  it("отправляет текст запроса и количество результатов поиска на полке", async () => {
    mockSearch.mockResolvedValueOnce(0);
    render(<ShelfBookSearchModal isOpen initialStatus="reading" onClose={vi.fn()} />);
    const input = screen.getByPlaceholderText(/название книги или автора/i);
    fireEvent.change(input, { target: { value: "Секретный запрос" } });
    fireEvent.click(screen.getByRole("button", { name: "Найти" }));
    await waitFor(() => expect(apiTrackEvent).toHaveBeenCalledExactlyOnceWith("book_search", {
      source: "shelf", pageType: "own", status: "reading", query: "Секретный запрос", resultsCount: 0,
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

  describe("импорт из LiveLib", () => {
    const readBook: LiveLibBook = {
      openLibraryKey: "livelib:/book/1",
      title: "Дюна",
      author: "Фрэнк Герберт",
      coverUrl: null,
      coverUrlLarge: null,
      shelfStatus: "read",
    };
    const wishBook: LiveLibBook = {
      openLibraryKey: "livelib:/book/2",
      title: "Ведьмак",
      author: "Анджей Сапковский",
      coverUrl: null,
      coverUrlLarge: null,
      shelfStatus: "want_to_read",
    };

    const renderModal = (isAuthenticated = true, onClose = vi.fn()) =>
      render(
        <MemoryRouter>
          <ShelfBookSearchModal
            isOpen
            initialStatus="reading"
            onClose={onClose}
            isAuthenticated={isAuthenticated}
          />
        </MemoryRouter>,
      );

    const openLiveLibTab = () => {
      fireEvent.click(screen.getByRole("tab", { name: "Импорт из LiveLib" }));
    };

    const loadBooks = async () => {
      openLiveLibTab();
      fireEvent.change(screen.getByPlaceholderText(/ник на LiveLib/i), {
        target: { value: "reader" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Загрузить" }));
    };

    it("показывает правила импорта до загрузки", () => {
      renderModal();
      openLiveLibTab();

      expect(
        screen.getByText(/«Прочитано» → статус «Прочитано»/i),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/«Хочу прочитать» → статус «Хочу прочитать»/i),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/другие разделы LiveLib.*не переносятся/i),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/уже есть на полке, пропускаются/i),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/до 50 страниц каждого списка.*примерно 1000 книг/i),
      ).toBeInTheDocument();
    });

    it("подставляет сохранённый ник LiveLib при открытии", () => {
      renderModal();
      openLiveLibTab();
      expect(screen.getByLabelText("Ник на LiveLib")).toHaveValue("xlilrina");
    });

    it("ник можно очистить и ввести другой", async () => {
      vi.mocked(importFromLiveLib).mockResolvedValueOnce({
        books: [],
        truncated: false,
      });
      renderModal();
      openLiveLibTab();

      fireEvent.click(screen.getByRole("button", { name: "Очистить ник" }));
      const input = screen.getByLabelText("Ник на LiveLib");
      expect(input).toHaveValue("");

      fireEvent.change(input, { target: { value: "second_account" } });
      fireEvent.click(screen.getByRole("button", { name: "Загрузить" }));

      await waitFor(() =>
        expect(importFromLiveLib).toHaveBeenCalledWith(
          "second_account",
          false,
        ),
      );
    });

    it("с предупреждением показывает число полученных книг при truncated", async () => {
      const liveBook: LiveLibBook = {
        openLibraryKey: "livelib:/book/1",
        title: "Книга 1",
        author: "Автор",
        coverUrl: null,
        coverUrlLarge: null,
        shelfStatus: "read",
      };
      vi.mocked(importFromLiveLib).mockResolvedValueOnce({
        books: [liveBook],
        truncated: true,
      });
      renderModal();
      openLiveLibTab();
      fireEvent.click(screen.getByRole("button", { name: "Загрузить" }));

      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent(
          "Получено книг: 1 — LiveLib отдал не все страницы",
        ),
      );
    });

    it("гостю показывает предложение войти вместо формы импорта", () => {
      renderModal(false);
      openLiveLibTab();

      expect(
        screen.getByText(/доступен после входа в аккаунт/i),
      ).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Войти" })).toHaveAttribute(
        "href",
        "/auth?mode=login&redirect=/shelf",
      );
      expect(screen.queryByPlaceholderText(/ник на LiveLib/i)).toBeNull();
    });

    it("загружает книги и показывает сводку по спискам", async () => {
      vi.mocked(importFromLiveLib).mockResolvedValueOnce({
        books: [readBook, wishBook],
        truncated: false,
      });
      renderModal();
      await loadBooks();

      expect(importFromLiveLib).toHaveBeenCalledWith("reader", false);
      expect(await screen.findByText("Прочитано: 1")).toBeInTheDocument();
      expect(mockRefreshUser).toHaveBeenCalled();
      expect(screen.getByText("Хочу прочитать: 1")).toBeInTheDocument();
      // При выданном результате правила скрываются — списку книг больше места
      expect(screen.queryByText(/Что перенесётся на полку/i)).toBeNull();
      expect(
        screen.getByRole("button", { name: "Добавить на полку (0)" }),
      ).toBeDisabled();

      fireEvent.click(screen.getByRole("button", { name: "Выбрать всё" }));
      expect(
        screen.getByRole("button", { name: "Добавить на полку (2)" }),
      ).toBeEnabled();
    });

    it("добавляет выбранные книги на полку и показывает итог", async () => {
      vi.mocked(importFromLiveLib).mockResolvedValueOnce({
        books: [readBook, wishBook],
        truncated: false,
      });
      vi.mocked(importLiveLibBooksToShelf).mockResolvedValueOnce({
        imported: 1,
        skipped: 1,
      });
      const onClose = vi.fn();
      renderModal(true, onClose);
      await loadBooks();
      fireEvent.click(await screen.findByRole("button", { name: "Выбрать всё" }));
      fireEvent.click(
        screen.getByRole("button", { name: "Добавить на полку (2)" }),
      );

      await waitFor(() =>
        expect(importLiveLibBooksToShelf).toHaveBeenCalledWith(
          [readBook, wishBook],
          expect.objectContaining({ onProgress: expect.any(Function) }),
        ),
      );
      expect(mockInvalidateQueries).toHaveBeenCalledWith({
        queryKey: ["shelf"],
      });
      expect(sileo.success).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Добавлено на полку: 1",
          description: "Уже были на полке: 1",
        }),
      );
      // Модалка остаётся открытой — можно продолжить добавлять книги
      expect(onClose).not.toHaveBeenCalled();
      expect(
        await screen.findByText(/Добавлено на полку: 1 · уже были на полке: 1/),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Добавить на полку (0)" }),
      ).toBeDisabled();
    });

    it("показывает понятную ошибку, если пользователь не найден", async () => {
      vi.mocked(importFromLiveLib).mockRejectedValueOnce(
        new Error("Пользователь не найден"),
      );
      renderModal();
      await loadBooks();

      expect(
        await screen.findByText(/Пользователь не найден на LiveLib/i),
      ).toBeInTheDocument();
    });

    it("при частичном сбое сообщает, сколько книг успело добавиться", async () => {
      vi.mocked(importFromLiveLib).mockResolvedValueOnce({
        books: [readBook, wishBook],
        truncated: false,
      });
      vi.mocked(importLiveLibBooksToShelf).mockRejectedValueOnce(
        new LiveLibShelfImportError("Сервер недоступен", {
          imported: 1,
          skipped: 0,
        }),
      );
      renderModal();
      await loadBooks();
      fireEvent.click(await screen.findByRole("button", { name: "Выбрать всё" }));
      fireEvent.click(
        screen.getByRole("button", { name: "Добавить на полку (2)" }),
      );

      expect(
        await screen.findByRole("alert"),
      ).toHaveTextContent(
        /Добавлено на полку: 1 из 2.*Сервер недоступен/i,
      );
      expect(mockInvalidateQueries).toHaveBeenCalledWith({
        queryKey: ["shelf"],
      });
    });

    it("показывает плашку, если LiveLib отдал не все книги, и обновляет по кнопке", async () => {
      vi.mocked(importFromLiveLib)
        .mockResolvedValueOnce({ books: [readBook], truncated: true })
        .mockResolvedValueOnce({ books: [readBook, wishBook], truncated: false });
      renderModal();
      await loadBooks();

      expect(
        await screen.findByText(
          /Получено книг: 1 — LiveLib отдал не все страницы/i,
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Нажмите «Обновить» \(не чаще раза в 5 минут\)/i),
      ).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /Обновить/i }));

      await waitFor(() =>
        expect(importFromLiveLib).toHaveBeenLastCalledWith("reader", true),
      );
      // После обновления кнопка блокируется на 5 минут (серверный лок forceRefresh)
      expect(
        await screen.findByRole("button", { name: /Повторить через \d:\d\d/i }),
      ).toBeDisabled();
    });
  });
});

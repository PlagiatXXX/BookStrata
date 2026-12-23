/// <reference types="vitest/globals" />

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import ShelfPage from "./ShelfPage";
import { addBooksToTierList } from "@/lib/tierListApi";
import { fetchShelfBooks, fetchShelfVisibility, updateShelfVisibility } from "@/lib/shelfApi";

vi.mock("@/ui/Header", () => ({ Header: () => null }));
vi.mock("@/ui/Footer", () => ({ Footer: () => null }));
vi.mock("@/ui/MobileBottomNav", () => ({ MobileBottomNav: () => null }));
vi.mock("@/lib/tierListApi", () => ({
  fetchAllMyTierLists: vi.fn(async () => []),
  createTierList: vi.fn(async () => ({ id: "new-list" })),
  addBooksToTierList: vi.fn(async () => ({ results: [{ bookId: 1 }, { bookId: 2 }, { bookId: 3 }] })),
}));

const { mockNavigate } = vi.hoisted(() => ({ mockNavigate: vi.fn() }));

vi.mock("react-router-dom", async () => {
  const actual =
    await vi.importActual<typeof import("react-router-dom")>(
      "react-router-dom",
    );
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/hooks/useBookshelf", () => ({
  useBookshelf: vi.fn(),
}));

vi.mock("@/lib/shelfApi", () => ({
  apiClearReadingSessions: vi.fn(async () => undefined),
  apiDeleteReadingSession: vi.fn(async () => undefined),
  fetchShelfVisibility: vi.fn(async () => ({ isPublic: true })),
  updateShelfVisibility: vi.fn(async (isPublic: boolean) => ({ isPublic })),
  fetchShelfBooks: vi.fn(async () => [
    {
      bookId: 42,
      status: "reading" as const,
      plannedStartAt: null,
      book: {
        id: 42,
        title: "Дюна",
        author: "Фрэнк Герберт",
        authorSlug: "frank-herbert",
        coverImageUrl: "/duna.webp",
        genre: "Sci-Fi",
        description: "",
        slug: "dune",
        pageCount: 560,
        series: { name: "Хроники Дюны", slug: "dune-series", order: 1 },
      },
      readingSessions: [
        {
          id: 1,
          clientId: null,
          startedAt: "2026-01-01T00:00:00.000Z",
          finishedAt: null,
          currentPage: 120,
          rating: null,
        },
      ],
    },
    {
      bookId: 43,
      status: "want_to_read" as const,
      plannedStartAt: null,
      book: {
        id: 43,
        title: "1984",
        author: "Джордж Оруэлл",
        coverImageUrl: "/1984.webp",
        genre: "",
        description: "",
        slug: "1984",
        pageCount: 328,
      },
      readingSessions: [],
    },
    {
      bookId: 44,
      status: "read" as const,
      plannedStartAt: null,
      book: {
        id: 44,
        title: "Солярис",
        author: "Станислав Лем",
        coverImageUrl: "/solaris.webp",
        genre: "",
        description: "",
        slug: "solaris",
        pageCount: 288,
      },
      readingSessions: [],
    },
  ]),
}));

vi.mock("sileo", () => ({
  sileo: { action: vi.fn(), success: vi.fn(), info: vi.fn(), error: vi.fn() },
}));

vi.mock("@/lib/analyticsApi", () => ({
  apiTrackEvent: vi.fn(),
}));

vi.mock("@/lib/logger", () => {
  const m = { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() };
  return { default: m, createLogger: vi.fn(() => m) };
});

import { useAuth } from "@/hooks/useAuthContext";
import { useBookshelf } from "@/hooks/useBookshelf";
import { apiTrackEvent } from "@/lib/analyticsApi";

const GUEST_BOOKSHELF = {
  shelf: {
    "42": "reading",
    "43": "want_to_read",
    "curated_7": "want_to_read",
  },
  slugShelf: {},
  guestBookMeta: {
    "42": { title: "Дюна", author: "Фрэнк Герберт", coverImageUrl: "/duna.webp" },
    "43": { title: "1984", author: "Джордж Оруэлл", coverImageUrl: "/1984.webp" },
    "curated_7": { title: "Солярис", author: "Станислав Лем", coverImageUrl: "" },
  },
  isLoading: false,
  totalCount: 3,
  readCount: 0,
  wantToReadCount: 2,
  readingCount: 1,
  guestReadingSessions: {},
  guestPlannedStartDates: {},
  guestShelfReasons: {},
  anholCount: 0,
  toggleStatus: vi.fn(),
  setStatus: vi.fn(),
  updateGuestReadingSession: vi.fn(),
  removeStatus: vi.fn(),
  removeBooks: vi.fn(),
  clearShelf: vi.fn(),
  importLocalShelf: vi.fn(),
};

const createWrapper = (initialEntries = ["/shelf"]) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) => (
    <MemoryRouter initialEntries={initialEntries}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </MemoryRouter>
  );
};

describe("ShelfPage — создание тир-листа", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  describe("гость (неавторизован)", () => {
    beforeEach(() => {
      vi.mocked(useAuth).mockReturnValue({
        isAuthenticated: false,
        user: null,
      } as unknown as ReturnType<typeof useAuth>);
      vi.mocked(useBookshelf).mockReturnValue(
        GUEST_BOOKSHELF as unknown as ReturnType<typeof useBookshelf>,
      );
    });

    it("создаёт тир-лист из книг вкладки «Читаю»", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      fireEvent.click(await screen.findByRole("tab", { name: /^читаю \d+$/i }));
      const btn = await screen.findByText("Создать тир-лист");
      fireEvent.click(btn);

      expect(apiTrackEvent).toHaveBeenCalledWith("shelf_open_tierlist", {
        pageType: "own",
        status: "reading",
        count: 1,
        source: "shelf_page",
      });

      expect(mockNavigate).toHaveBeenCalledWith(
        "/tier-lists/new?from=shelf&section=reading&title=" +
          encodeURIComponent("Моё чтение"),
      );
    });

    it("создаёт тир-лист из книг выбранной вкладки", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      fireEvent.click(await screen.findByRole("tab", { name: /хочу прочитать/i }));
      const btn = await screen.findByText("Создать тир-лист");
      fireEvent.click(btn);

      expect(mockNavigate).toHaveBeenCalledWith(
        "/tier-lists/new?from=shelf&section=want&title=" +
          encodeURIComponent("Хочу прочитать"),
      );
    });

    it("не показывает пометку про перетаскивание книг", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      expect(
        await screen.findByRole("heading", { name: "Моя книжная полка" }),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/книги можно перетаскивать/i),
      ).not.toBeInTheDocument();
    });

    it("новая добавленная книга открывается, а прежняя открытая закрывается", async () => {
      const wrapper = createWrapper();
      const { container, rerender } = render(<ShelfPage />, { wrapper });

      fireEvent.click(await screen.findByRole("tab", { name: /хочу прочитать/i }));
      // Пользователь сам открыл «Солярис»
      fireEvent.click(
        screen.getByRole("button", { name: /солярис, станислав/i }),
      );
      expect(
        await screen.findByRole("heading", { name: "Солярис" }),
      ).toBeInTheDocument();

      // В полку «прилетает» новая книга
      vi.mocked(useBookshelf).mockReturnValue({
        ...GUEST_BOOKSHELF,
        shelf: { ...GUEST_BOOKSHELF.shelf, "99": "want_to_read" },
        guestBookMeta: {
          ...GUEST_BOOKSHELF.guestBookMeta,
          "99": { title: "Новая книга", author: "Автор" },
        },
      } as unknown as ReturnType<typeof useBookshelf>);
      rerender(<ShelfPage />);

      expect(
        await screen.findByRole("heading", { name: "Новая книга" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /новая книга, автор/i }),
      ).toHaveAttribute("aria-pressed", "true");
      expect(
        screen.getByRole("button", { name: /солярис, станислав/i }),
      ).toHaveAttribute("aria-pressed", "false");
      // И новая книга стоит правее прежних книг этого статуса
      const bookLabels = Array.from(
        container.querySelectorAll(".bc-hit"),
        (book) => book.getAttribute("aria-label") ?? "",
      );
      const newIndex = bookLabels.findIndex((label) => /новая книга/i.test(label));
      const solarisIndex = bookLabels.findIndex((label) => /солярис/i.test(label));
      expect(newIndex).toBeGreaterThan(solarisIndex);
    });
  });

  describe("авторизованный", () => {
    beforeEach(() => {
      vi.mocked(useAuth).mockReturnValue({
        isAuthenticated: true,
        user: { userId: 1, username: "test" },
      } as unknown as ReturnType<typeof useAuth>);
      vi.mocked(useBookshelf).mockReturnValue({
        ...GUEST_BOOKSHELF,
        shelf: { "42": "reading", "43": "want_to_read" },
        guestBookMeta: {},
      } as unknown as ReturnType<typeof useBookshelf>);
    });

    it("показывает мелкую пометку, что книги можно перетаскивать", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      expect(
        await screen.findByText(/книги можно перетаскивать/i),
      ).toBeInTheDocument();
    });

    it("не показывает пустую полку при ошибке загрузки и позволяет повторить запрос", async () => {
      vi.mocked(fetchShelfBooks).mockRejectedValueOnce(new Error("offline"));
      render(<ShelfPage />, { wrapper: createWrapper() });

      expect(await screen.findByRole("heading", { name: "Не удалось загрузить книги полки" })).toBeInTheDocument();
      expect(screen.queryByText("Полка пока пуста")).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Попробовать снова" }));
      expect(await screen.findByRole("button", { name: /дюна, .*560 страниц/i })).toBeInTheDocument();
    });

    it("перед публикацией объясняет, какие детали полки станут видны", async () => {
      vi.mocked(fetchShelfVisibility).mockResolvedValueOnce({ isPublic: false });
      render(<ShelfPage />, { wrapper: createWrapper() });

      fireEvent.click(await screen.findByRole("button", { name: "Открыть полку для просмотра" }));
      expect(await screen.findByText(/текущий прогресс чтения, даты, оценки и сохранённые причины «Анхол»/i)).toBeInTheDocument();
      expect(updateShelfVisibility).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: "Открыть полку" }));
      await waitFor(() => {
        expect(updateShelfVisibility).toHaveBeenCalledWith(true, expect.anything());
      });
    });

    it("после смены видимости полки сбрасывает кэш профиля и публичной полки", async () => {
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

      render(<ShelfPage />, {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <MemoryRouter initialEntries={["/shelf"]}>
            <QueryClientProvider client={queryClient}>
              {children}
            </QueryClientProvider>
          </MemoryRouter>
        ),
      });

      const toggle = await screen.findByRole("button", {
        name: "Закрыть полку для просмотра другими",
      });
      fireEvent.click(toggle);

      await waitFor(() => {
        expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["publicUser"] });
        expect(invalidateSpy).toHaveBeenCalledWith({
          queryKey: ["public-shelf"],
        });
        expect(apiTrackEvent).toHaveBeenCalledWith("shelf_visibility_changed", {
          pageType: "own",
          isPublic: false,
          source: "shelf_page",
        });
      });
    });

    it("сообщает, если не удалось изменить видимость полки", async () => {
      const { sileo } = await import("sileo");
      vi.mocked(updateShelfVisibility).mockRejectedValueOnce(new Error("offline"));
      render(<ShelfPage />, { wrapper: createWrapper() });

      fireEvent.click(await screen.findByRole("button", {
        name: "Закрыть полку для просмотра другими",
      }));

      await waitFor(() => {
        expect(sileo.error).toHaveBeenCalledWith(expect.objectContaining({
          title: "Не удалось изменить видимость полки",
        }));
      });
      expect(apiTrackEvent).not.toHaveBeenCalledWith("shelf_visibility_changed", expect.anything());
    });

    it("открывает модалку создания из активной вкладки", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      const btn = await screen.findByText("Создать тир-лист");
      fireEvent.click(btn);

      await waitFor(() => {
        expect(
          screen.getByText(/название|Название/i),
        ).toBeInTheDocument();
      });
      expect(mockNavigate).not.toHaveBeenCalled();
      expect(apiTrackEvent).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Создать и открыть" }));
      await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/tier-lists/new-list", { state: { justCreated: true } }));
      expect(apiTrackEvent).toHaveBeenCalledExactlyOnceWith("shelf_open_tierlist", {
        status: "all", count: 3, source: "shelf_page", pageType: "own",
      });
    });

    it("при переносе с полки сообщает о дублях и учитывает только новые книги", async () => {
      const { sileo } = await import("sileo");
      vi.mocked(addBooksToTierList).mockResolvedValueOnce({ results: [{ bookId: 1 }] });
      render(<ShelfPage />, { wrapper: createWrapper() });
      fireEvent.click(await screen.findByText("Создать тир-лист"));
      fireEvent.click(await screen.findByRole("button", { name: "Создать и открыть" }));
      await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/tier-lists/new-list", { state: { justCreated: true } }));
      expect(addBooksToTierList).toHaveBeenCalledWith("new-list", expect.arrayContaining([
        expect.objectContaining({ shelfBookId: expect.any(Number) }),
      ]));
      expect(sileo.success).toHaveBeenCalledWith(expect.objectContaining({ description: "2 книги уже в тир-листе" }));
      expect(apiTrackEvent).toHaveBeenCalledWith("shelf_open_tierlist", expect.objectContaining({ count: 1 }));
    });

    it("при ошибке переноса книг не учитывает переход в редактор", async () => {
      const { sileo } = await import("sileo");
      vi.mocked(addBooksToTierList).mockRejectedValueOnce(new Error("offline"));
      render(<ShelfPage />, { wrapper: createWrapper() });
      fireEvent.click(await screen.findByText("Создать тир-лист"));
      fireEvent.click(await screen.findByRole("button", { name: "Создать и открыть" }));
      await waitFor(() => expect(sileo.error).toHaveBeenCalled());
      expect(apiTrackEvent).not.toHaveBeenCalled();
    });

    it("учитывает только успешное копирование ссылки без имени пользователя", async () => {
      const clipboard = vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("denied")).mockResolvedValue(undefined);
      try {
        render(<ShelfPage />, { wrapper: createWrapper() });
        await screen.findByRole("button", { name: "Закрыть полку для просмотра другими" });
        const share = screen.getByRole("button", { name: "Поделиться полкой" });
        fireEvent.click(share);
        const { sileo } = await import("sileo");
        await waitFor(() => expect(sileo.error).toHaveBeenCalled());
        expect(apiTrackEvent).not.toHaveBeenCalled();
        fireEvent.click(share);
        await waitFor(() => expect(apiTrackEvent).toHaveBeenCalledExactlyOnceWith("shelf_share_copied", {
          source: "shelf_page", pageType: "own",
        }));
      } finally {
        clipboard.mockRestore();
      }
    });

    it("открывает поиск книг прямо на странице Полки по кнопке '+ Найти книгу'", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      const addBtn = await screen.findByRole("button", { name: /найти книгу/i });
      fireEvent.click(addBtn);

      expect(screen.getByPlaceholderText(/название книги или автора/i)).toBeInTheDocument();
      expect(apiTrackEvent).toHaveBeenCalledWith("shelf_search_opened", {
        pageType: "own",
        status: "all",
        source: "shelf_page",
      });
    });

    it("показывает три вкладки и выводит книги выбранного статуса", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      const readingTab = await screen.findByRole("tab", { name: /^читаю \d+$/i });
      const wantToReadTab = screen.getByRole("tab", { name: /хочу прочитать/i });

      fireEvent.click(readingTab);
      expect(apiTrackEvent).toHaveBeenCalledWith("shelf_tab_changed", {
        pageType: "own",
        fromStatus: "all",
        toStatus: "reading",
        source: "shelf_page",
      });
      expect(readingTab).toHaveAttribute("aria-selected", "true");
      expect(
        screen.getByRole("button", { name: /дюна/i }),
      ).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /1984/i })).not.toBeInTheDocument();

      fireEvent.click(wantToReadTab);
      expect(wantToReadTab).toHaveAttribute("aria-selected", "true");
      expect(
        screen.getByRole("button", { name: /1984/i }),
      ).toBeInTheDocument();
    });

    it("сохраняет выбранную вкладку и восстанавливает её после повторного открытия", async () => {
      const { unmount } = render(<ShelfPage />, { wrapper: createWrapper() });
      const readTab = await screen.findByRole("tab", { name: /прочитано/i });
      fireEvent.click(readTab);

      await waitFor(() => {
        expect(readTab).toHaveAttribute("aria-selected", "true");
        expect(
          window.localStorage.getItem("bs-shelf-active-tab:user:1"),
        ).toBe("read");
      });

      unmount();
      render(<ShelfPage />, { wrapper: createWrapper() });

      expect(
        await screen.findByRole("tab", { name: /прочитано/i }),
      ).toHaveAttribute("aria-selected", "true");
    });

    it("открывает карточку книги с сохранённым прогрессом", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      expect(
        await screen.findByRole("heading", { name: "Моя книжная полка" }),
      ).toBeInTheDocument();
      const dune = await screen.findByRole("button", {
        name: /дюна, .*560 страниц/i,
      });
      fireEvent.click(dune);
      expect(apiTrackEvent).toHaveBeenCalledWith("shelf_book_opened", {
        pageType: "own",
        bookId: "42",
        status: "reading",
        source: "shelf_page",
      });
      expect(dune).toHaveAttribute("aria-pressed", "true");
      expect(await screen.findByRole("heading", { name: "Дюна" })).toBeInTheDocument();
      fireEvent.click(
        await screen.findByRole("button", { name: /изменить данные|заполнить пропуски/i }),
      );
      expect(screen.getByLabelText("Текущая страница")).toHaveValue(120);
    });

    it("отличает смену статуса на полке от ручного переключения вкладок", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });
      fireEvent.click(await screen.findByRole("button", { name: /дюна, .*560 страниц/i }));
      fireEvent.click(screen.getByRole("button", { name: "Прочитано" }));
      expect(GUEST_BOOKSHELF.setStatus).toHaveBeenCalledWith("42", "read", expect.any(Object), { source: "shelf_page" });
      expect(apiTrackEvent).toHaveBeenCalledTimes(1);
    });

    it("при первом заходе все книги закрыты до клика", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      const solaris = await screen.findByRole("button", {
        name: /солярис, .*288 страниц/i,
      });
      expect(solaris).toHaveAttribute("aria-pressed", "false");
      expect(
        screen.queryByRole("heading", { name: "Солярис" }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByText(/выберите книгу на полке/i),
      ).toBeInTheDocument();

      fireEvent.click(solaris);
      expect(
        await screen.findByRole("heading", { name: "Солярис" }),
      ).toBeInTheDocument();
      expect(solaris).toHaveAttribute("aria-pressed", "true");

      // Хлебные крошки как на остальных страницах
      const crumbs = screen.getByRole("navigation", { name: "Хлебные крошки" });
      expect(within(crumbs).getByRole("link", { name: "Главная" })).toHaveAttribute("href", "/");
      expect(within(crumbs).getByText("Моя книжная полка")).toBeInTheDocument();
    });

    it("запоминает открытую книгу и закрытое состояние после перезагрузки", async () => {
      const wrapper = createWrapper();
      const { unmount } = render(<ShelfPage />, { wrapper });

      const solaris = await screen.findByRole("button", {
        name: /солярис, .*288 страниц/i,
      });
      fireEvent.click(solaris);
      expect(
        await screen.findByRole("heading", { name: "Солярис" }),
      ).toBeInTheDocument();
      unmount();

      // После перезагрузки открытая книга и карточка восстановлены
      const restored = render(<ShelfPage />, { wrapper });
      expect(
        await screen.findByRole("heading", { name: "Солярис" }),
      ).toBeInTheDocument();
      const restoredSolaris = screen.getByRole("button", {
        name: /солярис, .*288 страниц/i,
      });
      expect(restoredSolaris).toHaveAttribute("aria-pressed", "true");

      // Явное закрытие книги переживает следующую перезагрузку
      fireEvent.click(restoredSolaris);
      restored.unmount();
      render(<ShelfPage />, { wrapper });
      expect(
        await screen.findByRole("button", {
          name: /солярис, .*288 страниц/i,
        }),
      ).toHaveAttribute("aria-pressed", "false");
      expect(
        screen.queryByRole("heading", { name: "Солярис" }),
      ).not.toBeInTheDocument();
      expect(screen.getByText(/выберите книгу на полке/i)).toBeInTheDocument();
    });

    it("хранит открытое состояние отдельно для каждой вкладки", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      // «Все книги»: открываем «Солярис»
      fireEvent.click(
        await screen.findByRole("button", { name: /солярис, .*288 страниц/i }),
      );
      expect(
        await screen.findByRole("heading", { name: "Солярис" }),
      ).toBeInTheDocument();

      // «Читаю»: своё состояние — всё закрыто
      fireEvent.click(screen.getByRole("tab", { name: /^читаю \d+$/i }));
      const dune = screen.getByRole("button", {
        name: /дюна, .*560 страниц/i,
      });
      expect(dune).toHaveAttribute("aria-pressed", "false");
      expect(
        screen.queryByRole("heading", { name: "Дюна" }),
      ).not.toBeInTheDocument();

      fireEvent.click(dune);
      expect(
        await screen.findByRole("heading", { name: "Дюна" }),
      ).toBeInTheDocument();

      // Возврат во «Все книги»: «Солярис» остался открыт
      fireEvent.click(screen.getByRole("tab", { name: /все книги/i }));
      expect(
        screen.getByRole("button", { name: /солярис, .*288 страниц/i }),
      ).toHaveAttribute("aria-pressed", "true");
    });

    it("виджет «?» открывает справку о полке", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      fireEvent.click(
        await screen.findByRole("button", { name: /справка: что умеет полка/i }),
      );

      expect(
        await screen.findByText(/Добавьте книгу на полку/),
      ).toBeInTheDocument();
      expect(screen.getByText(/сколько осталось до финала/)).toBeInTheDocument();
    });

    it("тап по книге не разворачивает карточку, а по пустому месту развёрнутая сворачивается в мини-плашку", async () => {
      const { container } = render(<ShelfPage />, { wrapper: createWrapper() });

      fireEvent.click(await screen.findByRole("tab", { name: /^читаю \d+$/i }));

      fireEvent.click(
        screen.getByRole("button", { name: /дюна, .*560 страниц/i }),
      );

      expect(
        await screen.findByRole("heading", { name: "Дюна" }),
      ).toBeInTheDocument();
      // Без разворота backdrop нет, зато есть мини-плашка
      expect(container.querySelector(".shelf-panel-backdrop")).toBeNull();
      expect(container.querySelector(".shelf-peek")).not.toBeNull();

      // Разворачиваем карточку тапом по мини-плашке
      fireEvent.click(
        screen.getByRole("button", { name: /подробнее о книге/i, hidden: true }),
      );
      expect(container.querySelector(".shelf-panel-backdrop")).not.toBeNull();

      // Тап по пустому месту сворачивает обратно в мини-плашку
      fireEvent.click(container.querySelector(".shelf-panel-backdrop")!);
      await waitFor(() => {
        expect(container.querySelector(".shelf-panel-backdrop")).toBeNull();
      });
      expect(container.querySelector(".shelf-peek")).not.toBeNull();
      // Книга при этом остаётся выбранной и открытой на шкафу
      expect(
        screen.getByRole("button", { name: /дюна, .*560 страниц/i }),
      ).toHaveAttribute("aria-pressed", "true");
    });

    it("вкладки полки доступны стрелками, Home и End с roving tabindex", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });
      fireEvent.click(await screen.findByRole("tab", { name: /^читаю \d+$/i }));
      const tabs = await screen.findAllByRole("tab");
      const firstTab = tabs[0]!;
      const selectedTab = screen.getByRole("tab", { name: /^читаю \d+$/i });

      expect(selectedTab).toHaveAttribute("tabindex", "0");
      expect(firstTab).toHaveAttribute("tabindex", "-1");
      fireEvent.keyDown(selectedTab, { key: "ArrowRight" });

      const readTab = screen.getByRole("tab", { name: /^прочитано \d+$/i });
      expect(readTab).toHaveFocus();
      expect(readTab).toHaveAttribute("aria-selected", "true");
      expect(readTab).toHaveAttribute("aria-controls", "shelf-panel-read");
      expect(document.getElementById("shelf-panel-reading")).toBeInTheDocument();

      fireEvent.keyDown(readTab, { key: "End" });
      expect(screen.getByRole("tab", { name: /^анхол \d+$/i })).toHaveFocus();
      fireEvent.keyDown(screen.getByRole("tab", { name: /^анхол \d+$/i }), { key: "Home" });
      expect(screen.getByRole("tab", { name: /^все книги \d+$/i })).toHaveFocus();
    });

    it("нижняя карточка переводит фокус внутрь и возвращает его при закрытии", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });
      fireEvent.click(await screen.findByRole("tab", { name: /^читаю \d+$/i }));
      fireEvent.click(screen.getByRole("button", { name: /дюна, .*560 страниц/i }));
      const peek = await screen.findByRole("button", { name: /подробнее о книге «дюна»/i, hidden: true });
      fireEvent.click(peek);

      const dialog = await screen.findByRole("dialog", { name: "Книга «Дюна»" });
      const closeButton = within(dialog).getByRole("button", { name: "Закрыть карточку книги" });
      await waitFor(() => expect(closeButton).toHaveFocus());

      fireEvent.click(closeButton);
      await waitFor(() => expect(screen.getByRole("button", { name: /подробнее о книге «дюна»/i, hidden: true })).toHaveFocus());
    });

    it("крестик сворачивает развёрнутую карточку в мини-плашку", async () => {
      const { container } = render(<ShelfPage />, { wrapper: createWrapper() });

      fireEvent.click(await screen.findByRole("tab", { name: /^читаю \d+$/i }));

      fireEvent.click(
        screen.getByRole("button", { name: /дюна, .*560 страниц/i }),
      );

      expect(
        await screen.findByRole("heading", { name: "Дюна" }),
      ).toBeInTheDocument();

      fireEvent.click(
        screen.getByRole("button", { name: /подробнее о книге/i, hidden: true }),
      );
      expect(container.querySelector(".shelf-panel-backdrop")).not.toBeNull();

      fireEvent.click(
        screen.getByRole("button", { name: /закрыть карточку/i, hidden: true }),
      );

      await waitFor(() => {
        expect(container.querySelector(".shelf-panel-backdrop")).toBeNull();
      });
      expect(container.querySelector(".shelf-peek")).not.toBeNull();
    });

    it("в панели название, автор и цикл — ссылки на свои страницы", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      fireEvent.click(await screen.findByRole("tab", { name: /^читаю \d+$/i }));

      fireEvent.click(
        screen.getByRole("button", { name: /дюна, .*560 страниц/i }),
      );

      expect(
        await screen.findByRole("link", { name: "Дюна" }),
      ).toHaveAttribute("href", "/books/dune");
      expect(
        screen.getByRole("link", { name: "Фрэнк Герберт" }),
      ).toHaveAttribute("href", "/authors/frank-herbert");
      expect(
        screen.getByRole("link", { name: "Хроники Дюны" }),
      ).toHaveAttribute("href", "/series/dune-series");
      expect(screen.getByText(/560 страниц/)).toBeInTheDocument();
      expect(screen.getByText(/книга 1/)).toBeInTheDocument();
    });

    it("очистка истории чтения — с подтверждением, по кнопке в карточке", async () => {
      const { apiClearReadingSessions } = await import("@/lib/shelfApi");
      render(<ShelfPage />, { wrapper: createWrapper() });

      fireEvent.click(await screen.findByRole("tab", { name: /^читаю \d+$/i }));
      // Одна книга на вкладке стоит корешком — открываем кликом по ней
      fireEvent.click(
        screen.getByRole("button", { name: /дюна, .*560 страниц/i }),
      );
      // У «Дюны» одна сессия — кнопка видна
      const clearButton = await screen.findByRole("button", {
        name: /очистить историю \(1\)/i,
      });
      fireEvent.click(clearButton);

      // Подтверждение: без него ничего не удаляется
      expect(
        await screen.findByText("Очистить историю чтения?"),
      ).toBeInTheDocument();
      expect(apiClearReadingSessions).not.toHaveBeenCalled();

      fireEvent.click(
        screen.getByRole("button", { name: "Очистить историю" }),
      );

      await waitFor(() => {
        expect(apiClearReadingSessions).toHaveBeenCalledWith("42");
      });
    });

    it("удаление книги с полки — кнопка в панели с подтверждением", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });
      const { removeStatus } = useBookshelf() as unknown as {
        removeStatus: ReturnType<typeof vi.fn>;
      };

      fireEvent.click(await screen.findByRole("tab", { name: /^читаю \d+$/i }));
      fireEvent.click(
        screen.getByRole("button", { name: /дюна, .*560 страниц/i }),
      );

      fireEvent.click(
        await screen.findByRole("button", { name: /убрать с полки/i }),
      );
      expect(
        await screen.findByText("Убрать книгу с полки?"),
      ).toBeInTheDocument();
      expect(removeStatus).not.toHaveBeenCalled();

      fireEvent.click(
        within(screen.getByRole("dialog")).getByRole("button", {
          name: "Убрать с полки",
        }),
      );
      expect(removeStatus).toHaveBeenCalledWith("42");
    });

    it("вкладка статуса сортируется по statusSortOrder, а «Все книги» — по sortOrder", async () => {
      const shelfBook = (
        bookId: number,
        status: "read" | "want_to_read",
        title: string,
        sortOrder: number,
        statusSortOrder: number,
      ) => ({
        bookId,
        status,
        plannedStartAt: null,
        sortOrder,
        statusSortOrder,
        book: {
          id: bookId,
          title,
          author: "Автор",
          authorSlug: null,
          coverImageUrl: "",
          genre: null,
          description: null,
          slug: null,
          pageCount: 200,
          series: null,
        },
        readingSessions: [],
      });
      vi.mocked(fetchShelfBooks).mockResolvedValueOnce([
        shelfBook(1, "read", "Альфа", 0, 1),
        shelfBook(2, "want_to_read", "Бета", 1, 0),
        shelfBook(3, "read", "Гамма", 2, 0),
      ] as never);

      const { container } = render(<ShelfPage />, { wrapper: createWrapper() });
      await screen.findByRole("tab", { name: /все книги/i });
      const titles = () =>
        Array.from(container.querySelectorAll(".bc-hit")).map(
          (el) => el.getAttribute("aria-label")?.split(",")[0],
        );

      expect(titles()).toEqual(["Альфа", "Бета", "Гамма"]);

      fireEvent.click(screen.getByRole("tab", { name: /прочитано/i }));
      expect(titles()).toEqual(["Гамма", "Альфа"]);
    });

    it("вкладка «Все книги» показывает книги всех статусов", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      fireEvent.click(await screen.findByRole("tab", { name: /все книги/i }));

      expect(
        screen.getByRole("button", { name: /дюна, .*560 страниц/i }),
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /1984/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /солярис, .*288 страниц/i })).toBeInTheDocument();
      // До клика пользователя книги закрыты
      expect(
        screen.getByRole("button", { name: /солярис, .*288 страниц/i }),
      ).toHaveAttribute("aria-pressed", "false");
      fireEvent.click(
        screen.getByRole("button", { name: /солярис, .*288 страниц/i }),
      );
      expect(
        await screen.findByRole("heading", { name: "Солярис" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /солярис, .*288 страниц/i }),
      ).toHaveAttribute("aria-pressed", "true");
    });

    it("крутит звук круглым виджетом в шапке", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      const toggle = await screen.findByRole("button", {
        name: /выключить звук/i,
      });
      expect(toggle).toHaveAttribute("aria-pressed", "true");

      fireEvent.click(toggle);

      expect(
        screen.getByRole("button", { name: /включить звук/i }),
      ).toHaveAttribute("aria-pressed", "false");
    });

    it("показывает форму планируемого чтения для книги без заполненных данных", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      fireEvent.click(await screen.findByRole("tab", { name: /хочу прочитать/i }));
      fireEvent.click(await screen.findByRole("button", { name: /1984/i }));
      fireEvent.click(
        await screen.findByRole("button", { name: /изменить данные|заполнить пропуски/i }),
      );

      expect(
        screen.getByLabelText("Планируемая дата начала"),
      ).toBeInTheDocument();
    });

    it("показывает форму дат и оценки у прочитанной книги без сессии", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      fireEvent.click(await screen.findByRole("tab", { name: /прочитано/i }));
      fireEvent.click(await screen.findByRole("button", { name: /солярис/i }));
      fireEvent.click(
        await screen.findByRole("button", { name: /изменить данные|заполнить пропуски/i }),
      );

      expect(screen.getByLabelText("Начал читать")).toBeInTheDocument();
      expect(screen.getByLabelText("Закончил читать")).toBeInTheDocument();
      expect(screen.getByLabelText("Моя оценка (1–10)")).toBeInTheDocument();
    });

    it("показывает поиск для выбранного пустого раздела", async () => {
      vi.mocked(useBookshelf).mockReturnValue({
        ...GUEST_BOOKSHELF,
        shelf: {},
        guestBookMeta: {},
        totalCount: 0,
        readCount: 0,
        wantToReadCount: 0,
        readingCount: 0,
        guestReadingSessions: {},
        guestPlannedStartDates: {},
      } as unknown as ReturnType<typeof useBookshelf>);

      render(<ShelfPage />, { wrapper: createWrapper() });

      const searchBtn = await screen.findByRole("button", {
        name: /найти книгу/i,
      });
      fireEvent.click(searchBtn);
      expect(screen.getByPlaceholderText(/название книги или автора/i)).toBeInTheDocument();
    });
  });
});

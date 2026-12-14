/// <reference types="vitest/globals" />

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import ShelfPage from "./ShelfPage";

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
  sileo: { action: vi.fn(), success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/lib/logger", () => {
  const m = { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() };
  return { default: m, createLogger: vi.fn(() => m) };
});

import { useAuth } from "@/hooks/useAuthContext";
import { useBookshelf } from "@/hooks/useBookshelf";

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

    it("новая добавленная книга открывается, а прежняя открытая закрывается", async () => {
      const wrapper = createWrapper();
      const { container, rerender } = render(<ShelfPage />, { wrapper });

      fireEvent.click(await screen.findByRole("tab", { name: /хочу прочитать/i }));
      // Во «Хочу прочитать» по умолчанию открыта последняя книга — «Солярис»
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
      });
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
    });

    it("открывает поиск книг прямо на странице Полки по кнопке '+ Найти книгу'", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      const addBtn = await screen.findByRole("button", { name: /найти книгу/i });
      fireEvent.click(addBtn);

      expect(screen.getByPlaceholderText(/название книги или автора/i)).toBeInTheDocument();
    });

    it("показывает три вкладки и выводит книги выбранного статуса", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      const readingTab = await screen.findByRole("tab", { name: /^читаю \d+$/i });
      const wantToReadTab = screen.getByRole("tab", { name: /хочу прочитать/i });

      fireEvent.click(readingTab);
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
      expect(dune).toHaveAttribute("aria-pressed", "true");
      expect(await screen.findByRole("heading", { name: "Дюна" })).toBeInTheDocument();
      fireEvent.click(
        await screen.findByRole("button", { name: /изменить данные|заполнить пропуски/i }),
      );
      expect(screen.getByLabelText("Текущая страница")).toHaveValue(120);
    });

    it("автоматически выбирает правую книгу активной вкладки без клика", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      // Дефолтная вкладка — «Все книги»: выбрана самая правая книга, карточка видна сразу
      expect(
        await screen.findByRole("heading", { name: "Солярис" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /солярис, .*288 страниц/i }),
      ).toHaveAttribute("aria-pressed", "true");
      // Хлебные крошки как на остальных страницах
      const crumbs = screen.getByRole("navigation", { name: "Хлебные крошки" });
      expect(within(crumbs).getByRole("link", { name: "Главная" })).toHaveAttribute("href", "/");
      expect(within(crumbs).getByText("Моя книжная полка")).toBeInTheDocument();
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

    it("вкладка «Все книги» показывает книги всех статусов", async () => {
      render(<ShelfPage />, { wrapper: createWrapper() });

      fireEvent.click(await screen.findByRole("tab", { name: /все книги/i }));

      expect(
        screen.getByRole("button", { name: /дюна, .*560 страниц/i }),
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /1984/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /солярис, .*288 страниц/i })).toBeInTheDocument();
      // По умолчанию выбрана самая правая книга — она и в панели, и открыта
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

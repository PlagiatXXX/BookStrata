// src/pages/BookPage/BookPage.test.tsx
// Рендер, загрузка, ошибка, 404 — по плану (Фаза 5, тесты).
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, useParams } from "react-router-dom";
import { PromptProvider } from "@/prompts/PromptProvider";
import BookPage from "./BookPage";
import { setShownAlternatives } from "@/features/book-match/alternativesShown";
import { buildBookJsonLd, buildDescriptionSnippet } from "./seo";
import type { BookComment, BookPageData } from "@/lib/bookApi";

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return {
    ...actual,
    useParams: vi.fn(),
  };
});

vi.mock("./ab/useBookPageVariant", () => ({
  BOOK_PAGE_EXPERIMENT_ID: "book_page_comic_v1",
  useBookPageVariant: vi.fn(() => ({ variant: "A", isOverride: false })),
}));

vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: vi.fn(() => ({ user: null, isLoading: false })),
}));

vi.mock("@/hooks/useBookRating", () => ({
  useBookRatings: vi.fn(() => ({ data: null })),
  useMyBookRating: vi.fn(() => ({ data: null })),
  useRateBook: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
}));

const toggleStatusMock = vi.fn();
const setStatusMock = vi.fn();
vi.mock("@/hooks/useBookshelf", () => ({
  useBookshelf: vi.fn(() => ({
    shelf: {},
    slugShelf: {},
    toggleStatus: toggleStatusMock,
    setStatus: setStatusMock,
  })),
}));

// Мокаем «тяжёлые» общие компоненты — они не относятся к странице книги
vi.mock("@/ui/Header", () => ({ Header: () => null }));
vi.mock("@/ui/Footer", () => ({ Footer: () => null }));
vi.mock("@/ui/MobileBottomNav", () => ({ MobileBottomNav: () => null }));
vi.mock("@/pages/NotFoundPage/NotFoundPage", () => ({
  default: () => <div>Страница не найдена</div>,
}));

vi.mock("@/hooks/useBook", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/useBook")>();
  return {
    ...actual,
    useBook: vi.fn(),
    useToggleBookLike: vi.fn(() => ({ mutate: vi.fn() })),
    useAddBookToTierList: vi.fn(() => ({ mutate: vi.fn() })),
    useMyTierLists: vi.fn(() => ({ data: [], isLoading: false })),
  };
});

vi.mock("@/lib/tierListApi", () => ({
  createTierList: vi.fn(),
}));

vi.mock("@/lib/affiliateLinks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/affiliateLinks")>();
  return {
    ...actual,
    getAffiliateLinks: vi.fn(actual.getAffiliateLinks),
  };
});

vi.mock("sileo", () => ({
  sileo: {
    action: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
    dismiss: vi.fn(),
  },
}));

import { useBook } from "@/hooks/useBook";
import { useBookshelf } from "@/hooks/useBookshelf";
import { useAuth } from "@/hooks/useAuthContext";
import { createTierList } from "@/lib/tierListApi";
import { getAffiliateLinks } from "@/lib/affiliateLinks";
import { sileo } from "sileo";

const mockedUseBook = vi.mocked(useBook);
const mockedUseBookshelf = vi.mocked(useBookshelf);
const mockedUseAuth = vi.mocked(useAuth);
const mockedUseParams = vi.mocked(useParams);
const mockedGetAffiliateLinks = vi.mocked(getAffiliateLinks);

const bookPageData: BookPageData = {
  book: {
    id: 1,
    slug: "velikij-getssbi",
    title: "Великий Гэтсби",
    author: "Ф. Скотт Фицджеральд",
    coverImageUrl: "https://example.com/cover.jpg",
    ogImageUrl: null,
    description: "Роман, ставший символом века джаза.",
    genre: "Роман",
    tags: ["Классика", "Драма"],
    status: "published",
    rating: 8.4,
    likesCount: 12,
    publishedYear: 1925,
    pageCount: 192,
    ageRating: null,
    isbn: null,
    contextChain: [
      {
        icon: "history",
        title: "Название придумала Зельда",
        text: "Фицджеральд дописал роман в Париже",
        sources: [
          {
            title: "Письма редактора",
            url: "https://example.com/letters",
            place: "с. 12",
          },
        ],
      },
      {
        icon: "menu_book",
        title: "Первая обложка",
        text: "На обложке 1925 года были глаза Дейзи",
      },
      {
        icon: "format_quote",
        title: "",
        text: "И вот я снова в том лете",
        quoteKind: "work",
      },
    ],
    readingGuide: null,
    readingProfile: null,
  },
  author: { id: 1, name: "Ф. Скотт Фицджеральд", slug: "f-skott-fitsdzherald" },
  tierLists: [
    {
      id: "tl-1",
      slug: "top-100",
      title: "Топ-100 классики",
      isPublic: true,
      authorUsername: "testuser",
      coverImageUrl: null,
      likesCount: 24,
      booksCount: 12,
      publishedAt: "2026-12-24T10:00:00.000Z",
      bookTier: { title: "Шедевр", color: "#FF6B6B" },
    },
  ],
  collections: [
    {
      id: 1,
      slug: "velikie-romany",
      title: "Великие романы",
      type: "curated",
      coverImageUrl: "/uploads/romans.jpg",
      booksCount: 21,
    },
  ],
  celebrities: [{ id: 1, slug: "stephen-king", name: "Стивен Кинг", category: "writer", photoUrl: "/uploads/king.jpg" }],
  similarBooks: [],
  otherBooksByAuthor: [],
  comments: { items: [], total: 0 },
  userLike: false,
};

function renderPage(initialEntries: string[] = ["/books/velikij-getssbi"]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <HelmetProvider>
          <PromptProvider>
            <BookPage />
          </PromptProvider>
        </HelmetProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("BookPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedUseParams.mockReturnValue({ slug: "velikij-getssbi" });
  });

  it("показывает загрузку, пока данные не пришли", () => {
    mockedUseBook.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      refetch: vi.fn(),
    } as never);
    const { container } = renderPage();
    // Spinner (aria-hidden, без текста) — проверяем по классу анимации
    expect(container.querySelector(".animate-spin")).toBeTruthy();
  });

  it("не показывает каталожную оценку 8.4: вместо неё блок рейтинга читателей", () => {
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    // Book.rating (редакционная оценка) на странице больше не выводится (§3)
    expect(screen.queryAllByText("8.4")).toHaveLength(0);
    expect(screen.getByText("Рейтинг BookStrata")).toBeTruthy();
    // Оценок нет (мок useBookRatings → data: null) → честная подпись
    expect(screen.getByText("Пока нет оценок")).toBeTruthy();
  });

  it('показывает оригинал, статус перевода, варианты и отдельные данные издания', () => {
    const editorialInfo = { unofficialTitle: true, originalTitle: 'The Great Gatsby', alternateTitles: ['Гэтсби'], authorNames: ['Первый', 'Второй'], edition: { year: 2021, translators: ['Е. Калашникова'] } };
    mockedUseBook.mockReturnValue({ data: { ...bookPageData, book: { ...bookPageData.book, editorialInfo, authorLinks: [{ position: 1, slug: 'second' }] } }, isLoading: false, isError: false } as never);
    renderPage();
    expect(screen.getByText(/неофициальное название/i)).toBeVisible();
    expect(screen.getByText('The Great Gatsby')).toBeVisible();
    expect(screen.getByText(/Другие названия: Гэтсби/)).toBeInTheDocument();
    expect(screen.getByText(/Е. Калашникова/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Второй' })).toHaveAttribute('href', '/authors/second');
  });

  it.each([
    [2015, 'Издательство: АСТ, 2022'],
    [2022, 'Издательство: АСТ'],
  ] as const)('показывает издание АСТ 2022 года без повтора года из шапки (%i)', (publishedYear, publisher) => {
    const editorialInfo = { edition: { publisher: 'АСТ', year: 2022 } };
    const book = { ...bookPageData.book, publishedYear, editorialInfo };
    mockedUseBook.mockReturnValue({ data: { ...bookPageData, book }, isLoading: false, isError: false } as never);
    renderPage();
    expect(screen.getByText(String(publishedYear))).toBeVisible();
    expect(screen.getByText(publisher)).toBeInTheDocument();
    expect(screen.queryByText(/Год издания:/)).not.toBeInTheDocument();
  });

  it("рендерит hero: название, автор, жанр, год, теги и блок рейтинга", async () => {
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { level: 1, name: "Великий Гэтсби" }),
      ).toBeTruthy();
    });
    expect(screen.getAllByText("Ф. Скотт Фицджеральд").length).toBeGreaterThan(
      0,
    );
    expect(screen.getAllByText("Роман").length).toBeGreaterThan(0);
    expect(screen.getAllByText("1925").length).toBeGreaterThan(0);
    expect(screen.getByText("#Классика")).toBeTruthy();
    // Каталожная оценка каталога в hero не участвует — показываем только читательский блок
    expect(screen.queryAllByText("8.4")).toHaveLength(0);
    expect(screen.getByText("Рейтинг BookStrata")).toBeTruthy();
    // Объём книги в выходных данных hero (192 → «страницы»)
    expect(screen.getByText("192 страницы")).toBeTruthy();
    // Основная кнопка полки называет действие явно: «Хочу прочитать»
    expect(
      screen.getByRole("button", { name: /хочу прочитать/i }),
    ).toBeTruthy();
    expect(screen.queryByText("12 лайков")).toBeNull();
    // Описание (лонгрид) видно всем, включая гостя
    expect(
      screen.getByText("Роман, ставший символом века джаза."),
    ).toBeTruthy();
    expect(screen.getByText("Читать полностью")).toBeTruthy();
    // Scroll-индикатор после hero
    expect(screen.getByText("Дальше по странице")).toBeTruthy();
    // Гостю нижний контент теперь доступен (ContentLock временно отключен)
    expect(screen.getByText("Топ-100 классики")).toBeTruthy();
    expect(screen.getByText("Великие романы")).toBeTruthy();
    expect(screen.getByText("Стивен Кинг")).toBeTruthy();
    expect(screen.getByText("Обсуждение")).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: "Ключевые герои" }),
    ).toBeNull();
  });

  it("даёт из карточки книги перейти к циклу и передаёт slug книги для возврата", async () => {
    mockedUseBook.mockReturnValue({
      data: {
        ...bookPageData,
        book: { ...bookPageData.book, seriesOrder: 2 },
        series: { id: 9, name: "Летопись севера", slug: "sever" },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    renderPage();

    const seriesLinks = screen.getAllByRole("link", {
      name: "Летопись севера",
    });
    expect(seriesLinks.length).toBeGreaterThan(0);
    for (const link of seriesLinks) {
      expect(link).toHaveAttribute("href", "/series/sever");
    }
    expect(seriesLinks[0]).toHaveAttribute("href", "/series/sever");
  });

  it("при наличии characters рендерит блок «Ключевые герои» и якорную ссылку в сайдбаре", async () => {
    mockedUseBook.mockReturnValue({
      data: {
        ...bookPageData,
        characters: [
          {
            id: 1,
            characterId: 11,
            slug: "jay-gatsby",
            name: "Джей Гэтсби",
            aliases: ["Джеймс Гэтц"],
            universeSlug: null,
            role: "protagonist",
            summary: "Загадочный миллионер, устраивающий пышные вечеринки.",
            traits: ["Мечтатель", "Романтик"],
            relations: [],
            otherBooks: [],
          },
          {
            id: 2,
            characterId: 12,
            slug: "nick-carraway",
            name: "Ник Каррауэй",
            aliases: [],
            universeSlug: null,
            role: "supporting",
            summary: "Рассказчик истории.",
            traits: [],
            relations: [],
            otherBooks: [],
          },
        ],
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Ключевые герои" }),
      ).toBeInTheDocument();
    });
    expect(screen.getByText("Джей Гэтсби")).toBeInTheDocument();
    // Пункт оглавления ведёт на секцию героев (счётчик — отдельный элемент)
    const anchor = screen.getByRole("link", { name: /Ключевые герои/i });
    expect(anchor).toHaveAttribute("href", "#characters");
  });

  it("раскрывает подборки и рекомендации независимо, сохраняя ссылки и данные карточек", async () => {
    const user = userEvent.setup();
    const collections = Array.from({ length: 5 }, (_, id) => ({
      ...bookPageData.collections[0], id, slug: `list-${id}`, title: `Список ${id}`,
    }));
    const celebrities = Array.from({ length: 4 }, (_, id) => ({
      ...bookPageData.celebrities[0], id, slug: `person-${id}`, name: `Автор ${id}`,
    }));
    mockedUseBook.mockReturnValue({ data: { ...bookPageData, collections, celebrities } } as never);
    renderPage();
    const lists = within(await screen.findByRole("region", { name: /В подборках 5/ }));
    const people = within(screen.getByRole("region", { name: /Кто рекомендует 4/ }));
    const list = lists.getByRole("link", { name: /Список 0/ });
    expect(list).toHaveAttribute("href", "/collections/list-0");
    expect(list).toHaveTextContent(/Подборка редакции.*21 книга/);
    expect(list.querySelector("img")).toHaveAttribute("src", "/uploads/romans.jpg");
    const person = people.getByRole("link", { name: /Автор 0/ });
    expect(person).toHaveAttribute("href", "/celebrities/person-0");
    expect(person).toHaveTextContent("Писатель");
    expect(person.querySelector("img")).toHaveAttribute("src", "/uploads/king.jpg");
    expect(lists.getAllByRole("link")).toHaveLength(3);
    await user.click(lists.getByRole("button", { name: "Показать ещё 2 подборки" }));
    expect(lists.getAllByRole("link")).toHaveLength(5);
    expect(people.getAllByRole("link")).toHaveLength(3);
    await user.click(people.getByRole("button", { name: "Показать ещё 1" }));
    await user.click(lists.getByRole("button", { name: "Свернуть" }));
    expect(lists.getAllByRole("link")).toHaveLength(3);
    expect(people.getAllByRole("link")).toHaveLength(4);
    await user.click(people.getByRole("button", { name: "Свернуть" }));
    expect(people.getAllByRole("link")).toHaveLength(3);
  });

  it("только рекомендации: есть якорь, нет пустой подборки и кнопки раскрытия", async () => {
    mockedUseBook.mockReturnValue({ data: { ...bookPageData, collections: [] } } as never);
    renderPage();
    const section = await screen.findByRole("region", { name: /Кто рекомендует 1/ });
    expect(document.getElementById("celebrities")).toBe(section);
    expect(document.getElementById("collections")).toBeNull();
    expect(screen.queryByRole("heading", { name: /В подборках/ })).toBeNull();
    expect(within(section).queryByRole("button")).toBeNull();
  });

  it("оглавление: пункты совпадают с отрендеренными секциями и идут в том же порядке", async () => {
    mockedUseBook.mockReturnValue({
      data: {
        ...bookPageData,
        characters: [
          {
            id: 1,
            characterId: 11,
            slug: "jay-gatsby",
            name: "Джей Гэтсби",
            aliases: [],
            universeSlug: null,
            role: "protagonist",
            summary: "Загадочный миллионер.",
            traits: [],
            relations: [],
            otherBooks: [],
          },
        ],
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    const toc = await screen.findByRole("navigation", {
      name: "Содержание страницы книги",
    });
    const hrefs = Array.from(toc.querySelectorAll("a")).map((a) =>
      (a.getAttribute("href") ?? "").replace("#", ""),
    );
    expect(hrefs.length).toBeGreaterThan(0);

    // Каждый пункт ведёт на существующую секцию, и порядок в DOM тот же
    const positions = hrefs.map((id) => {
      const el = document.getElementById(id);
      expect(el, `секция #${id} должна существовать`).not.toBeNull();
      return Array.from(document.querySelectorAll("[id]")).indexOf(el!);
    });
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(hrefs).toContain("discussion");
  });

  it("рендерит смысловые блоки книги при наличии bookInsights", async () => {
    mockedUseBook.mockReturnValue({
      data: {
        ...bookPageData,
        book: {
          ...bookPageData.book,
          bookInsights: {
            terms: [{ term: "Новояз", definition: "Язык контроля." }],
          },
        },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Глоссарий книги" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Новояз")).toBeInTheDocument();
  });

  it("не рендерит пустую секцию-обёртку и якоря при bookInsights: {}", async () => {
    mockedUseBook.mockReturnValue({
      data: {
        ...bookPageData,
        book: {
          ...bookPageData.book,
          bookInsights: {},
        },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    const { container } = renderPage();

    expect(
      await screen.findByRole("heading", { name: "Великий Гэтсби" }),
    ).toBeInTheDocument();
    expect(
      container.querySelector('section[aria-label="Смысловые блоки книги"]'),
    ).toBeNull();
    expect(screen.queryByRole("link", { name: /Глоссарий книги/i })).toBeNull();
    expect(
      screen.queryByRole("link", { name: /Вопросы для размышления/i }),
    ).toBeNull();
  });

  it("добавляет якорные ссылки в сайдбар только для заполненных смысловых секций", async () => {
    mockedUseBook.mockReturnValue({
      data: {
        ...bookPageData,
        book: {
          ...bookPageData.book,
          bookInsights: {
            terms: [{ term: "Новояз", definition: "Язык контроля." }],
            questions: ["Что такое свобода?"],
          },
        },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    await screen.findByRole("heading", { name: "Глоссарий книги" });
    expect(
      screen.getByRole("link", { name: /Глоссарий книги/i }),
    ).toHaveAttribute("href", "#terms");
    expect(
      screen.getByRole("link", { name: /Вопросы для размышления/i }),
    ).toHaveAttribute("href", "#questions");
    expect(screen.queryByRole("link", { name: /Модели и схемы/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /Практикум/i })).toBeNull();
    expect(
      screen.queryByRole("link", { name: /Насколько это доказательно/i }),
    ).toBeNull();
  });

  it("рендерит плашку возрастного ценза 18+ в мета-строке и флажок на обложке", async () => {
    mockedUseBook.mockReturnValue({
      data: {
        ...bookPageData,
        book: {
          ...bookPageData.book,
          ageRating: "18+",
        },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    const { container } = renderPage();

    await waitFor(() => {
      const badges = screen.getAllByText("18+");
      expect(badges.length).toBe(2);
      expect(
        container.querySelector(".bp-age-rating-badge--adult"),
      ).toBeInTheDocument();
      expect(
        container.querySelector(".book-cover-badge-18"),
      ).toBeInTheDocument();
    });
  });

  it("показывает «Стоит ли читать?» при заполненном AI-паспорте", async () => {
    mockedUseBook.mockReturnValue({
      data: {
        ...bookPageData,
        book: {
          ...bookPageData.book,
          readingGuide: {
            short_hook: "История любви и мифа об американской мечте.",
            target_audience: "Ценителям лиричной прозы и атмосферных романов.",
            friction_points: "Тем, кто ждёт динамичного сюжета.",
            reading_pace: "Размеренный",
            difficulty: "Легкое чтение",
            vibe: "Ностальгия и блеск",
            key_takeaways: ["Цена мечты", "Иллюзия и реальность"],
          },
        },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Стоит ли читать?" }),
      ).toBeTruthy();
    });
    // хук рендерится в editorial-блоке (blockquote)
    expect(
      screen.getByText("История любви и мифа об американской мечте."),
    ).toBeTruthy();
    expect(screen.getByText("Кому понравится")).toBeTruthy();
    expect(screen.getByText("Кому пропустить")).toBeTruthy();
  });

  it("не показывает «Стоит ли читать?» без AI-паспорта", async () => {
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { level: 1, name: "Великий Гэтсби" }),
      ).toBeTruthy();
    });
    expect(
      screen.queryByRole("heading", { name: "Стоит ли читать?" }),
    ).toBeNull();
  });

  it("крошки показывают тир-лист при ?from= (путь Тир-лист → Книга)", async () => {
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage(["/books/velikij-getssbi?from=tl-1"]);

    // Крошечная ссылка (первая) ведёт на тир-лист по id
    const links = await screen.findAllByRole("link", {
      name: "Топ-100 классики",
    });
    expect(links[0]).toHaveAttribute("href", "/tier-lists/tl-1");
    // Звено по жанру в крошках при ?from= не показывается — путь идёт от тир-листа
    // (жанр-чип в теле страницы остаётся ссылкой — это отдельный элемент)
    const nav = screen.getByRole("navigation", { name: "Хлебные крошки" });
    expect(within(nav).queryByRole("link", { name: "Роман" })).toBeNull();
    expect(within(nav).queryByText("Роман")).toBeNull();
  });

  it("крошки находят тир-лист и по slug в ?from=", async () => {
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage(["/books/velikij-getssbi?from=top-100"]);

    // Крошечная ссылка (первая) ведёт на тир-лист по id
    const links = await screen.findAllByRole("link", {
      name: "Топ-100 классики",
    });
    expect(links[0]).toHaveAttribute("href", "/tier-lists/tl-1");
  });

  it("без объёма в данных строка со страницами не появляется", async () => {
    mockedUseBook.mockReturnValue({
      data: {
        ...bookPageData,
        book: { ...bookPageData.book, pageCount: null },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    await screen.findByRole("heading", { name: "Великий Гэтсби" });
    expect(screen.queryByText(/^\d+ (страница|страницы|страниц)$/)).toBeNull();
  });

  it("блок «Книга» в hero, остальные факты в рубрике, цитата под рубрикой (§9.2, §1.3)", async () => {
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    // Hero: блок «Книга» полностью (даже если в лонгриде он не первый) + ссылка на остальные
    expect(await screen.findByText("Факт о книге")).toBeInTheDocument();
    const more = screen.getByRole("button", { name: /Ещё 1 факт о книге/ });
    expect(more).toBeInTheDocument();
    expect(screen.getByText("Первая обложка")).toBeInTheDocument();

    // В рубрике блок «Книга» не дублируется, туда попадает прежний первый факт
    const section = screen.getByRole("region", { name: "За страницами книги" });
    expect(
      within(section).getByRole("heading", { name: "Название придумала Зельда" }),
    ).toBeInTheDocument();
    expect(within(section).queryByText("Первая обложка")).toBeNull();

    // Цитата — отдельный блок под рубрикой, с подписью книги
    expect(screen.getByText("Из книги «Великий Гэтсби»")).toBeInTheDocument();
    expect(screen.getAllByText("И вот я снова в том лете")).toHaveLength(1);
  });

  it("в рубрике «За страницами книги» можно поделиться фактом и открыть его источник", async () => {
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    const facts = within(await screen.findByRole("region", { name: "За страницами книги" }));
    expect(facts.getByRole("button", { name: /Поделиться фактом/ })).toBeVisible();
    await userEvent.click(facts.getByRole("button", { name: "Источник" }));
    expect(screen.getByRole("link", { name: /Письма редактора/ })).toHaveAttribute("href", "https://example.com/letters");
  });

  it("всплывающего опроса о цели визита больше нет (§9.4)", async () => {
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    await screen.findByText("Факт о книге");
    expect(screen.queryByText(/Скачать книгу/)).toBeNull();
    expect(screen.queryByText(/Читать онлайн/)).toBeNull();
  });

  it("вопрос после фактов есть, вопрос после гида — только при гиде (§9.4)", async () => {
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    const { unmount } = renderPage();

    expect(
      await screen.findByText("Узнали что-то новое о книге?"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Помогли определиться с книгой?")).toBeNull();
    unmount();

    mockedUseBook.mockReturnValue({
      data: {
        ...bookPageData,
        book: {
          ...bookPageData.book,
          readingGuide: {
            short_hook: "История любви и мифа об американской мечте.",
            target_audience: "Ценителям лиричной прозы.",
            friction_points: "Тем, кто ждёт динамичного сюжета.",
            reading_pace: "Размеренный",
            difficulty: "Легкое чтение",
            vibe: "Ностальгия и блеск",
            key_takeaways: ["Цена мечты"],
          },
        },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    expect(
      await screen.findByText("Помогли определиться с книгой?"),
    ).toBeInTheDocument();
  });

  it("«Хочу прочитать» добавляет книгу на полку (want_to_read)", async () => {
    toggleStatusMock.mockClear();
    mockedUseAuth.mockReturnValue({
      user: { id: 1 } as never,
      isLoading: false,
    } as never);
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    const button = await screen.findByRole("button", {
      name: /хочу прочитать/i,
    });
    await userEvent.click(button);

    expect(toggleStatusMock).toHaveBeenCalledWith(
      "1",
      "want_to_read",
      expect.objectContaining({ title: "Великий Гэтсби" }),
      expect.objectContaining({ pulse: true }),
    );
    mockedUseAuth.mockReturnValue({ user: null, isLoading: false } as never);
  });

  it("гость тоже может добавить книгу на полку (локальная полка, без редиректа)", async () => {
    toggleStatusMock.mockClear();
    mockedUseAuth.mockReturnValue({ user: null, isLoading: false } as never);
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    const button = await screen.findByRole("button", {
      name: /хочу прочитать/i,
    });
    await userEvent.click(button);

    expect(toggleStatusMock).toHaveBeenCalledWith(
      "1",
      "want_to_read",
      expect.objectContaining({ title: "Великий Гэтсби" }),
      expect.objectContaining({ pulse: true }),
    );
  });

  it("добавление на полку не показывает тост (уведомление — пульс кнопки «Полка» в шапке)", async () => {
    vi.mocked(sileo.action).mockClear();
    vi.mocked(sileo.success).mockClear();
    toggleStatusMock.mockClear();
    mockedUseAuth.mockReturnValue({ user: null, isLoading: false } as never);
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    const button = await screen.findByRole("button", {
      name: /хочу прочитать/i,
    });
    await userEvent.click(button);

    expect(toggleStatusMock).toHaveBeenCalledWith(
      "1",
      "want_to_read",
      expect.objectContaining({ title: "Великий Гэтсби" }),
      expect.objectContaining({ pulse: true }),
    );
    expect(sileo.action).not.toHaveBeenCalled();
    expect(sileo.success).not.toHaveBeenCalled();
  });

  it("книга уже на полке → кнопка «Уже в плане»", async () => {
    mockedUseBookshelf.mockReturnValue({
      shelf: { "1": "want_to_read" },
      slugShelf: {},
      toggleStatus: toggleStatusMock,
    } as never);
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    expect(await screen.findByText("Уже в плане")).toBeTruthy();
    expect(within(screen.getByRole("group", { name: "Статус чтения" }))
      .getByRole("button", { name: "В планах" })).toHaveAttribute("aria-pressed", "true");
    mockedUseBookshelf.mockReturnValue({
      shelf: {},
      slugShelf: {},
      toggleStatus: toggleStatusMock,
    } as never);
  });

  it("книга уже на полке (read) → кнопка «Прочитано» ведёт на полку, статус не трогает", async () => {
    toggleStatusMock.mockClear();
    mockedUseBookshelf.mockReturnValue({
      shelf: { "1": "read" },
      slugShelf: {},
      toggleStatus: toggleStatusMock,
    } as never);
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    const readBtn = await screen.findByRole("button", { name: /прочитано/i });
    await userEvent.click(readBtn);

    expect(toggleStatusMock).not.toHaveBeenCalled();
  });

  it("единая кнопка добавляет на полку в «Хочу прочитать» с количеством страниц", async () => {
    toggleStatusMock.mockClear();
    mockedUseBookshelf.mockReturnValue({
      shelf: {},
      slugShelf: {},
      toggleStatus: toggleStatusMock,
      setStatus: setStatusMock,
    } as never);
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { name: /хочу прочитать/i }),
    );

    expect(toggleStatusMock).toHaveBeenCalledWith(
      "1",
      "want_to_read",
      expect.objectContaining({ title: "Великий Гэтсби", pageCount: 192 }),
      expect.objectContaining({ pulse: true }),
    );
  });

  it("показывает ошибку с кнопкой повтора при сбое загрузки", () => {
    mockedUseBook.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      refetch: vi.fn(),
    } as never);
    renderPage();
    expect(
      screen.getByText("Не удалось загрузить страницу книги"),
    ).toBeTruthy();
    expect(screen.getByText("Попробовать снова")).toBeTruthy();
  });

  it("показывает 404, если книга не найдена", () => {
    mockedUseBook.mockReturnValue({
      data: null,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();
    expect(screen.getByText("Страница не найдена")).toBeTruthy();
  });

  it("не zero: разворачивает описание по кнопке «Читать полностью»", async () => {
    mockedUseAuth.mockReturnValue({
      user: { id: 1 } as never,
      isLoading: false,
    } as never);
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    const toggleBtn = await screen.findByText("Читать полностью");
    await userEvent.click(toggleBtn);
    expect(screen.getByText("Свернуть")).toBeTruthy();
    // Авторизованному не показывается замок
    expect(
      screen.queryByText(
        "Зарегистрируйтесь, чтобы посмотреть лонгрид и увидеть отзывы",
      ),
    ).toBeNull();
  });

  it("описание без отдельной рамки и подсказка о пользе гида (§2)", async () => {
    mockedUseAuth.mockReturnValue({
      user: { id: 1 } as never,
      isLoading: false,
    } as never);
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    const desc = await screen.findByText("Роман, ставший символом века джаза.");
    // Рамка и фон у описания убраны — обёртка без border/bg
    const wrapper = desc.parentElement as HTMLElement;
    expect(wrapper.className).not.toContain("border");
    expect(wrapper.className).not.toContain("bg-(--bp-surface-container-low)");

    // Польза гида и отсутствие полного текста — обычным текстом, без окна
    const note = screen.getByText(/Гид по книге без спойлеров/);
    expect(note).toBeInTheDocument();
    // Подсказка стоит ниже действий и совместимости, а не под описанием
    const shelf = screen.getAllByRole("button", {
      name: /Хочу прочитать|Уже в плане|Прочитано/,
    })[0];
    expect(
      shelf.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      screen.getByText(/Полного текста и файла для скачивания на BookStrata нет/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("гостю: весь контент страницы доступен (ContentLock временно отключен)", async () => {
    mockedUseAuth.mockReturnValue({ user: null, isLoading: false } as never);
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    // Верх (описание) виден без ограничений
    await waitFor(() => {
      expect(
        screen.getByText("Роман, ставший символом века джаза."),
      ).toBeTruthy();
    });
    expect(screen.getByText("Читать полностью")).toBeTruthy();
    // Нижний контент доступен: тир-листы, подборки, знаменитости, обсуждение
    expect(screen.getByText("Топ-100 классики")).toBeTruthy();
    expect(screen.getByText("Великие романы")).toBeTruthy();
    expect(screen.getByText("Стивен Кинг")).toBeTruthy();
    expect(screen.getByText("Обсуждение")).toBeTruthy();
    // Старого CTA (ContentLock) нет, но есть новый BookSignUpCta
    expect(
      screen.queryByText(
        "Зарегистрируйтесь, чтобы посмотреть лонгрид и увидеть отзывы",
      ),
    ).toBeNull();
    expect(screen.getByText("Присоединяйтесь к BookStrata")).toBeTruthy();
    expect(screen.getByText("Создать аккаунт")).toBeTruthy();
  });

  it("авторизованному виден весь нижний контент без CTA регистрации", async () => {
    mockedUseAuth.mockReturnValue({
      user: { id: 1 } as never,
      isLoading: false,
    } as never);
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    expect(await screen.findByText("Топ-100 классики")).toBeTruthy();
    expect(screen.getByText("Великие романы")).toBeTruthy();
    expect(screen.getByText("Стивен Кинг")).toBeTruthy();
    expect(screen.getByText("Обсуждение")).toBeTruthy();
    // Замка нет: ни надписи, ни CTA
    expect(
      screen.queryByText(
        "Зарегистрируйтесь, чтобы посмотреть лонгрид и увидеть отзывы",
      ),
    ).toBeNull();
    expect(screen.queryByText("Создать аккаунт")).toBeNull();
  });

  it("рендерит якорную ссылку на обсуждение в hero и секцию обсуждения", async () => {
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    const { container } = renderPage();

    await waitFor(() => {
      expect(
        screen.getByText("Роман, ставший символом века джаза."),
      ).toBeTruthy();
    });

    const discussionLink = container.querySelector('a[href="#discussion"]');
    expect(discussionLink).toBeInTheDocument();
  });

  it("создаёт новый тир-лист из выпадашки и добавляет в него книгу", async () => {
    const mutateMock = vi.fn();
    vi.mocked(createTierList).mockResolvedValue({
      id: "tl-new",
      title: "Любимое фэнтези",
      slug: "lyubimoe-fentezi",
      isPublic: false,
    } as never);

    // Подменяем моки: авторизованный пользователь + пустой список листов
    vi.mocked(useAuth).mockReturnValue({
      user: { id: 1 } as never,
      isLoading: false,
    } as never);
    vi.mocked(useBook).mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    const useBookModule = await import("@/hooks/useBook");
    vi.mocked(useBookModule.useMyTierLists).mockReturnValue({
      data: [],
      isLoading: false,
    } as never);
    vi.mocked(useBookModule.useAddBookToTierList).mockReturnValue({
      mutate: mutateMock,
    } as never);

    renderPage();

    await userEvent.click(await screen.findByText("В тир-лист"));
    await userEvent.click(await screen.findByText("Новый тир-лист"));
    await userEvent.type(
      await screen.findByPlaceholderText("Название тир-листа"),
      "Любимое фэнтези",
    );
    await userEvent.click(await screen.findByText("Создать и добавить"));

    await waitFor(() => {
      expect(createTierList).toHaveBeenCalledWith("Любимое фэнтези");
      expect(mutateMock).toHaveBeenCalledWith("tl-new");
    });
    // Выпадашка закрылась после успеха
    await waitFor(() => {
      expect(screen.queryByText("Создать и добавить")).toBeNull();
    });
  });

  it("меню тир-листов: «В тир-листах: N», ряд и «Без ряда», переход в редактор", async () => {
    const mutateMock = vi.fn();
    vi.mocked(useAuth).mockReturnValue({
      user: { id: 1 } as never,
      isLoading: false,
    } as never);
    vi.mocked(useBook).mockReturnValue({
      data: {
        ...bookPageData,
        myTierListMemberships: [
          {
            tierListId: "tl-ranked",
            title: "Любимое",
            slug: "lyubimoe",
            isPublic: true,
            isInList: true,
            tierId: 3,
            tierTitle: "S",
            tierColor: "#ff0000",
          },
          {
            tierListId: "tl-unranked",
            title: "Планы",
            slug: null,
            isPublic: false,
            isInList: true,
            tierId: null,
            tierTitle: null,
            tierColor: null,
          },
          {
            tierListId: "tl-empty",
            title: "Будущее",
            slug: null,
            isPublic: false,
            isInList: false,
            tierId: null,
            tierTitle: null,
            tierColor: null,
          },
        ],
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    const useBookModule = await import("@/hooks/useBook");
    vi.mocked(useBookModule.useAddBookToTierList).mockReturnValue({
      mutate: mutateMock,
    } as never);

    renderPage();

    // Счётчик в кнопке = число своих списков, где книга уже лежит
    await userEvent.click(await screen.findByText("В тир-листах: 2"));

    expect(screen.getByRole("link", { name: /Редактор тир-листов/ })).toHaveAttribute("href", "/templates");
    expect(await screen.findByText("Ряд: S")).toBeInTheDocument();
    expect(screen.getByText("Без ряда")).toBeInTheDocument();

    // Список без книги — добавляем
    await userEvent.click(screen.getByText("Будущее"));
    expect(mutateMock).toHaveBeenCalledWith("tl-empty");
    expect(mutateMock).toHaveBeenCalledTimes(1);

    // Уже добавленный список ведёт в редактор, а не добавляет книгу повторно
    await userEvent.click(screen.getByText("В тир-листах: 2"));
    await userEvent.click(screen.getByText("Любимое"));
    expect(mutateMock).toHaveBeenCalledTimes(1);
  });

  it("JSON-LD без aggregateRating (решение 14.08: риск спам-фильтра rich-результатов)", () => {
    const ld = buildBookJsonLd({
      title: "Великий Гэтсби",
      author: "Ф. Скотт Фицджеральд",
      coverImageUrl: "https://example.com/cover.jpg",
      description: "Роман, ставший символом века джаза.",
      genre: "Роман",
      publishedYear: 1925,
      isbn: null,
      url: "https://bookstrata.ru/books/velikij-getssbi",
    });

    expect(ld["@type"]).toBe("Book");
    expect(ld.name).toBe("Великий Гэтсби");
    expect(ld.datePublished).toBe("1925");
    expect(ld).not.toHaveProperty("aggregateRating");
  });

  it("title: «Название — Автор» без бренда, og:title с брендом", async () => {
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    await waitFor(() => {
      expect(document.title).toBe("Великий Гэтсби — Ф. Скотт Фицджеральд");
    });
    expect(
      document
        .querySelector('meta[property="og:title"]')
        ?.getAttribute("content"),
    ).toBe("Великий Гэтсби — Ф. Скотт Фицджеральд | BookStrata");
  });

  it("связывает JSON-LD старой карточки со страницей автора по данным API", async () => {
    mockedUseBook.mockReturnValue({ data: bookPageData, isLoading: false, isError: false } as never);
    renderPage();

    await waitFor(() => {
      const books = Array.from(
        document.querySelectorAll('script[type="application/ld+json"]'),
        (script) => JSON.parse(script.textContent || "{}"),
      ).filter((ld) => ld["@type"] === "Book");
      expect(books).toHaveLength(1);
      expect(books[0].author).toEqual({
        "@type": "Person",
        "@id": "https://bookstrata.ru/authors/f-skott-fitsdzherald#person",
        url: "https://bookstrata.ru/authors/f-skott-fitsdzherald",
        name: "Ф. Скотт Фицджеральд",
      });
    });
  });

  it("meta description собирается из блоков страницы", async () => {
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    await waitFor(() => {
      expect(
        document
          .querySelector('meta[name="description"]')
          ?.getAttribute("content"),
      ).toBe(
        "Великий Гэтсби — Ф. Скотт Фицджеральд: Роман, ставший символом века джаза. Тир-листы читателей.",
      );
    });
  });

  it("buildBookJsonLd добавляет isbn, inLanguage, url и mainEntityOfPage", () => {
    const ld = buildBookJsonLd({
      title: "Дюна",
      author: "Фрэнк Герберт",
      coverImageUrl: "https://example.com/cover.jpg",
      description: "Эпопея о пустынной планете.",
      genre: "Фантастика",
      publishedYear: 1965,
      isbn: "978-5-17-123456-7",
      url: "https://bookstrata.ru/books/dyuna",
    });

    expect(ld.isbn).toBe("978-5-17-123456-7");
    expect(ld.inLanguage).toBe("ru");
    expect(ld.url).toBe("https://bookstrata.ru/books/dyuna");
    expect(ld.mainEntityOfPage).toEqual({
      "@type": "WebPage",
      "@id": "https://bookstrata.ru/books/dyuna",
    });
  });

  it("buildBookJsonLd отдаёт numberOfPages и не врёт при нулевом объёме", () => {
    const base = {
      title: "Дюна",
      author: "Фрэнк Герберт",
      coverImageUrl: "https://example.com/cover.jpg",
      description: "Эпопея о пустынной планете.",
      genre: "Фантастика",
      publishedYear: 1965,
      isbn: null,
      url: "https://bookstrata.ru/books/dyuna",
    };

    expect(buildBookJsonLd({ ...base, pageCount: 412 }).numberOfPages).toBe(
      412,
    );
    expect(
      buildBookJsonLd({ ...base, pageCount: 0 }).numberOfPages,
    ).toBeUndefined();
    expect(buildBookJsonLd(base).numberOfPages).toBeUndefined();
  });

  it("buildBookJsonLd без isbn не добавляет поле isbn", () => {
    const ld = buildBookJsonLd({
      title: "Дюна",
      author: "Фрэнк Герберт",
      coverImageUrl: "https://example.com/cover.jpg",
      description: "Эпопея о пустынной планете.",
      genre: "Фантастика",
      publishedYear: 1965,
      isbn: null,
      url: "https://bookstrata.ru/books/dyuna",
    });

    expect(ld).not.toHaveProperty("isbn");
  });

  it("buildBookJsonLd: паспорт обогащает description, disambiguatingDescription и keywords, БЕЗ review", () => {
    const ld = buildBookJsonLd({
      title: "Дюна",
      author: "Фрэнк Герберт",
      coverImageUrl: "https://example.com/cover.jpg",
      description: "Эпопея о пустынной планете.",
      genre: "Фантастика",
      publishedYear: 1965,
      isbn: null,
      readingGuide: {
        short_hook: "Политическая экология пустынной планеты.",
        target_audience: "Любителям масштабной фантастики.",
        friction_points: "Тем, кто не любит многотомные саги.",
        reading_pace: "Размеренный",
        difficulty: "Средняя сложность",
        vibe: "Мистика пустыни",
        key_takeaways: ["Экология", "Политика", "Мессианство"],
      },
      url: "https://bookstrata.ru/books/dyuna",
    });

    expect(ld.description).toBe(
      "Политическая экология пустынной планеты. Эпопея о пустынной планете.",
    );
    expect(ld.disambiguatingDescription).toBe(
      "Политическая экология пустынной планеты.",
    );
    expect(ld.keywords).toContain("Мистика пустыни");
    expect(ld.keywords).toContain("Экология");
    expect(ld.keywords).toContain("Фантастика");
    // Синтетический Review сознательно НЕ размечаем (риск спам-фильтров)
    expect(ld).not.toHaveProperty("review");
  });

  it("buildBookJsonLd без паспорта не добавляет SEO-полей паспорта", () => {
    const ld = buildBookJsonLd({
      title: "Дюна",
      author: "Фрэнк Герберт",
      coverImageUrl: "https://example.com/cover.jpg",
      description: "Эпопея о пустынной планете.",
      genre: "Фантастика",
      publishedYear: 1965,
      isbn: null,
      url: "https://bookstrata.ru/books/dyuna",
    });

    expect(ld).not.toHaveProperty("disambiguatingDescription");
    expect(ld).not.toHaveProperty("keywords");
    expect(ld).not.toHaveProperty("review");
    expect(ld.description).toBe("Эпопея о пустынной планете.");
  });

  it("buildBookJsonLd: добавляет комментарии читателей как Schema.org Comment, фильтруя удалённые", () => {
    const comments: BookComment[] = [
      {
        id: 1,
        content: "Прекрасный глубокий роман о выживании.",
        likesCount: 5,
        editedAt: null,
        createdAt: "2026-05-10T14:30:00.000Z",
        user: { id: 10, username: "paul_atreides", avatarUrl: null },
      },
      {
        id: 2,
        content: "Комментарий удален",
        likesCount: 0,
        editedAt: null,
        createdAt: "2026-05-11T10:00:00.000Z",
        isDeleted: true,
        user: { id: 11, username: "deleted_user", avatarUrl: null },
      },
    ];

    const ld = buildBookJsonLd({
      title: "Дюна",
      author: "Фрэнк Герберт",
      coverImageUrl: "https://example.com/cover.jpg",
      description: "Эпопея о пустынной планете.",
      genre: "Фантастика",
      publishedYear: 1965,
      isbn: null,
      url: "https://bookstrata.ru/books/dyuna",
      comments,
    });

    expect(ld.comment).toEqual([
      {
        "@type": "Comment",
        text: "Прекрасный глубокий роман о выживании.",
        dateCreated: "2026-05-10T14:30:00.000Z",
        upvoteCount: 5,
        author: {
          "@type": "Person",
          name: "paul_atreides",
        },
      },
    ]);
  });

  it("buildBookJsonLd без комментариев не добавляет поле comment", () => {
    const ld = buildBookJsonLd({
      title: "Дюна",
      author: "Фрэнк Герберт",
      coverImageUrl: "https://example.com/cover.jpg",
      description: "Эпопея о пустынной планете.",
      genre: "Фантастика",
      publishedYear: 1965,
      isbn: null,
      url: "https://bookstrata.ru/books/dyuna",
      comments: [],
    });

    expect(ld).not.toHaveProperty("comment");
  });

  it("строит canonical строго по актуальному book.slug, даже если в маршруте старый slug", async () => {
    mockedUseParams.mockReturnValue({ slug: "staryj-slug-knigi" });
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    renderPage(["/books/staryj-slug-knigi"]);

    await waitFor(() => {
      const canonical = document.head.querySelector('link[rel="canonical"]');
      expect(canonical?.getAttribute("href")).toBe(
        "https://bookstrata.ru/books/velikij-getssbi",
      );
    });
  });
});

describe("BookPage: блок «Где читать»", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedUseParams.mockReturnValue({ slug: "velikij-getssbi" });
  });

  it("скрывает блок «Где читать», если список ссылок пуст", () => {
    mockedGetAffiliateLinks.mockReturnValue([]);
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    expect(screen.queryByText("Где читать")).not.toBeInTheDocument();
  });

  it("отображает блок «Где читать» при наличии ссылок", () => {
    mockedGetAffiliateLinks.mockReturnValue([
      {
        name: "Читай-город",
        url: "https://www.chitai-gorod.ru/search?phrase=test",
        iconName: "chitai-gorod",
      },
    ]);
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    expect(screen.getByText("Где читать")).toBeInTheDocument();
    expect(screen.getByText("Читай-город")).toBeInTheDocument();
  });

  it("«Где читать» стоит ниже оглавления в той же sticky-колонке", () => {
    mockedGetAffiliateLinks.mockReturnValue([
      {
        name: "Читай-город",
        url: "https://www.chitai-gorod.ru/search?phrase=test",
        iconName: "chitai-gorod",
      },
    ]);
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    const heading = screen.getByText("Где читать");
    const column = heading.closest("aside")!;
    expect(column.className).toContain("xl:sticky");
    // Рейтинг уходит при прокрутке, а содержание остаётся в той же колонке.
    const rating = screen.getByText("Рейтинг BookStrata").closest("aside");
    expect(column.previousElementSibling).toBe(rating);
    expect(column.parentElement).toHaveClass("xl:row-span-2");
    // Колонка высотой в экран и со своим скроллом — оглавление не уезжает вниз
    expect(column.className).toContain("xl:max-h-[calc(100dvh-7rem)]");
    expect(column.className).toContain("xl:overflow-y-auto");

    const toc = within(column).getByRole("navigation", {
      name: "Содержание страницы книги",
    });
    // Порядок DOM: сначала оглавление, потом «Где читать»
    expect(
      toc.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe("BookPage: мобильная адаптивность действий (360px)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedUseParams.mockReturnValue({ slug: "velikij-getssbi" });
    mockedUseAuth.mockReturnValue({
      user: { id: 1 } as never,
      isLoading: false,
    } as never);
    mockedUseBook.mockReturnValue({
      data: bookPageData,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
  });

  it("кнопки действий размещаются в flex-контейнере с переносом", async () => {
    renderPage();

    const wantBtn = await screen.findByRole("button", {
      name: /хочу прочитать/i,
    });
    const container = wantBtn.closest("div.relative")!;
    expect(container.className).toContain("flex-wrap");

    // Кнопки полки — общий ShelfStatusControl (стили в его CSS)
    expect(wantBtn.className).toContain("shelf-status-control__btn");

    const tierBtn = screen.getByRole("button", { name: /В тир-лист/i });
    expect(tierBtn).toBeInTheDocument();
  });

  it("выпадашка тир-листов открывается внутри контейнера действий и не уходит вправо", async () => {
    const user = userEvent.setup();
    renderPage();

    const tierBtn = await screen.findByRole("button", { name: /В тир-лист/i });
    const container = tierBtn.closest("div.relative");
    expect(container).not.toBeNull();

    await user.click(tierBtn);
    const panel = await screen
      .findByText("Мои тир-листы")
      .then((el) => el.closest("div.absolute"));

    expect(panel).not.toBeNull();
    expect(panel!.className).toContain("left-0");
    expect(panel!.className).not.toMatch(/(^|\s)right-0(\s|$)/);
  });

  it("имя автора в hero — ссылка на страницу автора при наличии slug", async () => {
    mockedUseBook.mockReturnValue({
      data: bookPageData, // author.slug = "f-skott-fitsdzherald"
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    const link = await screen.findByRole("link", {
      name: "Ф. Скотт Фицджеральд",
    });
    expect(link).toHaveAttribute("href", "/authors/f-skott-fitsdzherald");
  });

  it("без slug автора — обычный текст, ссылки нет", async () => {
    mockedUseBook.mockReturnValue({
      data: {
        ...bookPageData,
        author: { id: 1, name: "Ф. Скотт Фицджеральд", slug: null },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderPage();

    expect(await screen.findByRole("heading", { level: 1 })).toBeTruthy();
    expect(
      screen.queryByRole("link", { name: "Ф. Скотт Фицджеральд" }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByText("Ф. Скотт Фицджеральд").length).toBeGreaterThan(
      0,
    );
  });

  describe("перелинковка жанра (крошки и жанр-чип)", () => {
    function renderWithGenre(genre: string | null, entries?: string[]) {
      mockedUseBook.mockReturnValue({
        data: { ...bookPageData, book: { ...bookPageData.book, genre } },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as never);
      return renderPage(entries);
    }

    async function breadcrumbHrefs(): Promise<{
      labels: string[];
      hrefs: string[];
    }> {
      const nav = await screen.findByRole("navigation", {
        name: "Хлебные крошки",
      });
      const links = within(nav).getAllByRole("link");
      return {
        labels: links.map((a) => a.textContent ?? ""),
        hrefs: links.map((a) => a.getAttribute("href") ?? ""),
      };
    }

    it("распознанный жанр → Главная → Рейтинги → Классика (/topics/classics) → Книга", async () => {
      renderWithGenre("Классическая литература");

      const { labels, hrefs } = await breadcrumbHrefs();
      expect(labels).toEqual([
        "Главная",
        "Рейтинги",
        "Классика",
        "Великий Гэтсби",
      ]);
      expect(hrefs).toEqual([
        "/",
        "/rankings",
        "/topics/classics",
        "/books/velikij-getssbi",
      ]);
    });

    it("мульти-жанр → одно звено по первому распознанному жанру", async () => {
      renderWithGenre("Детектив, Классика");

      const { labels, hrefs } = await breadcrumbHrefs();
      expect(labels[2]).toBe("Детектив / Триллер");
      expect(hrefs[2]).toBe("/topics/thriller");
    });

    it("нераспознанный жанр → сырой текст со ссылкой на /rankings", async () => {
      renderWithGenre("Авангардный журнал");

      const { labels, hrefs } = await breadcrumbHrefs();
      expect(labels).toEqual([
        "Главная",
        "Рейтинги",
        "Авангардный журнал",
        "Великий Гэтсби",
      ]);
      expect(hrefs[2]).toBe("/rankings");
      expect(hrefs.some((h) => h.startsWith("/topics/"))).toBe(false);
    });

    it("без жанра → Главная → Рейтинги → Книга (звена категории нет)", async () => {
      renderWithGenre(null);

      const { labels } = await breadcrumbHrefs();
      expect(labels).toEqual(["Главная", "Рейтинги", "Великий Гэтсби"]);
    });

    it("?from= → цепочка тир-листа без звена «Рейтинги»", async () => {
      renderWithGenre("Роман", ["/books/velikij-getssbi?from=tl-1"]);

      const { labels, hrefs } = await breadcrumbHrefs();
      expect(labels).toEqual(["Главная", "Топ-100 классики", "Великий Гэтсби"]);
      expect(hrefs[1]).toBe("/tier-lists/tl-1");
      expect(labels).not.toContain("Рейтинги");
    });

    it("жанр-чип в теле страницы — ссылка на /topics/:id", async () => {
      renderWithGenre("Классическая литература");

      const chipLinks = await screen.findAllByRole("link", {
        name: "Классическая литература",
      });
      expect(chipLinks.length).toBeGreaterThan(0);
      for (const link of chipLinks) {
        expect(link).toHaveAttribute("href", "/topics/classics");
      }
    });

    it("жанр-чип нераспознанного жанра ведёт на /rankings", async () => {
      renderWithGenre("Авангардный журнал");

      const chipLinks = await screen.findAllByRole("link", {
        name: "Авангардный журнал",
      });
      expect(chipLinks.length).toBeGreaterThan(0);
      for (const link of chipLinks) {
        expect(link).toHaveAttribute("href", "/rankings");
      }
    });

    it("жанр без хаба топика (ромэнтези) → крошки и чип ведут на /rankings, не на /topics/romantasy", async () => {
      renderWithGenre("Ромэнтези");

      const { labels, hrefs } = await breadcrumbHrefs();
      expect(hrefs.some((h) => h.startsWith("/topics/"))).toBe(false);
      expect(hrefs[2]).toBe("/rankings");
      expect(labels[2]).toBe("Ромэнтези");

      const chipLinks = await screen.findAllByRole("link", {
        name: "Ромэнтези",
      });
      for (const link of chipLinks) {
        expect(link).toHaveAttribute("href", "/rankings");
      }
    });
  });

  it("на компьютере обложка занимает ширину первой колонки общей сетки", async () => {
    const { container } = renderPage();

    await screen.findByRole("heading", { level: 1 });
    const heroGrid = container.querySelector("main > section.grid");
    expect(heroGrid).not.toBeNull();
    expect(heroGrid).toHaveClass("lg:grid-cols-subgrid");
    expect(heroGrid!.parentElement).toHaveClass(
      "lg:grid-cols-[clamp(200px,22vw,288px)_minmax(0,1fr)]",
      "xl:grid-cols-[clamp(220px,18vw,320px)_minmax(0,1fr)_248px]",
    );
    expect(heroGrid!.querySelector(".book-3d-parallax-inner")).toHaveClass("lg:w-full");
  });

  it("под обложкой можно отметить книгу, а справа остаётся кнопка полки", async () => {
    mockedUseBookshelf.mockReturnValue({
      shelf: {}, slugShelf: {}, setStatus: setStatusMock, toggleStatus: toggleStatusMock,
    } as never);
    const { container } = renderPage();

    await screen.findByRole("heading", { level: 1 });
    const heroGrid = container.querySelector("main > section.grid");
    const panel = screen.getByRole("group", { name: "Статус чтения" });
    const counters = screen.getByLabelText("Отметки читателей").parentElement!;
    expect(counters).toContainElement(panel);
    expect(screen.getByRole("button", { name: /Хочу прочитать/i })).toBeInTheDocument();
    await userEvent.click(within(panel).getByRole("button", { name: "Читаю" }));
    expect(setStatusMock).toHaveBeenCalledWith(
      "1", "reading", expect.objectContaining({ title: "Великий Гэтсби" }),
      expect.objectContaining({ source: "book_page" }),
    );
    const shelfControl = container.querySelector(".shelf-status-control");
    const actions = shelfControl?.parentElement;

    expect(heroGrid).not.toBeNull();
    expect(actions).not.toBeNull();
    expect(actions).toHaveClass(
      "z-30",
      "order-3",
      "lg:col-start-2",
      "lg:row-start-2",
    );
    expect(counters).toHaveClass(
      "order-4",
      "lg:col-start-1",
      "lg:row-start-2",
      "lg:row-span-3",
    );
    // На телефоне счётчики сразу после блока кнопок, до остальных блоков
    expect(counters.parentElement).toBe(heroGrid);
    expect(actions!.parentElement).toBe(heroGrid);
    expect(actions!.nextElementSibling).toBe(counters);
  });

  it("подсказка о тир-листах стоит рядом с кнопками, а не в строке «Дальше по странице»", async () => {
    const { container } = renderPage();

    await screen.findByRole("heading", { level: 1 });
    const hint = screen.getByText(
      "Сохраняйте книги и создавайте тир-листы из прочитанных",
    );
    const counters = screen.getByLabelText("Отметки читателей");
    const actions = container.querySelector(".shelf-status-control")?.parentElement;

    expect(actions).not.toBeUndefined();
    // Под кнопками на компьютере, а на телефоне — после счётчиков
    expect(hint).toHaveClass("order-5", "lg:col-start-2", "lg:row-start-3");
    expect(hint.parentElement).toBe(actions!.parentElement);
    expect(counters.parentElement?.nextElementSibling).toBe(hint);
  });
});

describe("buildDescriptionSnippet", () => {
  it("без доп. данных — база и описание", () => {
    expect(
      buildDescriptionSnippet({
        title: "Дюна",
        author: "Фрэнк Герберт",
        description: "Роман о пустынной планете.",
      }),
    ).toBe("Дюна — Фрэнк Герберт: Роман о пустынной планете.");
  });

  it("без автора — база без тире", () => {
    expect(
      buildDescriptionSnippet({
        title: "Гэтсби",
        author: null,
        description: "Роман.",
      }),
    ).toBe("Гэтсби: Роман.");
  });

  it("гид, тир-листы и похожие уходят в хвост описания", () => {
    expect(
      buildDescriptionSnippet({
        title: "Гэтсби",
        author: "Фицджеральд",
        description: "Роман.",
        hasReadingGuide: true,
        hasSimilarBooks: true,
        tierListsCount: 3,
      }),
    ).toBe(
      "Гэтсби — Фицджеральд: Роман. Гид по чтению, тир-листы читателей и похожие книги.",
    );
  });

  it("каталожная оценка в meta description не попадает", () => {
    // rating больше не входит в контракт: редакционная оценка не индексируется
    const snippet = buildDescriptionSnippet({
      title: "Дюна",
      author: "Ф. Герберт",
      description: "Роман.",
      // @ts-expect-error — поле удалено из BookDescriptionInput намеренно
      rating: 9.1,
    });
    expect(snippet).not.toContain("оценк");
    expect(snippet).toBe("Дюна — Ф. Герберт: Роман.");
  });

  it("добавляет маркер 'мысли читателей' в хвост при commentsCount > 0", () => {
    const withComments = buildDescriptionSnippet({
      title: "1984",
      author: "Джордж Оруэлл",
      description: "Роман-антиутопия.",
      commentsCount: 5,
    });
    expect(withComments).toBe(
      "1984 — Джордж Оруэлл: Роман-антиутопия. Мысли читателей.",
    );

    const zeroComments = buildDescriptionSnippet({
      title: "1984",
      author: "Джордж Оруэлл",
      description: "Роман-антиутопия.",
      commentsCount: 0,
    });
    expect(zeroComments).not.toMatch(/мысли читателей/i);
  });

  it("приоритет shortHook над длинной аннотацией + хвост на оставшееся место", () => {
    const result = buildDescriptionSnippet({
      title: "Морфий",
      author: "Михаил Булгаков",
      shortHook:
        "Исповедь молодого земского врача, теряющего волю из-за зависимости.",
      description:
        "Длинное издательское описание, которое не должно вытеснить краткий хук.",
      hasReadingGuide: true,
      hasSimilarBooks: true,
    });
    expect(result.length).toBeLessThanOrEqual(160);
    expect(result).toBe(
      "Морфий — Михаил Булгаков: Исповедь молодого земского врача, теряющего волю из-за зависимости. Гид по чтению и похожие книги.",
    );
  });

  it("длинное описание обрезает по границе слова, итог ≤ 160 с многоточием", () => {
    const long = `Роман, ставший символом века джаза. ${"Далее длинный текст сюжета. ".repeat(10)}конец`;
    const result = buildDescriptionSnippet({
      title: "Гэтсби",
      author: null,
      description: long,
    });
    expect(result.length).toBeLessThanOrEqual(160);
    expect(result.endsWith("…")).toBe(true);
    expect(result.endsWith("…конец")).toBe(false);
  });

  it("длинный префикс и все маркеры не вытесняют описание книги", () => {
    const result = buildDescriptionSnippet({
      title: "Баллада о падающих драконах",
      author: "Сара А. Паркер",
      description:
        "Продолжение цикла «Когда родилась луна» о драконах, магии, тайнах и древних клятвах героев.",
      hasReadingGuide: true,
      commentsCount: 4,
      tierListsCount: 2,
      hasSimilarBooks: true,
    });
    expect(result.length).toBeLessThanOrEqual(160);
    expect(result).toContain("Продолжение цикла «Когда родилась луна»");
  });

  it("префикс длиннее лимита — режется префикс, пустого описания нет", () => {
    const result = buildDescriptionSnippet({
      title: "Очень длинное название книги ".repeat(6),
      author: "Автор",
      description: "Короткий синопсис.",
      hasReadingGuide: true,
      tierListsCount: 1,
    });
    expect(result.length).toBeLessThanOrEqual(160);
    expect(result.endsWith("…")).toBe(true);
    expect(result.startsWith("Очень длинное")).toBe(true);
  });

  it("без описания и shortHook — fallback-шаблон с базой и призывом", () => {
    expect(
      buildDescriptionSnippet({
        title: "Дюна",
        author: "Фрэнк Герберт",
        description: null,
      }),
    ).toBe(
      "Дюна — Фрэнк Герберт: Найди книги в тир-листах и подборках BookStrata.",
    );
  });

  it("другие книги автора: бейдж «Продолжение» и процент BookMatch (§7)", () => {
    mockedUseBook.mockReturnValue({
      data: {
        ...bookPageData,
        otherBooksByAuthor: [
          {
            id: 11,
            slug: "poslednij-magnat",
            title: "Последний магнат",
            author: "Ф. Скотт Фицджеральд",
            coverImageUrl: "/m.jpg",
            genre: "Классика",
            tags: [],
            rating: null,
            publishedYear: 1941,
            matchScore: 84,
            shelfStatus: "want_to_read",
            isSeriesContinuation: true,
          },
          {
            id: 12,
            slug: "noch-nezhna",
            title: "Ночь нежна",
            author: "Ф. Скотт Фицджеральд",
            coverImageUrl: "/n.jpg",
            genre: "Классика",
            tags: [],
            rating: null,
            publishedYear: 1934,
            matchScore: null,
            shelfStatus: null,
            isSeriesContinuation: false,
          },
        ],
        otherBooksByAuthorTotal: 2,
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    renderPage();

    expect(
      screen.getByRole("heading", { name: "Другие книги автора" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Продолжение")).toBeInTheDocument();
    expect(screen.getByText("84%")).toBeInTheDocument();
    // Ссылка «Все книги автора» не нужна: показаны все книги
    expect(
      screen.queryByRole("link", { name: /Все книги автора/i }),
    ).toBeNull();
  });

  it("другие книги автора: при переполнении появляется «Все книги автора →» (§7)", () => {
    mockedUseBook.mockReturnValue({
      data: {
        ...bookPageData,
        otherBooksByAuthor: [
          {
            id: 11,
            slug: "poslednij-magnat",
            title: "Последний магнат",
            author: "Ф. Скотт Фицджеральд",
            coverImageUrl: "/m.jpg",
            genre: "Классика",
            tags: [],
            rating: null,
            publishedYear: 1941,
            shelfStatus: null,
            isSeriesContinuation: false,
          },
        ],
        otherBooksByAuthorTotal: 6,
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    renderPage();

    const link = screen.getByRole("link", { name: /Все книги автора/i });
    expect(link).toHaveAttribute("href", "/authors/f-skott-fitsdzherald");
  });

  it("похожие книги: четыре карточки, «Показать ещё 4 книги» и общие теги (§8)", () => {
    mockedUseBook.mockReturnValue({
      data: {
        ...bookPageData,
        similarBooks: [
          {
            id: 1,
            slug: "similar-1",
            title: "Похожая 1",
            author: "Другой автор",
            coverImageUrl: "/s1.jpg",
            genre: "Классика",
            tags: ["роман"],
            rating: null,
            publishedYear: 1930 + 1,
            matchScore: null,
            commonTags: ["роман"],
          },
          {
            id: 2,
            slug: "similar-2",
            title: "Похожая 2",
            author: "Другой автор",
            coverImageUrl: "/s2.jpg",
            genre: "Классика",
            tags: ["роман"],
            rating: null,
            publishedYear: 1930 + 2,
            matchScore: null,
            commonTags: ["роман"],
          },
          {
            id: 3,
            slug: "similar-3",
            title: "Похожая 3",
            author: "Другой автор",
            coverImageUrl: "/s3.jpg",
            genre: "Классика",
            tags: ["роман"],
            rating: null,
            publishedYear: 1930 + 3,
            matchScore: null,
            commonTags: ["роман"],
          },
          {
            id: 4,
            slug: "similar-4",
            title: "Похожая 4",
            author: "Другой автор",
            coverImageUrl: "/s4.jpg",
            genre: "Классика",
            tags: ["роман"],
            rating: null,
            publishedYear: 1930 + 4,
            matchScore: null,
            commonTags: ["роман"],
          },
          {
            id: 5,
            slug: "similar-5",
            title: "Похожая 5",
            author: "Другой автор",
            coverImageUrl: "/s5.jpg",
            genre: "Классика",
            tags: ["роман"],
            rating: null,
            publishedYear: 1930 + 5,
            matchScore: null,
            commonTags: ["роман"],
          },
          {
            id: 6,
            slug: "similar-6",
            title: "Похожая 6",
            author: "Другой автор",
            coverImageUrl: "/s6.jpg",
            genre: "Классика",
            tags: ["роман"],
            rating: null,
            publishedYear: 1930 + 6,
            matchScore: null,
            commonTags: ["роман"],
          },
        ],
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    renderPage();

    const similarLinks = () =>
      screen
        .getAllByRole("link")
        .filter((link) => link.getAttribute("href")?.startsWith("/books/similar-"));

    expect(similarLinks()).toHaveLength(4);
    // Общие теги объясняют подборку и доступны гостю
    expect(screen.getAllByLabelText("Общие теги").length).toBeGreaterThan(0);

    fireEvent.click(
      screen.getByRole("button", { name: /Показать ещё 4 книги/i }),
    );
    expect(similarLinks()).toHaveLength(6);

    fireEvent.click(screen.getByRole("button", { name: /^Свернуть$/i }));
    expect(similarLinks()).toHaveLength(4);
  });

  it("оглавление не ведёт к исчезнувшему разделу похожих (§21)", () => {
    mockedUseBook.mockReturnValue({
      data: {
        ...bookPageData,
        similarBooks: [
          {
            id: 1,
            slug: "similar-1",
            title: "Похожая 1",
            author: "Другой автор",
            coverImageUrl: "/s1.jpg",
            genre: "Классика",
            tags: ["роман"],
            rating: null,
            publishedYear: 1930,
            matchScore: null,
            commonTags: ["роман"],
          },
          {
            id: 2,
            slug: "similar-2",
            title: "Похожая 2",
            author: "Другой автор",
            coverImageUrl: "/s2.jpg",
            genre: "Классика",
            tags: ["роман"],
            rating: null,
            publishedYear: 1931,
            matchScore: null,
            commonTags: ["роман"],
          },
        ],
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    // Обе похожие книги показаны альтернативами BookMatch → раздел исчезает
    setShownAlternatives(["similar-1", "similar-2"]);
    const { unmount } = renderPage();

    expect(document.getElementById("similar")).toBeNull();
    expect(
      document.querySelector('a[href="#similar"]'),
    ).toBeNull();

    unmount();
    setShownAlternatives([]);
    renderPage();

    expect(document.getElementById("similar")).not.toBeNull();
    expect(
      document.querySelector('a[href="#similar"]'),
    ).not.toBeNull();
  });

  it("каждый пункт оглавления ведёт к существующему разделу (§16)", async () => {
    mockedUseBook.mockReturnValue({
      data: {
        ...bookPageData,
        book: {
          ...bookPageData.book,
          readingGuide: {
            short_hook: "Короткая суть романа о мечте",
            target_audience: "Тем, кто любит тихую прозу о несбыточном",
            friction_points: "Медленное начало и много имён",
            reading_pace: "Средний темп",
            difficulty: "Легкое чтение",
            vibe: "Меланхолия",
            key_takeaways: ["Мечта и цена", "Америка двадцатых"],
          },
        },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    renderPage();

    const anchors = screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("href") ?? "")
      .filter((href) => href.startsWith("#"));

    expect(anchors.length).toBeGreaterThan(0);
    for (const href of anchors) {
      expect(
        document.querySelectorAll(href),
        `пункт оглавления ${href} без цели в DOM`,
      ).toHaveLength(1);
    }
  });
});

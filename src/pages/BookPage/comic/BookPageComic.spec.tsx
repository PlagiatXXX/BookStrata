import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { BookPageData } from "@/lib/bookApi";
import type { BookPageViewProps } from "../BookPageTypes";
import { BookPageComic } from "./BookPageComic";
import { setShownAlternatives } from "@/features/book-match/alternativesShown";

vi.mock("@/ui/Header", () => ({ Header: () => null }));
vi.mock("@/ui/Footer", () => ({ Footer: () => <footer>Footer</footer> }));
vi.mock("@/ui/MobileBottomNav", () => ({ MobileBottomNav: () => null }));
const authMock = vi.hoisted(() => ({
  user: null as null | { userId: number; role: string },
  isAuthenticated: false,
}));
const genreMock = vi.hoisted(() => ({ genres: [] as string[] }));
const dnaMock = vi.hoisted(() => ({
  dna: null as null | Record<string, unknown>,
}));
vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: () => ({
    user: authMock.user,
    isAuthenticated: authMock.isAuthenticated,
    isLoading: false,
  }),
}));
vi.mock("@/hooks/useGenrePreferences", () => ({
  useGenrePreferences: () => ({ data: genreMock.genres }),
  useSetGenrePreferences: () => ({ mutate: vi.fn() }),
}));
vi.mock("@/hooks/useMyReadingDna", () => ({
  useMyReadingDna: () => ({ dna: dnaMock.dna, isLoading: false }),
}));
vi.mock("@/hooks/useBookshelf", () => ({
  useBookshelf: vi.fn(() => ({ shelf: {}, toggleStatus: vi.fn() })),
}));
vi.mock("@/hooks/useBookRating", () => ({
  useBookRatings: vi.fn(() => ({ data: null })),
  useMyBookRating: vi.fn(() => ({ data: null })),
  useRateBook: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
}));

const fullData: BookPageData = {
  book: {
    id: 42,
    slug: "ej-dyavolica",
    title: "Эй, дьяволица!",
    author: "Хулия де ла Фуэнте",
    coverImageUrl: "https://example.com/cover.jpg",
    ogImageUrl: null,
    description: "Хадсон вырос в семье охотников на нечисть.",
    genre: "Городское фэнтези",
    tags: ["вампиры", "охотники"],
    status: "published",
    rating: 7.4,
    likesCount: 15,
    publishedYear: 2025,
    pageCount: 384,
    ageRating: "18+",
    isbn: null,
    seriesOrder: 1,
    contextChain: [
      {
        icon: "format_quote",
        title: "Цитата",
        text: "Тьма боится тех, кто смеётся первым.",
      },
      {
        icon: "history_edu",
        title: "Контекст",
        text: "Роман стал хитом испанского BookTok.",
        sources: [{ title: "История романа", url: "https://example.com/history" }],
      },
      {
        icon: "menu_book",
        title: "Продолжение",
        text: "Вторая книга цикла вышла через год.",
      },
    ],
    readingGuide: {
      short_hook: "Охотник влюбляется в цель.",
      target_audience:
        "Любителям городского фэнтези и тропа от врагов к возлюбленным.",
      friction_points: "Тем, кто ждёт мрачный хоррор без романтики.",
      reading_pace: "Быстрый",
      difficulty: "Легко",
      vibe: "Мистика, дерзость",
      key_takeaways: ["Долг против чувств", "Граница между врагом и союзником"],
    },
    readingProfile: {
      storyFocus: 60,
      emotionalWeight: 70,
      pace: 80,
      darkness: 65,
      scope: 55,
      complexity: 40,
      confidence: {
        storyFocus: 0.8,
        emotionalWeight: 0.8,
        pace: 0.8,
        darkness: 0.8,
        scope: 0.8,
        complexity: 0.8,
      },
      source: "ai",
    },
    bookInsights: {
      terms: [
        {
          term: "Анхол",
          definition: "Магический договор.",
          context: "Встречается в первой главе.",
        },
      ],
      frameworks: [
        {
          name: "Модель охоты",
          essence: "Цикл преследования.",
          steps: ["Найти след", "Сделать выбор"],
          useCase: "Разбор сюжета",
        },
      ],
      practices: [
        {
          title: "Дневник читателя",
          duration: "10 минут",
          steps: ["Записать эмоции"],
          effect: "Глубокое погружение",
        },
      ],
      evidence: {
        strength: "средняя",
        summary: "Опора на фольклор.",
        supports: ["Фольклорные мотивы"],
        limitations: ["Мало исторических деталей"],
        critique: ["Романтизация охоты"],
        sources: [{ title: "Источник", url: "https://example.com/source" }],
        checkedAt: "2026-01-01",
      },
      questions: [
        "Кто здесь настоящий монстр?",
        "Чем оправдана месть?",
        "Что сильнее долга?",
      ],
    },
  },
  author: { id: 1, name: "Хулия де ла Фуэнте", slug: "huliya-de-la-fuente" },
  series: { id: 10, name: "Oye, diabla", slug: "oye-diabla" },
  tierLists: [
    {
      id: "tl-1",
      slug: "top-2025",
      title: "Тир-лист 2025",
      isPublic: true,
      authorUsername: "reader1",
      likesCount: 0,
      booksCount: 0,
      bookTier: null,
    },
  ],
  collections: [
    {
      id: 1,
      slug: "urban-fantasy",
      title: "Городское фэнтези",
      type: "collection",
      coverImageUrl: "",
      booksCount: 1,
    },
  ],
  celebrities: [{ id: 1, slug: "celeb-1", name: "Известный читатель", photoUrl: "", category: "writer" }],
  similarBooks: [
    {
      id: 99,
      slug: "similar-book",
      title: "Похожая книга",
      author: "Автор 2",
      coverImageUrl: "",
      genre: "Фэнтези",
      tags: [],
      rating: 8.1,
      publishedYear: 2024,
    },
  ],
  otherBooksByAuthor: [],
  comments: { items: [], total: 0 },
  userLike: false,
  characters: [
    {
      id: 1,
      characterId: 101,
      slug: "hudson",
      name: "Хадсон",
      aliases: ["Hudson"],
      universeSlug: null,
      role: "protagonist",
      summary: "Потомственный охотник на монстров.",
      traits: ["Дерзкий", "Импульсивный"],
      relations: [
        { targetCharacterId: 102, targetName: "Прокурорша", label: "Цель" },
      ],
      otherBooks: [],
    },
    {
      id: 2,
      characterId: 102,
      slug: "prokurorsha",
      name: "Прокурорша",
      aliases: ["Дьяволица"],
      universeSlug: null,
      role: "antagonist",
      summary: "Загадочный прокурор города.",
      traits: ["Сильная"],
      relations: [],
      otherBooks: [],
    },
  ],
};

function makeProps(
  overrides: Partial<BookPageViewProps> = {},
): BookPageViewProps {
  return {
    slug: "ej-dyavolica",
    canonicalSlug: "ej-dyavolica",
    data: fullData,
    breadcrumbs: [
      { name: "Главная", url: "/" },
      { name: "Рейтинги", url: "/rankings" },
      { name: "Эй, дьяволица!", url: "/books/ej-dyavolica" },
    ],
    genreHref: "/topics/fantasy",
    isAuthenticated: false,
    onBack: vi.fn(),
    shelfBookId: "42",
    shelfBookData: { title: "Эй, дьяволица!" },
    onShelfStatusChange: vi.fn(),
    onOpenTierListDropdown: vi.fn(),
    tierDropdownOpen: false,
    dropdownRef: { current: null },
    myTierListMemberships: [],
    onAddToTierList: vi.fn(),
    onOpenTierList: vi.fn(),
    showCreateForm: false,
    setShowCreateForm: vi.fn(),
    newListTitle: "",
    setNewListTitle: vi.fn(),
    creatingList: false,
    createListError: null,
    setCreateListError: vi.fn(),
    onCreateAndAdd: vi.fn(async () => {}),
    ...overrides,
  };
}

function renderComic(props: BookPageViewProps) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <BookPageComic {...props} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("BookPageComic (Вариант B)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.user = null;
    authMock.isAuthenticated = false;
    genreMock.genres = [];
    dnaMock.dna = null;
  });

  it('показывает оригинал и пометку для рабочего перевода в комиксной теме', () => {
    const props = makeProps();
    const editorialInfo = { unofficialTitle: true, originalTitle: 'Insatiable', alternateTitles: ['Ненасытная'], authorNames: ['Псевдоним', 'Соавтор'], edition: { year: 2024 } };
    renderComic({ ...props, data: { ...props.data, book: { ...props.data.book, editorialInfo, authorLinks: [{ position: 0, slug: 'alias' }] } } });
    expect(screen.getByText('Insatiable')).toBeVisible();
    expect(screen.getByText(/неофициальное название/i)).toBeVisible();
    expect(screen.getByText(/Другие названия: Ненасытная/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Псевдоним' })).toHaveAttribute('href', '/authors/alias');
    expect(screen.getByText('Соавтор').closest('a')).toBeNull();
  });

  it.each([
    [2015, 'Издательство: АСТ, 2022'],
    [2022, 'Издательство: АСТ'],
  ] as const)('показывает издание АСТ 2022 года без повтора года с обложки (%i)', (publishedYear, publisher) => {
    const props = makeProps();
    const editorialInfo = { edition: { publisher: 'АСТ', year: 2022 } };
    const book = { ...props.data.book, publishedYear, editorialInfo };
    renderComic({ ...props, data: { ...props.data, book } });
    expect(screen.getByText(String(publishedYear))).toBeVisible();
    expect(screen.getByText(publisher)).toBeInTheDocument();
    expect(screen.queryByText(/Год издания:/)).not.toBeInTheDocument();
  });

  it("рендерит смысловые блоки книги (bookInsights) как в варианте A", () => {
    renderComic(makeProps());

    expect(
      screen.getByRole("heading", { name: "Глоссарий книги" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Анхол")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Модели и схемы" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Модель охоты")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Практикум" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Дневник читателя")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Насколько это доказательно" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Опора на фольклор.")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Вопросы для размышления" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Кто здесь настоящий монстр?")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Источник" })).toHaveAttribute(
      "href",
      "https://example.com/source",
    );
  });

  it("копирует вопрос из смысловых блоков", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    renderComic(makeProps());

    await userEvent.click(
      screen.getByRole("button", {
        name: /Скопировать вопрос 1: Кто здесь настоящий монстр/i,
      }),
    );

    expect(writeText).toHaveBeenCalledWith("Кто здесь настоящий монстр?");
    expect(await screen.findByText("Скопировано")).toBeInTheDocument();
  });

  it("не рендерит секцию смысловых блоков при пустом bookInsights", () => {
    const data: BookPageData = {
      ...fullData,
      book: { ...fullData.book, bookInsights: {} },
    };
    renderComic(makeProps({ data }));

    expect(
      screen.queryByRole("heading", { name: "Глоссарий книги" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Вопросы для размышления" }),
    ).not.toBeInTheDocument();
  });

  it("показывает подсказку под CTA и кнопку «Читать полностью» даже для короткого описания", () => {
    renderComic(makeProps());

    expect(
      screen.getByText(
        "Сохраняйте книги и создавайте тир-листы из прочитанных",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Читать полностью" }),
    ).toBeInTheDocument();
  });

  it("не больше пяти тегов и подсказка о пользе гида (§2)", () => {
    const data = {
      ...fullData,
      book: {
        ...fullData.book,
        tags: ["вампиры", "охотники", "магия", "детектив", "романтика", "шестой"],
      },
    };
    renderComic(makeProps({ data }));

    expect(screen.getByText("#вампиры")).toBeInTheDocument();
    expect(screen.getByText(/#романтика/)).toBeInTheDocument();
    expect(screen.queryByText(/#шестой/)).not.toBeInTheDocument();

    expect(
      screen.getByText(/Полного текста и файла для скачивания здесь нет/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("в Book Match показывает мои жанры и сигналы ДНК как в варианте A", () => {
    authMock.user = { userId: 1, role: "user" };
    authMock.isAuthenticated = true;
    genreMock.genres = ["fantasy"];
    dnaMock.dna = {
      archetypeName: "Архивариус Бездны",
      axes: {
        storyFocus: 60,
        emotionalWeight: 70,
        pace: 80,
        darkness: 65,
        scope: 55,
        complexity: 40,
      },
      favoriteBooks: [],
      kryptoniteBook: null,
      favoriteAuthors: ["Хулия де ла Фуэнте"],
      dislikedGenres: [],
    };
    renderComic(makeProps());

    expect(screen.getByText("Мои жанры")).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: /Учитывать мои жанры/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Любимый автор из твоего билета/),
    ).toBeInTheDocument();
  });

  it("рендерит полную книгу в стиле Pulp-Comic без аффилиат-ссылок", async () => {
    const onShelfStatusChange = vi.fn();
    const { container } = renderComic(makeProps({ onShelfStatusChange }));

    expect(
      container.querySelector(".book-page-comic[data-book-variant='B']"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Эй, дьяволица!" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "За страницами книги" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Тьма боится тех, кто смеётся первым/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Стоит ли читать?" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Ключевые акценты")).toBeInTheDocument();
    expect(screen.getByText("✓ Зайдёт, если…")).toBeInTheDocument();
    expect(screen.getByText("✗ Пропусти, если…")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Ключевые герои" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Хадсон" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Прокурорша" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Похожая книга" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Тир-лист 2025")).toBeInTheDocument();

    // Темп и Сложность не дублируются в Hero (остаются только в «Гиде по чтению»)
    expect(screen.getAllByText("Быстрый")).toHaveLength(1);
    expect(screen.getAllByText("Лёгкая")).toHaveLength(1);

    // Аффилиатов нет
    expect(screen.queryByText("Где читать")).not.toBeInTheDocument();
    expect(screen.queryByText("Читай-город")).not.toBeInTheDocument();

    // Основная часть разделённой кнопки «+ Хочу прочитать» работает
    await userEvent.click(
      screen.getByRole("button", { name: /хочу прочитать/i }),
    );
    expect(onShelfStatusChange).toHaveBeenCalledWith("want_to_read");

    // Ссылка на цикл ведёт на чистый канонический URL без ?from=
    expect(screen.getByRole("link", { name: "Oye, diabla" })).toHaveAttribute(
      "href",
      "/series/oye-diabla",
    );
  });

  it("разделённая кнопка полки добавляет книгу в «Хочу прочитать»", async () => {
    const onShelfStatusChange = vi.fn();
    renderComic(makeProps({ onShelfStatusChange }));

    await userEvent.click(
      screen.getByRole("button", { name: /хочу прочитать/i }),
    );

    expect(onShelfStatusChange).toHaveBeenCalledWith("want_to_read");
  });

  it("стрелка полки открывает меню из трёх статусов и «Убрать с полки»", async () => {
    renderComic(makeProps());

    await userEvent.click(
      screen.getByRole("button", { name: "Статус на полке" }),
    );

    const items = screen.getAllByRole("menuitemradio");
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      "Хочу прочитать",
      "Читаю",
      "Прочёл",
    ]);
    expect(screen.queryByRole("menuitemradio", { name: /анхол/i })).toBeNull();
  });

  it("порядок секций: гид → совместимость → контекст (§5)", () => {
    renderComic(makeProps());

    const guide = screen.getByRole("heading", {
      name: "Стоит ли читать?",
    });
    const match = screen.getByRole("region", {
      name: "BookMatch — подойдёт ли вам эта книга",
    });
    const context = screen.getByRole("heading", {
      name: "За страницами книги",
    });

    const following = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

    expect(following(guide, match)).toBe(true);
    expect(following(match, context)).toBe(true);
  });

  it("показывает пункты гида без склеенного текста, даже когда старые поля пусты", () => {
    const readingGuide = {
      ...fullData.book.readingGuide!, target_audience: "", friction_points: "",
      likes: [
        { preference: "Любите мистику", reason: "На герое лежит заклятие." },
        { preference: "Любите фольклор", reason: "В основе сюжета народные сказки." },
      ],
      friction: [
        { preference: "Ждёте детектив", reason: "Интрига раскрыта в прологе." },
        { preference: "Не любите серии", reason: "История продолжится во второй книге." },
      ],
    };
    renderComic(makeProps({ data: { ...fullData, book: { ...fullData.book, readingGuide } } }));
    for (const points of [readingGuide.likes, readingGuide.friction]) {
      const list = screen.getByText(points[0].preference).closest("ul")!;
      const items = within(list).getAllByRole("listitem");
      expect(items).toHaveLength(2);
      points.forEach(({ preference, reason }, index) => {
        expect(items[index]).toHaveTextContent(preference);
        expect(items[index]).toHaveTextContent(reason);
      });
    }
  });

  it("показывает «Как читать» и скрывает панель темпа при пустых шкалах", () => {
    const readingGuide = {
      ...fullData.book.readingGuide!, howToRead: "Следите за рассказчиком.", before: ["Сначала прочитайте первую книгу"],
      reading_pace: "", difficulty: "", vibe: "",
    };
    renderComic(makeProps({ data: { ...fullData, book: { ...fullData.book, readingGuide } } }));
    expect(screen.getByText("Как читать")).toBeVisible();
    expect(screen.getByText("Следите за рассказчиком.")).toBeVisible();
    expect(screen.queryByText("Темп и сложность")).toBeNull();
    expect(screen.queryByText("Вайб")).toBeNull();
    expect(screen.getByText(readingGuide.short_hook)).toBeVisible();
  });

  it("не выводит ноль вместо пустых советов по чтению", () => {
    const readingGuide = { ...fullData.book.readingGuide!, howToRead: null, before: [] };
    renderComic(makeProps({ data: { ...fullData, book: { ...fullData.book, readingGuide } } }));
    const guide = within(screen.getByRole("region", { name: "Стоит ли читать?" }));
    expect(guide.queryByText("Как читать")).toBeNull();
    expect(guide.queryByText("0")).toBeNull();
  });

  it("не выдаёт список советов из старой публикации за ключевые акценты", () => {
    const readingGuide = { ...fullData.book.readingGuide!, howToRead: null,
      before: ["Начните с первой части."], key_takeaways: ["Начните с первой части."] };
    renderComic(makeProps({ data: { ...fullData, book: { ...fullData.book, readingGuide } } }));
    expect(screen.queryByText("Ключевые акценты")).toBeNull();
    expect(screen.getAllByText("Начните с первой части.")).toHaveLength(1);
  });

  it("в «За страницами книги» позволяет поделиться фактом и посмотреть источник", async () => {
    renderComic(makeProps());
    const facts = within(screen.getByRole("region", { name: "За страницами книги" }));
    expect(facts.getByRole("button", { name: /Поделиться фактом/ })).toBeVisible();
    await userEvent.click(facts.getByRole("button", { name: "Источник" }));
    expect(screen.getByRole("link", { name: /История романа/ })).toHaveAttribute("href", "https://example.com/history");
  });

  it("блок «Книга» в hero, остальные — в рубрике, цитата под рубрикой", () => {
    renderComic(makeProps());

    // Блок «Книга» поднимается в hero с любой позиции, с ссылкой на остальные
    expect(screen.getByText("Факт о книге")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Ещё 1 факт о книге/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("Продолжение")).toBeInTheDocument();

    const section = screen.getByRole("region", { name: "За страницами книги" });
    expect(
      within(section).getByRole("heading", { name: "Контекст" }),
    ).toBeInTheDocument();
    expect(within(section).queryByText("Продолжение")).toBeNull();

    // Цитата — отдельный блок, внизу рубрики её нет
    expect(screen.getByText(/Тьма боится тех, кто смеётся первым/)).toBeInTheDocument();
  });

  it("оглавление: пункты в порядке §1, «Где читать» — под ним в липкой колонке", () => {
    renderComic(
      makeProps({
        // «Где читать» без аффилиатов показывает честную заглушку
      }),
    );

    const nav = screen.getByRole("navigation", {
      name: "Содержание страницы книги",
    });
    const labels = within(nav)
      .getAllByRole("link")
      .map((link) => link.querySelector("span")?.textContent?.trim());
    expect(labels).toEqual([
      "Стоит ли читать?",
      "Подойдёт ли вам книга",
      "За страницами книги",
      "Глоссарий книги",
      "Модели и схемы",
      "Практикум",
      "Насколько это доказательно",
      "Вопросы для размышления",
      "Ключевые герои",
      "Отзывы и обсуждение",
      "Похожие книги",
      "Встречается в тир-листах",
      "В подборках",
    ]);

    const where = within(nav.closest("aside")!).getByText(/Где читать/);
    expect(
      nav.compareDocumentPosition(where) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("мобильная панель оглавления открывается кнопкой «Содержание»", async () => {
    renderComic(makeProps());

    await userEvent.click(
      screen.getByRole("button", { name: /содержание/i }),
    );
    expect(
      screen.getByRole("dialog", { name: "Содержание страницы книги" }),
    ).toBeInTheDocument();
  });

  it("объём книги показан в тикере рядом с жанром", () => {
    renderComic(makeProps());

    expect(screen.getByText("Объём")).toBeInTheDocument();
    expect(screen.getByText(/384\s*страницы/)).toBeInTheDocument();
  });

  it("«В тир-листах: N» и ряд книги в меню тир-листов", async () => {
    renderComic(
      makeProps({
        tierDropdownOpen: true,
        myTierListMemberships: [
          {
            tierListId: "tl-1",
            title: "Топ-100 классики",
            slug: "top-100",
            isPublic: true,
            isInList: true,
            tierId: 3,
            tierTitle: "S",
            tierColor: "#ff0000",
          },
          {
            tierListId: "tl-2",
            title: "Фэнтези 2026",
            slug: null,
            isPublic: false,
            isInList: false,
            tierId: null,
            tierTitle: null,
            tierColor: null,
          },
        ],
      }),
    );

    expect(
      screen.getByRole("button", { name: /в тир-листах: 1/i }),
    ).toBeInTheDocument();

    const listItem = screen
      .getByText("Топ-100 классики")
      .closest("button")!;
    expect(listItem.textContent).toContain("Ряд: S");
    expect(screen.getByText("Фэнтези 2026")).toBeInTheDocument();
  });

  it("корректно рендерит книгу с пустыми опциональными полями (без гида, героев, цикла)", () => {
    const minimalData: BookPageData = {
      ...fullData,
      book: {
        ...fullData.book,
        readingGuide: null,
        readingProfile: null,
        ageRating: null,
        publishedYear: null,
        seriesOrder: null,
        tags: [],
      },
      series: null,
      characters: [],
      similarBooks: [],
      otherBooksByAuthor: [],
      tierLists: [],
      collections: [],
      celebrities: [],
      comments: { items: [], total: 0 },
    };

    renderComic(makeProps({ data: minimalData }));

    expect(
      screen.getByRole("heading", { level: 1, name: "Эй, дьяволица!" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Стоит ли читать?" }),
    ).not.toBeInTheDocument();
    // В оглавлении пункта тоже нет — раздел не отрендерится
    expect(
      screen.queryByRole("link", { name: /Стоит ли читать/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Ключевые герои" }),
    ).not.toBeInTheDocument();
    // Подсказки для старта обсуждения при 0 комментариев
    expect(screen.getByText("идея для старта")).toBeInTheDocument();
  });

  it("другие книги автора: бейджи и ссылка на библиографию (§7, вариант B)", () => {
    const data = {
      ...fullData,
      otherBooksByAuthor: [
        {
          id: 11,
          slug: "novaya-chast",
          title: "Новая часть",
          author: "Автор",
          coverImageUrl: "",
          genre: "Фэнтези",
          tags: [],
          rating: null,
          publishedYear: 2025,
          matchScore: 77,
          shelfStatus: "want_to_read" as const,
          isSeriesContinuation: true,
        },
      ],
      otherBooksByAuthorTotal: 5,
    };
    renderComic(makeProps({ data }));

    // Бейдж — именно span, а не заголовок соседней карточки прототипа
    const badge = screen
      .getAllByText("Продолжение")
      .find((node) => node.tagName.toLowerCase() === "span");
    expect(badge).toBeDefined();
    expect(screen.getByText("77%")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /Все книги автора/i });
    expect(link.getAttribute("href")).toBe(
      `/authors/${fullData.author?.slug ?? ""}`,
    );
  });

  it("оглавление и раздел похожих используют одно состояние (§21, вариант B)", () => {
    const data = {
      ...fullData,
      similarBooks: [
        {
          id: 1,
          slug: "similar-1",
          title: "Похожая 1",
          author: "Автор 3",
          coverImageUrl: "",
          genre: "Фэнтези",
          tags: ["магия"],
          rating: null,
          publishedYear: 2020,
          commonTags: ["магия"],
        },
      ],
    };

    setShownAlternatives(["similar-1"]);
    const { unmount } = renderComic(makeProps({ data }));

    expect(document.getElementById("similar")).toBeNull();
    expect(document.querySelector('a[href="#similar"]')).toBeNull();

    unmount();
    setShownAlternatives([]);
    renderComic(makeProps({ data }));

    expect(document.getElementById("similar")).not.toBeNull();
    expect(document.querySelector('a[href="#similar"]')).not.toBeNull();
  });

  it("каждый пункт оглавления ведёт к существующему разделу (§16)", () => {
    const { unmount } = renderComic(makeProps());
    expect(
      screen.getAllByRole("link").some((l) => l.getAttribute("href") === "#match"),
    ).toBe(true);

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

    // Тот же инвариант для книги без профиля чтения: пункт про BookMatch скрыт
    unmount();
    renderComic(
      makeProps({
        data: { ...fullData, book: { ...fullData.book, readingProfile: null } },
      }),
    );
    const withoutProfile = screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("href") ?? "")
      .filter((href) => href.startsWith("#"));
    expect(withoutProfile).not.toContain("#match");
    for (const href of withoutProfile) {
      expect(document.querySelectorAll(href)).toHaveLength(1);
    }
  });
});

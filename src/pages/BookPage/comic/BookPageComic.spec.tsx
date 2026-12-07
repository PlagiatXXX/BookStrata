import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { BookPageData } from "@/lib/bookApi";
import type { BookPageViewProps } from "../BookPageTypes";
import { BookPageComic } from "./BookPageComic";

vi.mock("@/ui/Header", () => ({ Header: () => null }));
vi.mock("@/ui/Footer", () => ({ Footer: () => <footer>Footer</footer> }));
vi.mock("@/ui/MobileBottomNav", () => ({ MobileBottomNav: () => null }));
vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: vi.fn(() => ({ user: null, isLoading: false })),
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
      { icon: "format_quote", title: "Цитата", text: "Тьма боится тех, кто смеётся первым." },
      { icon: "history_edu", title: "Контекст", text: "Роман стал хитом испанского BookTok." },
    ],
    readingGuide: {
      short_hook: "Охотник влюбляется в цель.",
      target_audience: "Любителям городского фэнтези и тропа от врагов к возлюбленным.",
      friction_points: "Тем, кто ждёт мрачный хоррор без романтики.",
      reading_pace: "Быстрый",
      difficulty: "Легко",
      vibe: "Мистика, дерзость",
      key_takeaways: ["Долг против чувств", "Граница между врагом и союзником"],
    },
    readingProfile: null,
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
    },
  ],
  collections: [{ id: 1, slug: "urban-fantasy", title: "Городское фэнтези", type: "collection" }],
  celebrities: [{ id: 1, slug: "celeb-1", name: "Известный читатель" }],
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
      relations: [{ targetCharacterId: 102, targetName: "Прокурорша", label: "Цель" }],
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

function makeProps(overrides: Partial<BookPageViewProps> = {}): BookPageViewProps {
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
    myTierLists: [],
    myTierListsLoading: false,
    onAddToTierList: vi.fn(),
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
  });

  it("рендерит полную книгу в стиле Pulp-Comic без аффилиат-ссылок", async () => {
    const onShelfStatusChange = vi.fn();
    const { container } = renderComic(makeProps({ onShelfStatusChange }));

    expect(container.querySelector(".book-page-comic[data-book-variant='B']")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Эй, дьяволица!" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Погружение в контекст" })).toBeInTheDocument();
    expect(screen.getByText(/Тьма боится тех, кто смеётся первым/)).toBeInTheDocument();
    expect(screen.getByText("Гид по чтению")).toBeInTheDocument();
    expect(screen.getByText("Ключевые акценты")).toBeInTheDocument();
    expect(screen.getByText("✓ Зайдёт, если…")).toBeInTheDocument();
    expect(screen.getByText("✗ Пропусти, если…")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Ключевые герои" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Хадсон" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Прокурорша" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Похожая книга" })).toBeInTheDocument();
    expect(screen.getByText("Тир-лист 2025")).toBeInTheDocument();

    // Темп и Сложность не дублируются в Hero (остаются только в «Гиде по чтению»)
    expect(screen.getAllByText("Быстрый")).toHaveLength(1);
    expect(screen.getAllByText("Лёгкая")).toHaveLength(1);

    // Аффилиатов нет
    expect(screen.queryByText("Где читать")).not.toBeInTheDocument();
    expect(screen.queryByText("Читай-город")).not.toBeInTheDocument();

    // Кнопка «Хочу прочитать» работает
    await userEvent.click(screen.getByRole("button", { name: /на полку/i }));
    expect(onShelfStatusChange).toHaveBeenCalledWith("want_to_read");

    // Ссылка на цикл ведёт на чистый канонический URL без ?from=
    expect(screen.getByRole("link", { name: "Oye, diabla" })).toHaveAttribute(
      "href",
      "/series/oye-diabla",
    );
  });

  it("единая кнопка добавляет книгу на полку со страницы книги", async () => {
    const onShelfStatusChange = vi.fn();
    renderComic(makeProps({ onShelfStatusChange }));

    await userEvent.click(screen.getByRole("button", { name: /на полку/i }));

    expect(onShelfStatusChange).toHaveBeenCalledWith("want_to_read");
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

    expect(screen.getByRole("heading", { level: 1, name: "Эй, дьяволица!" })).toBeInTheDocument();
    expect(screen.queryByText("Гид по чтению")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Ключевые герои" })).not.toBeInTheDocument();
    // Подсказки для старта обсуждения при 0 комментариев
    expect(screen.getByText("идея для старта")).toBeInTheDocument();
  });
});

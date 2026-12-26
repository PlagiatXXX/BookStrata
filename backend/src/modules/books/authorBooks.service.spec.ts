import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    book: { findMany: vi.fn() },
    bookStatus: { findMany: vi.fn() },
    bookRating: { findMany: vi.fn() },
  },
}));

vi.mock("../../lib/prisma.js", () => ({ prisma: mockPrisma }));

vi.mock("./readingMatch.service.js", () => ({
  matchScore: vi.fn(),
}));

vi.mock("./readingProfile.schema.js", () => ({
  validateReadingProfile: (value: unknown) => value,
}));

import { matchScore } from "./readingMatch.service.js";
import { getOtherBooksByAuthor } from "./authorBooks.service.js";

const mockMatchScore = vi.mocked(matchScore);

function row(overrides: Record<string, unknown>) {
  return {
    id: 1,
    slug: "book-1",
    title: "Книга",
    author: "Автор",
    coverImageUrl: null,
    genre: null,
    tags: [],
    rating: null,
    publishedYear: null,
    seriesId: null,
    seriesOrder: null,
    readingProfile: null,
    ...overrides,
  };
}

function options(overrides: Record<string, unknown> = {}) {
  return {
    bookId: 100,
    authorId: 7,
    author: "Автор",
    genre: null as string | null,
    tags: [] as string[],
    seriesId: null as number | null,
    seriesOrder: null as number | null,
    userId: undefined as number | undefined,
    dnaMood: null,
    ...overrides,
  };
}

describe("authorBooks.service (§7)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.book.findMany.mockResolvedValue([]);
    mockPrisma.bookStatus.findMany.mockResolvedValue([]);
    mockPrisma.bookRating.findMany.mockResolvedValue([]);
    mockMatchScore.mockReturnValue(0);
  });

  it("без автора возвращает пустой результат и не ходит в базу", async () => {
    const result = await getOtherBooksByAuthor(
      options({ authorId: null, author: null }),
    );
    expect(result).toEqual({ cards: [], total: 0 });
    expect(mockPrisma.book.findMany).not.toHaveBeenCalled();
  });

  it("исключает дубликаты по названию и автору", async () => {
    mockPrisma.book.findMany.mockResolvedValue([
      row({ id: 1, title: "Дюна", slug: "duna" }),
      row({ id: 2, title: "дюна ", slug: "duna-copy" }),
      row({ id: 3, title: "Мессия Дюны", slug: "messiya" }),
    ]);

    const result = await getOtherBooksByAuthor(options());

    expect(result.total).toBe(2);
    expect(result.cards.map((card) => card.id)).toEqual([1, 3]);
  });

  it("следующую часть цикла ставит первой независимо от полки", async () => {
    mockPrisma.book.findMany.mockResolvedValue([
      row({ id: 1, title: "Часть 1", seriesId: 5, seriesOrder: 1 }),
      row({ id: 2, title: "Часть 2", seriesId: 5, seriesOrder: 2 }),
      row({ id: 3, title: "Часть 3", seriesId: 5, seriesOrder: 3 }),
    ]);
    // Часть 2 уже прочитана, Часть 3 — в «Хочу прочитать», но продолжение второй части первое
    mockPrisma.bookStatus.findMany.mockResolvedValue([
      { bookId: 2, status: "read" },
      { bookId: 3, status: "want_to_read" },
    ]);

    const result = await getOtherBooksByAuthor(
      options({ seriesId: 5, seriesOrder: 1, userId: 42 }),
    );

    expect(result.cards[0].id).toBe(2);
    expect(result.cards[0].isSeriesContinuation).toBe(true);
    expect(result.cards.slice(1).every((card) => !card.isSeriesContinuation)).toBe(
      true,
    );
  });

  it("без цикла заполняет места по приоритету полки", async () => {
    mockPrisma.book.findMany.mockResolvedValue([
      row({ id: 1, title: "Прочитанная" }),
      row({ id: 2, title: "Читаю" }),
      row({ id: 3, title: "Хочу прочитать" }),
      row({ id: 4, title: "Нет на полке" }),
      row({ id: 5, title: "Брошенная" }),
    ]);
    mockPrisma.bookStatus.findMany.mockResolvedValue([
      { bookId: 1, status: "read" },
      { bookId: 2, status: "reading" },
      { bookId: 3, status: "want_to_read" },
      { bookId: 5, status: "anhol" },
    ]);

    const result = await getOtherBooksByAuthor(options({ userId: 42 }));

    // Первая группа: нет в библиотеке и «Хочу прочитать» (равенство решается названием)
    expect(result.cards.slice(0, 2).map((card) => card.id)).toEqual([4, 3]);
    expect(result.cards[2].id).toBe(2);
    // Прочитанные и брошенные — последняя группа, внутри равенство решает название
    expect(result.cards[3]).toMatchObject({ id: 5, shelfStatus: "anhol" });
    expect(result.total).toBe(5);
  });

  it("с ДНК внутри группы выше книга с большей совместимостью", async () => {
    mockPrisma.book.findMany.mockResolvedValue([
      row({ id: 1, title: "Слабая", readingProfile: { storyFocus: 10 } }),
      row({ id: 2, title: "Сильная", readingProfile: { storyFocus: 90 } }),
    ]);
    mockMatchScore.mockImplementation((_mood, profile) =>
      (profile as { storyFocus: number }).storyFocus,
    );

    const result = await getOtherBooksByAuthor(
      options({ dnaMood: { darkness: 50 } }),
    );

    expect(result.cards.map((card) => card.id)).toEqual([2, 1]);
    expect(result.cards[0].matchScore).toBe(90);
  });

  it("без ДНК решает близость по тегам и жанру", async () => {
    mockPrisma.book.findMany.mockResolvedValue([
      row({ id: 1, title: "Далёкая", genre: "Поэзия", tags: ["любовь"] }),
      row({ id: 2, title: "Близкая", genre: "Фантастика", tags: ["космос"] }),
    ]);

    const result = await getOtherBooksByAuthor(
      options({ genre: "Фантастика", tags: ["космос", "будущее"] }),
    );

    expect(result.cards.map((card) => card.id)).toEqual([2, 1]);
    expect(result.cards[0].matchScore).toBeNull();
  });

  it("равенство разрешается рейтингом сообщества, затем числом оценок", async () => {
    mockPrisma.book.findMany.mockResolvedValue([
      row({ id: 1, title: "Альфа" }),
      row({ id: 2, title: "Бета" }),
      row({ id: 3, title: "Гамма" }),
    ]);
    mockPrisma.bookRating.findMany.mockResolvedValue([
      { bookId: 1, ratings: { overall: 7 } },
      { bookId: 2, ratings: { overall: 8 } },
      { bookId: 3, ratings: { overall: 8 } },
      { bookId: 3, ratings: { overall: 8 } },
    ]);

    const result = await getOtherBooksByAuthor(options());

    // Бета и Гамма по 8,0; у Гаммы больше голосов → выше; Альфа ниже по баллу
    expect(result.cards.map((card) => card.id)).toEqual([3, 2, 1]);
  });

  it("отдаёт не больше четырёх карточек, но полное число книг", async () => {
    mockPrisma.book.findMany.mockResolvedValue(
      Array.from({ length: 7 }, (_, index) =>
        row({ id: index + 1, title: `Книга ${index + 1}` }),
      ),
    );

    const result = await getOtherBooksByAuthor(options());

    expect(result.cards).toHaveLength(4);
    expect(result.total).toBe(7);
  });
});

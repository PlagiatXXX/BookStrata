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
import {
  getSimilarBooks,
  setCosine,
  weightedSimilarity,
  SIMILAR_BOOKS_MAX,
  SIMILAR_BOOKS_RESERVE,
} from "./similarBooks.service.js";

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
    readingProfile: null,
    ...overrides,
  };
}

function options(overrides: Record<string, unknown> = {}) {
  return {
    bookId: 100,
    authorId: 7,
    author: "Автор",
    genre: "Фантастика" as string | null,
    tags: ["космос", "будущее"] as string[],
    seriesId: null as number | null,
    userId: undefined as number | undefined,
    dnaMood: null,
    ...overrides,
  };
}

describe("similarBooks.service (§8)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.book.findMany.mockResolvedValue([]);
    mockPrisma.bookStatus.findMany.mockResolvedValue([]);
    mockPrisma.bookRating.findMany.mockResolvedValue([]);
    mockMatchScore.mockReturnValue(50);
  });

  it("setCosine — косинус множеств, null при пустой стороне", () => {
    expect(setCosine(["a", "b"], ["b", "c"])).toBeCloseTo(0.5, 5);
    expect(setCosine(["a"], ["b"])).toBe(0);
    expect(setCosine([], ["b"])).toBeNull();
    expect(setCosine(["a"], [])).toBeNull();
  });

  it("weightedSimilarity перераспределяет вес недоступных критериев", () => {
    // Только один критерий из двух доступен → его вес становится полным
    expect(
      weightedSimilarity([
        { value: 1, weight: 0.4 },
        { value: null, weight: 0.6 },
      ]),
    ).toBe(1);
    // Оба доступны → обычная взвешенная сумма
    expect(
      weightedSimilarity([
        { value: 1, weight: 0.5 },
        { value: 0, weight: 0.5 },
      ]),
    ).toBe(0.5);
    // Ничего не доступно → null (кандидат не участвует)
    expect(weightedSimilarity([{ value: null, weight: 0.5 }])).toBeNull();
  });

  it("скрывает раздел, если у книги нет ни тегов, ни жанра", async () => {
    const result = await getSimilarBooks(options({ tags: [], genre: null }));
    expect(result).toEqual({ cards: [], hidden: true });
    expect(mockPrisma.book.findMany).not.toHaveBeenCalled();
  });

  it("исключает текущую книгу, автора и книги того же цикла", async () => {
    await getSimilarBooks(options({ seriesId: 3, authorId: 7, author: "Автор" }));

    const where = mockPrisma.book.findMany.mock.calls[0][0].where;
    expect(where.id).toEqual({ not: 100 });
    expect(where.NOT).toEqual([
      { authorId: 7 },
      { author: { equals: "Автор", mode: "insensitive" } },
      { seriesId: 3 },
    ]);
    expect(where.OR).toEqual([
      { genre: "Фантастика" },
      { tags: { hasSome: ["космос", "будущее"] } },
    ]);
  });

  it("кандидат без тегов и жанров не участвует в подборке", async () => {
    mockPrisma.book.findMany.mockResolvedValue([
      row({ id: 1, title: "Пустая", tags: [], genre: null }),
      row({ id: 2, title: "С жанром", genre: "Фантастика", tags: [] }),
    ]);

    const result = await getSimilarBooks(options());

    expect(result.cards.map((card) => card.id)).toEqual([2]);
  });

  it("без ДНК считает по тегам и жанру, matchScore не подставляет", async () => {
    mockPrisma.book.findMany.mockResolvedValue([
      row({ id: 1, title: "Далёкая", genre: "Поэзия", tags: ["любовь"] }),
      row({ id: 2, title: "Близкая", genre: "Фантастика", tags: ["космос"] }),
    ]);

    const result = await getSimilarBooks(options());

    expect(result.cards.map((card) => card.id)).toEqual([2, 1]);
    expect(result.cards[0].matchScore).toBeNull();
    expect(result.cards[0].commonTags).toEqual(["космос"]);
  });

  it("с ДНК BookMatch весит 40 % и попадает в карточку", async () => {
    mockPrisma.book.findMany.mockResolvedValue([
      row({ id: 1, title: "По жанру", genre: "Фантастика", tags: [], readingProfile: {} }),
      row({ id: 2, title: "По ДНК", genre: "Поэзия", tags: [], readingProfile: {} }),
    ]);
    // Первый совпадает жанром, второй — BookMatch
    mockMatchScore.mockImplementation((_mood, profile) =>
      (profile as { tag?: string }).tag === "по-днк" ? 0 : 0,
    );
    mockMatchScore.mockReturnValueOnce(0).mockReturnValueOnce(100);

    const result = await getSimilarBooks(
      options({ dnaMood: { darkness: 50 } }),
    );

    expect(result.cards[0]).toMatchObject({ id: 2, matchScore: 100 });
    expect(result.cards[1]).toMatchObject({ id: 1, matchScore: 0 });
  });

  it("непрочитанные идут выше прочитанных при равном сходстве", async () => {
    mockPrisma.book.findMany.mockResolvedValue([
      row({ id: 1, title: "Прочитанная", genre: "Фантастика" }),
      row({ id: 2, title: "Непрочитанная", genre: "Фантастика" }),
    ]);
    mockPrisma.bookStatus.findMany.mockResolvedValue([
      { bookId: 1, status: "read" },
    ]);

    const result = await getSimilarBooks(options({ userId: 42 }));

    expect(result.cards.map((card) => card.id)).toEqual([2, 1]);
    expect(result.cards[0].isRead).toBe(false);
    expect(result.cards[1].isRead).toBe(true);
  });

  it("равенство сходства решают рейтинг сообщества, число оценок и название", async () => {
    mockPrisma.book.findMany.mockResolvedValue([
      row({ id: 1, title: "Альфа", genre: "Фантастика" }),
      row({ id: 2, title: "Бета", genre: "Фантастика" }),
      row({ id: 3, title: "Гамма", genre: "Фантастика" }),
    ]);
    mockPrisma.bookRating.findMany.mockResolvedValue([
      { bookId: 1, ratings: { overall: 6 } },
      { bookId: 2, ratings: { overall: 9 } },
      { bookId: 3, ratings: { overall: 9 } },
      { bookId: 3, ratings: { overall: 9 } },
    ]);

    const result = await getSimilarBooks(options());

    expect(result.cards.map((card) => card.id)).toEqual([3, 2, 1]);
  });

  it("отдаёт 12 карточек и три в резерв под альтернативы BookMatch (№20)", async () => {
    mockPrisma.book.findMany.mockResolvedValue(
      Array.from({ length: 20 }, (_, index) =>
        row({ id: index + 1, title: `Книга ${index + 1}`, genre: "Фантастика" }),
      ),
    );

    const result = await getSimilarBooks(options());

    expect(result.cards).toHaveLength(15);
    expect(SIMILAR_BOOKS_MAX + SIMILAR_BOOKS_RESERVE).toBe(15);
  });

  it("берёт лучшего кандидата, даже если он в базе последний (№22)", async () => {
    // Первые 60 книг совпадают только жанром, 61-я — жанром и всеми тегами
    const rows = Array.from({ length: 60 }, (_, index) =>
      row({ id: index + 1, title: `Слабая ${index + 1}`, genre: "Фантастика", tags: ["другое"] }),
    );
    rows.push(
      row({
        id: 61,
        title: "Сильная",
        genre: "Фантастика",
        tags: ["космос", "будущее"],
      }),
    );
    mockPrisma.book.findMany.mockImplementation(
      async ({ take, cursor }: { take: number; cursor?: { id: number } }) => {
        const start = cursor ? cursor.id : 0;
        return rows.slice(start, start + take);
      },
    );

    const result = await getSimilarBooks(options());

    expect(result.cards[0]).toMatchObject({ id: 61, title: "Сильная" });
  });

  it("setCosine не превышает единицу при повторяющихся тегах (№23)", () => {
    expect(setCosine(["роман", "роман"], ["роман"])).toBe(1);
    expect(setCosine(["роман"], ["роман", "роман"])).toBe(1);
    expect(setCosine(["роман"], ["история"])).toBe(0);
  });

  it("отдаёт до трёх общих тегов, без общих — пустой массив", async () => {
    mockPrisma.book.findMany.mockResolvedValue([
      row({
        id: 1,
        title: "С тегами",
        tags: ["космос", "будущее", "роботы", "лишний"],
      }),
      row({ id: 2, title: "Без общих", tags: ["любовь"] }),
    ]);

    const result = await getSimilarBooks(
      options({ tags: ["космос", "будущее", "роботы", "космогония"] }),
    );

    expect(result.cards[0].commonTags).toEqual(["космос", "будущее", "роботы"]);
    expect(result.cards[1].commonTags).toEqual([]);
  });
});

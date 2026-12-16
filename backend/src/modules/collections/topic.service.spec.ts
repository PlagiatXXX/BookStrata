// Агрегаты хаба жанра: чистые формулы + сборка insights — без БД.
// getTopicData с моком prisma — отдельный блок ниже.
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../lib/prisma.js", () => ({
  prisma: {
    collection: { findMany: vi.fn() },
    collectionBook: { findMany: vi.fn() },
    book: { findMany: vi.fn() },
    bookRating: { findMany: vi.fn() },
    bookStatus: { groupBy: vi.fn() },
  },
}));

import { prisma } from "../../lib/prisma.js";
import {
  computeOverall,
  stddevOf,
  bucketOf,
  readMood,
  buildTopicInsights,
  getTopicData,
  type TopicBook,
} from "./topic.service.js";

describe("computeOverall (та же формула, что на странице книги)", () => {
  it("голоса + редакция → (editorial + Σ) / (n+1), round1", () => {
    expect(computeOverall([10, 8], 8.4)).toBe(8.8);
  });
  it("только голоса → среднее голосов", () => {
    expect(computeOverall([10, 8], null)).toBe(9);
  });
  it("только редакция → редакция", () => {
    expect(computeOverall([], 8.4)).toBe(8.4);
  });
  it("ничего → null (в топ такие книги не попадают)", () => {
    expect(computeOverall([], null)).toBeNull();
  });
});

describe("stddevOf / bucketOf", () => {
  it("stddev: [] и [5] → null, одинаковые → 0, [1,10] → 4.5", () => {
    expect(stddevOf([])).toBeNull();
    expect(stddevOf([5])).toBeNull();
    expect(stddevOf([7, 7, 7])).toBe(0);
    expect(stddevOf([1, 10])).toBe(4.5);
  });

  it("bucketOf: границы 9 / 8.99 / 7 / 5 / 3 / 2.99", () => {
    expect(bucketOf(10)).toBe(0);
    expect(bucketOf(9)).toBe(0);
    expect(bucketOf(8.99)).toBe(1);
    expect(bucketOf(7)).toBe(1);
    expect(bucketOf(6.9)).toBe(2);
    expect(bucketOf(5)).toBe(2);
    expect(bucketOf(3)).toBe(3);
    expect(bucketOf(2.99)).toBe(4);
  });
});

describe("readMood", () => {
  it("читает все шесть осей профиля", () => {
    expect(readMood({
      storyFocus: 20, emotionalWeight: 40, pace: 60,
      darkness: 80, scope: 10, complexity: 30,
    })).toEqual({
      storyFocus: 20, emotionalWeight: 40, pace: 60,
      darkness: 80, scope: 10, complexity: 30,
    });
  });

  it("неполный профиль → null", () => {
    expect(readMood({ darkness: 80, emotionalWeight: 40 })).toBeNull();
  });

  it("строковое значение оси → null", () => {
    expect(readMood({
      storyFocus: "80", emotionalWeight: 40, pace: 60,
      darkness: 80, scope: 10, complexity: 30,
    })).toBeNull();
  });

  it("значения вне 0–100 клампятся", () => {
    expect(readMood({
      storyFocus: 150, emotionalWeight: -5, pace: 60,
      darkness: 80, scope: 10, complexity: 30,
    })).toEqual({
      storyFocus: 100, emotionalWeight: 0, pace: 60,
      darkness: 80, scope: 10, complexity: 30,
    });
  });
});

function makeBook(
  id: number,
  overrides: Partial<TopicBook> & { score?: number } = {},
): TopicBook & { score: number } {
  const { score = 0, ...rest } = overrides;
  return {
    id,
    slug: `book-${id}`,
    title: `Книга ${id}`,
    author: "Автор",
    authorRef: { name: "Автор", slug: "avtor" },
    series: null,
    coverImageUrl: "",
    publishedYear: 2020,
    tags: [],
    editorialRating: null,
    collectionsCount: 1,
    mood: null,
    stats: { votes: 0, overall: null, stddev: null, histogram: [0, 0, 0, 0, 0], readers: 0, shelved: 0, dropped: 0 },
    ...rest,
    score,
  } as TopicBook & { score: number };
}

describe("buildTopicInsights", () => {
  it("выбирает топ, спорную, недооценённую, откладываемую и авторов по правилам контракта", () => {
    const books = [
      makeBook(1, { score: 9.5, stats: { votes: 50, overall: 9.5, stddev: 0.8, histogram: [40, 10, 0, 0, 0], readers: 100, shelved: 200, dropped: 0 } }),
      makeBook(2, { score: 9.0, stats: { votes: 40, overall: 9.0, stddev: 1.0, histogram: [30, 10, 0, 0, 0], readers: 90, shelved: 150, dropped: 1 } }),
      makeBook(3, { score: 8.8, stats: { votes: 30, overall: 8.8, stddev: 0.9, histogram: [20, 10, 0, 0, 0], readers: 80, shelved: 120, dropped: 0 } }),
      // Спорная: много голосов и большой разброс
      makeBook(4, { score: 8.0, stats: { votes: 20, overall: 8.0, stddev: 3.1, histogram: [10, 2, 2, 3, 3], readers: 50, shelved: 90, dropped: 2 } }),
      // Недооценённая: высокий overall, мало полок, не в топ-3 и не спорная
      makeBook(5, { score: 7.5, authorRef: { name: "Другой Автор", slug: "drugoy" }, stats: { votes: 12, overall: 9.1, stddev: 0.7, histogram: [9, 3, 0, 0, 0], readers: 8, shelved: 10, dropped: 0 } }),
      // Чаще откладывают
      makeBook(6, { score: 6.0, authorRef: { name: "Другой Автор", slug: "drugoy" }, stats: { votes: 8, overall: 6.4, stddev: 1.5, histogram: [1, 2, 3, 1, 1], readers: 20, shelved: 60, dropped: 14 } }),
      // Без overall — в топ не попадает, даже с высоким score
      makeBook(7, { score: 99, stats: { votes: 0, overall: null, stddev: null, histogram: [0, 0, 0, 0, 0], readers: 0, shelved: 0, dropped: 0 } }),
    ];

    const insights = buildTopicInsights(books);

    expect(insights.topBookIds).toEqual([1, 2, 3, 4, 5, 6]);
    expect(insights.controversialId).toBe(4);
    expect(insights.underratedId).toBe(5);
    expect(insights.mostDroppedId).toBe(6);
    expect(insights.totalVotes).toBe(160);
    expect(insights.authors).toEqual([
      { name: "Автор", slug: "avtor", booksCount: 5 },
      { name: "Другой Автор", slug: "drugoy", booksCount: 2 },
    ]);
  });

  it("пороги не выполнены → null-ы, authors пустеют при <3 книг", () => {
    const books = [
      makeBook(1, { score: 8, stats: { votes: 2, overall: 8, stddev: 1, histogram: [1, 1, 0, 0, 0], readers: 0, shelved: 5, dropped: 1 } }),
    ];
    const insights = buildTopicInsights(books);
    expect(insights.controversialId).toBeNull();
    expect(insights.mostDroppedId).toBeNull();
    expect(insights.authors).toEqual([{ name: "Автор", slug: "avtor", booksCount: 1 }]);
  });
});

describe("getTopicData (мок prisma)", () => {
  const mocked = {
    collectionFindMany: vi.mocked(prisma.collection.findMany),
    collectionBookFindMany: vi.mocked(prisma.collectionBook.findMany),
    bookFindMany: vi.mocked(prisma.book.findMany),
    ratingFindMany: vi.mocked(prisma.bookRating.findMany),
    statusGroupBy: vi.mocked(prisma.bookStatus.groupBy),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocked.collectionFindMany.mockResolvedValue([{ id: 11 }, { id: 12 }] as never);
    mocked.collectionBookFindMany.mockResolvedValue([
      { bookId: 101 },
      { bookId: 101 },
      { bookId: 102 },
    ] as never);
    mocked.bookFindMany.mockResolvedValue([
      {
        id: 101, slug: "ono", title: "Оно", author: "Кинг",
        coverImageUrl: "https://cdn/ono.webp", publishedYear: 1986, tags: ["ужасы"],
        rating: 8.4, readingProfile: { storyFocus: 30, emotionalWeight: 70, pace: 50, darkness: 90, scope: 60, complexity: 40 },
        authorRel: { name: "Стивен Кинг", slug: "stiven-king" },
        series: null,
      },
      {
        id: 102, slug: "shining", title: "Сияние", author: "Кинг",
        coverImageUrl: "https://cdn/shining.webp", publishedYear: 1977, tags: [],
        rating: null, readingProfile: null,
        authorRel: { name: "Стивен Кинг", slug: "stiven-king" },
        series: { name: "Цикл", slug: "tsikl" },
      },
    ] as never);
    mocked.ratingFindMany.mockResolvedValue([
      { bookId: 101, ratings: { overall: 10 } },
      { bookId: 101, ratings: { overall: 8 } },
      { bookId: 101, ratings: { style: 9 } }, // редакторская категория — не голос
      { bookId: 102, ratings: { overall: 7 } },
    ] as never);
    mocked.statusGroupBy.mockResolvedValue([
      { bookId: 101, status: "read", _count: { _all: 30 } },
      { bookId: 101, status: "anhol", _count: { _all: 4 } },
      { bookId: 102, status: "want_to_read", _count: { _all: 12 } },
    ] as never);
  });

  it("собирает книги: счётчики коллекций, overall по формуле страницы книги, mood, статусы", async () => {
    const result = await getTopicData("horror");

    expect(mocked.bookFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: { in: [101, 102] }, status: "published" }),
      }),
    );
    expect(result.books).toHaveLength(2);

    const ono = result.books.find((b) => b.id === 101)!;
    expect(ono.collectionsCount).toBe(2);
    expect(ono.stats.votes).toBe(2);
    expect(ono.stats.overall).toBe(8.8);
    expect(ono.mood).toEqual({
      storyFocus: 30, emotionalWeight: 70, pace: 50,
      darkness: 90, scope: 60, complexity: 40,
    });
    expect(ono.stats).toMatchObject({ readers: 30, shelved: 34, dropped: 4 });
    expect(ono.authorRef).toEqual({ name: "Стивен Кинг", slug: "stiven-king" });

    const shining = result.books.find((b) => b.id === 102)!;
    expect(shining.collectionsCount).toBe(1);
    expect(shining.stats.overall).toBe(7);
    expect(shining.mood).toBeNull();
    expect(shining.series).toEqual({ name: "Цикл", slug: "tsikl" });

    expect(result.insights.topBookIds[0]).toBe(101);
    expect(result.insights.totalVotes).toBe(3);
    expect(result.insights.mostDroppedId).toBe(101);
  });

  it("жанр без подборок → пустой результат, книгу не запрашиваем", async () => {
    mocked.collectionFindMany.mockResolvedValueOnce([] as never);
    const result = await getTopicData("empty-genre");
    expect(result.books).toEqual([]);
    expect(result.insights.topBookIds).toEqual([]);
    expect(result.insights.totalVotes).toBe(0);
    expect(mocked.bookFindMany).not.toHaveBeenCalled();
  });
});

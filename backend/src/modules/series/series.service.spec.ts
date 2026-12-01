import { describe, it, expect, vi, beforeEach } from "vitest";

const prismaMock = vi.hoisted(() => ({
  series: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  author: {
    findUnique: vi.fn(),
  },
  book: {
    count: vi.fn(),
  },
}));

vi.mock("../../lib/prisma.js", () => ({
  prisma: prismaMock,
}));

import {
  createSeries,
  findOrCreateSeriesByName,
  updateSeries,
  deleteSeries,
  getSeriesBySlug,
  listSeries,
  listPublicSeries,
} from "./series.service.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";

describe("series.service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("createSeries генерирует slug с разрешением коллизии (-2)", async () => {
    prismaMock.author.findUnique.mockResolvedValue({ id: 7 });
    prismaMock.series.findUnique
      .mockResolvedValueOnce({ id: 1 }) // vedmak занят
      .mockResolvedValueOnce(null); // vedmak-2 свободен
    prismaMock.series.create.mockResolvedValue({
      id: 2,
      name: "Ведьмак",
      slug: "vedmak-2",
      authorId: 7,
      author: { id: 7, name: "Анджей Сапковский", slug: "andzhej-sapkovskij" },
      _count: { books: 0 },
    });

    const created = await createSeries({ name: "Ведьмак", authorId: 7 });

    expect(created.slug).toBe("vedmak-2");
    expect(prismaMock.series.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: "Ведьмак",
          slug: "vedmak-2",
          authorId: 7,
        }),
      }),
    );
  });

  it("findOrCreateSeriesByName возвращает существующий цикл (case-insensitive)", async () => {
    const existing = {
      id: 5,
      name: "Дюна",
      slug: "dyuna",
      author: null,
      _count: { books: 3 },
    };
    prismaMock.series.findFirst.mockResolvedValue(existing);

    const res = await findOrCreateSeriesByName("  дюна  ");

    expect(res).toEqual(existing);
    expect(prismaMock.series.create).not.toHaveBeenCalled();
  });

  it("updateSeries обновляет название без изменения slug", async () => {
    prismaMock.series.findUnique.mockResolvedValue({ id: 3 });
    prismaMock.series.update.mockResolvedValue({
      id: 3,
      name: "Хроники Дюны",
      slug: "dyuna",
      author: null,
      _count: { books: 2 },
    });

    await updateSeries(3, { name: "Хроники Дюны" });

    expect(prismaMock.series.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 3 },
        data: { name: "Хроники Дюны" },
      }),
    );
  });

  it("deleteSeries бросает ConflictError (409), если есть привязанные книги", async () => {
    prismaMock.series.findUnique.mockResolvedValue({ id: 10 });
    prismaMock.book.count.mockResolvedValue(2);

    await expect(deleteSeries(10)).rejects.toThrow(ConflictError);
    expect(prismaMock.series.delete).not.toHaveBeenCalled();
  });

  it("deleteSeries бросает NotFoundError (404), если цикл не существует", async () => {
    prismaMock.series.findUnique.mockResolvedValue(null);

    await expect(deleteSeries(999)).rejects.toThrow(NotFoundError);
  });

  it("getSeriesBySlug фильтрует только published каталоговые книги и сортирует nulls last", async () => {
    prismaMock.series.findUnique.mockResolvedValue({
      id: 1,
      name: "Ведьмак",
      slug: "vedmak",
      books: [],
    });

    await getSeriesBySlug("vedmak");

    expect(prismaMock.series.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { slug: "vedmak" },
        include: expect.objectContaining({
          books: expect.objectContaining({
            where: {
              status: "published",
              userId: null,
              mergedIntoId: null,
            },
            orderBy: [
              { seriesOrder: { sort: "asc", nulls: "last" } },
              { publishedYear: { sort: "asc", nulls: "last" } },
              { id: "asc" },
            ],
          }),
        }),
      }),
    );
  });

  it("getSeriesBySlug извлекает summary (analysis -> short_hook -> description), dnaAxes и readingMeta без утечки служебных полей", async () => {
    prismaMock.series.findUnique.mockResolvedValue({
      id: 1,
      name: "Гарри Поттер",
      slug: "garri-potter",
      description: null,
      coverImageUrl: null,
      authorId: 1,
      author: { id: 1, name: "Джоан Роулинг", slug: "dzhoan-rouling" },
      books: [
        {
          id: 10,
          slug: "kniga-1",
          title: "Книга 1",
          author: "Джоан Роулинг",
          coverImageUrl: "/1.webp",
          genre: "Фэнтези",
          rating: 9.5,
          publishedYear: 1997,
          ageRating: "12+",
          seriesOrder: 1,
          seriesRole: "main",
          description: "Длинное описание первой книги.",
          readingProfile: {
            analysis: "Атмосферное начало цикла с детективной интригой и тёплым юмором.",
            knowledgeSource: "world_knowledge",
            storyFocus: 30,
            emotionalWeight: 35,
            pace: 25,
            darkness: 20,
            scope: 45,
            complexity: 25,
            confidence: { storyFocus: 0.9 },
            source: "ai",
          },
          readingGuide: {
            short_hook: "Короткий хук первой книги",
            reading_pace: "Динамичный",
            difficulty: "Легкое чтение",
            vibe: "Волшебство и тайна",
          },
        },
        {
          id: 11,
          slug: "kniga-2",
          title: "Книга 2",
          author: "Джоан Роулинг",
          coverImageUrl: "/2.webp",
          genre: "Фэнтези",
          rating: 9.2,
          publishedYear: 2000,
          ageRating: "12+",
          seriesOrder: 2,
          seriesRole: "main",
          description: "Описание второй книги.",
          readingProfile: null,
          readingGuide: {
            short_hook: "Турнир Трёх Волшебников меняет тон саги.",
            reading_pace: "Динамичный",
          },
        },
        {
          id: 12,
          slug: "kniga-3",
          title: "Книга 3",
          author: "Джоан Роулинг",
          coverImageUrl: "/3.webp",
          genre: "Фэнтези",
          rating: 9.0,
          publishedYear: 2003,
          ageRating: "16+",
          seriesOrder: 3,
          seriesRole: "main",
          description: "  Первое предложение описания третьей книги.   Второе предложение.  ",
          readingProfile: {
            analysis: "Коротко", // короче 20 символов — пропускаем
            storyFocus: 40,
            emotionalWeight: 60,
            pace: 45,
            darkness: 70,
          },
          readingGuide: null,
        },
      ],
    });

    const result = await getSeriesBySlug("garri-potter");

    expect(result?.books[0]).toMatchObject({
      id: 10,
      summary: "Атмосферное начало цикла с детективной интригой и тёплым юмором.",
      summarySource: "dna",
      dnaAxes: {
        storyFocus: 30,
        emotionalWeight: 35,
        pace: 25,
        darkness: 20,
        scope: 45,
        complexity: 25,
      },
      readingMeta: {
        pace: "Динамичный",
        difficulty: "Легкое чтение",
        vibe: "Волшебство и тайна",
      },
    });
    expect((result?.books[0] as Record<string, unknown>).readingProfile).toBeUndefined();
    expect((result?.books[0] as Record<string, unknown>).readingGuide).toBeUndefined();
    expect((result?.books[0] as Record<string, unknown>).description).toBeUndefined();

    expect(result?.books[1]).toMatchObject({
      id: 11,
      summary: "Турнир Трёх Волшебников меняет тон саги.",
      summarySource: "hook",
      dnaAxes: null,
      readingMeta: { pace: "Динамичный" },
    });

    expect(result?.books[2]).toMatchObject({
      id: 12,
      summary: "Первое предложение описания третьей книги. Второе предложение.",
      summarySource: "description",
      dnaAxes: {
        storyFocus: 40,
        emotionalWeight: 60,
        pace: 45,
        darkness: 70,
        scope: 50,
        complexity: 50,
      },
      readingMeta: null,
    });
  });

  it("getSeriesBySlug отклоняет analysis с мета-оговорками о нехватке данных и очищает вводные 'по аннотации'", async () => {
    prismaMock.series.findUnique.mockResolvedValue({
      id: 2,
      name: "Тест",
      slug: "test",
      description: null,
      coverImageUrl: null,
      authorId: null,
      author: null,
      books: [
        {
          id: 20,
          slug: "book-low-conf",
          title: "Малоизвестная книга",
          author: "Автор",
          coverImageUrl: "/20.webp",
          genre: "Фэнтези",
          rating: 8.1,
          publishedYear: 2024,
          ageRating: "16+",
          seriesOrder: 1,
          seriesRole: "main",
          description: "Длинное описание.",
          readingProfile: {
            analysis:
              "По аннотации это сюжетное фэнтези. При этом без полного текста сложно судить о глубине, поэтому оценки этих параметров предварительные.",
            knowledgeSource: "annotation_only",
            storyFocus: 40,
            emotionalWeight: 40,
            pace: 40,
            darkness: 40,
          },
          readingGuide: {
            short_hook: "История о магии и поиске своего пути.",
          },
        },
        {
          id: 21,
          slug: "book-clean-intro",
          title: "Хорошая книга",
          author: "Автор",
          coverImageUrl: "/21.webp",
          genre: "Фэнтези",
          rating: 8.5,
          publishedYear: 2024,
          ageRating: "16+",
          seriesOrder: 2,
          seriesRole: "main",
          description: "Описание.",
          readingProfile: {
            analysis:
              "По аннотации это динамичное романтическое фэнтези. Повествование, судя по аннотации, ориентировано на развитие отношений; по аннотации книга выглядит доступной.",
            knowledgeSource: "annotation_only",
            storyFocus: 35,
            emotionalWeight: 45,
            pace: 30,
            darkness: 40,
          },
          readingGuide: null,
        },
      ],
    });

    const res = await getSeriesBySlug("test");

    expect(res?.books[0]).toMatchObject({
      summary: "История о магии и поиске своего пути.",
      summarySource: "hook",
    });
    expect(res?.books[1]).toMatchObject({
      summary:
        "Это динамичное романтическое фэнтези. Повествование ориентировано на развитие отношений; книга выглядит доступной.",
      summarySource: "dna",
    });
  });

  it("listSeries возвращает элементы и общее количество", async () => {
    prismaMock.series.findMany.mockResolvedValue([{ id: 1, name: "Дюна" }]);
    prismaMock.series.count.mockResolvedValue(1);

    const res = await listSeries({ q: "Дюна", page: 1, limit: 10 });

    expect(res).toEqual({
      items: [{ id: 1, name: "Дюна" }],
      total: 1,
      page: 1,
      limit: 10,
    });
  });

  it("listPublicSeries отсекает циклы с <2 опубликованными книгами, фильтрует по q/genre и сортирует", async () => {
    prismaMock.series.findMany.mockResolvedValue([
      {
        id: 1,
        name: "Одиночка",
        slug: "odinochka",
        description: null,
        coverImageUrl: null,
        authorId: 1,
        author: { id: 1, name: "Автор А", slug: "avtor-a" },
        createdAt: new Date("2026-01-01"),
        updatedAt: new Date("2026-01-01"),
        books: [
          { id: 101, coverImageUrl: "/1.webp", rating: 9.8, publishedYear: 2020, genre: "Фэнтези" },
        ],
      },
      {
        id: 2,
        name: "Гарри Поттер",
        slug: "garri-potter",
        description: null,
        coverImageUrl: null,
        authorId: 2,
        author: { id: 2, name: "Джоан Роулинг", slug: "dzhoan-rouling" },
        createdAt: new Date("2026-01-01"),
        updatedAt: new Date("2026-01-01"),
        books: [
          { id: 201, coverImageUrl: "/hp1.webp", rating: 9.6, publishedYear: 1997, genre: "Фэнтези" },
          { id: 202, coverImageUrl: "/hp2.webp", rating: 9.4, publishedYear: 1998, genre: "Фэнтези" },
        ],
      },
      {
        id: 3,
        name: "Дюна",
        slug: "dyuna",
        description: "Космическая сага.",
        coverImageUrl: null,
        authorId: 3,
        author: { id: 3, name: "Фрэнк Герберт", slug: "frenk-gerbert" },
        createdAt: new Date("2026-01-01"),
        updatedAt: new Date("2026-01-01"),
        books: [
          { id: 301, coverImageUrl: "/d1.webp", rating: 9.1, publishedYear: 1965, genre: "Научная фантастика" },
          { id: 302, coverImageUrl: "/d2.webp", rating: 8.5, publishedYear: 1969, genre: "Научная фантастика" },
          { id: 303, coverImageUrl: "/d3.webp", rating: 8.4, publishedYear: 1976, genre: "Научная фантастика" },
        ],
      },
    ]);

    const all = await listPublicSeries({ sort: "books" });
    expect(all.total).toBe(2);
    expect(all.items.map((i) => i.slug)).toEqual(["dyuna", "garri-potter"]);
    expect(all.items[0]).toMatchObject({
      booksCount: 3,
      avgRating: 8.7,
      yearRange: { from: 1965, to: 1976 },
      previewCovers: ["/d1.webp", "/d2.webp", "/d3.webp"],
      genres: ["Научная фантастика"],
    });
    expect(all.availableGenres).toContain("Фэнтези");
    expect(all.availableGenres).toContain("Научная фантастика");

    // Поиск по имени автора
    const byAuthor = await listPublicSeries({ q: "роулинг" });
    expect(byAuthor.total).toBe(1);
    expect(byAuthor.items[0].slug).toBe("garri-potter");

    // Фильтр по жанру
    const byGenre = await listPublicSeries({ genre: "Научная фантастика" });
    expect(byGenre.total).toBe(1);
    expect(byGenre.items[0].slug).toBe("dyuna");
  });
});

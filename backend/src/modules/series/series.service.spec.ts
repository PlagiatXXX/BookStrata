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
    findMany: vi.fn(),
    create: vi.fn(),
  },
  book: {
    count: vi.fn(),
  },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
}));

vi.mock("../../lib/prisma.js", () => ({
  prisma: prismaMock,
}));

vi.mock("@prisma/client", async () => {
  const { sqltag, empty } = await import("@prisma/client/runtime/library");
  return { Prisma: { sql: sqltag, empty } };
});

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
    prismaMock.$transaction.mockReset().mockImplementation(fn => fn(prismaMock));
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

  it("создаёт отсутствующих автора и цикл с адресами в одной транзакции", async () => {
    const author = { id: 19, name: 'Пенелопа Дуглас', slug: 'penelopa-duglas' };
    const tx = {
      $queryRaw: vi.fn(),
      author: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn(async ({ where }) => where.id === 19 ? author : null),
        create: vi.fn().mockResolvedValue(author),
      },
      series: {
        findFirst: vi.fn().mockResolvedValue(null),
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(async ({ data }) => ({ ...data, id: 7, author })),
      },
    };
    prismaMock.$transaction.mockImplementationOnce(fn => fn(tx));
    const result = await findOrCreateSeriesByName('Ночь дьявола', { name: author.name });
    expect(result).toMatchObject({ id: 7, authorId: 19, slug: expect.stringMatching(/^noch/) });
    expect(tx.author.create).toHaveBeenCalledWith({ data: { name: author.name, slug: author.slug } });
    expect(tx.series.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ authorId: 19 }) }));
    expect(prismaMock.author.create).not.toHaveBeenCalled();
    expect(prismaMock.series.create).not.toHaveBeenCalled();
  });

  it('переиспользует автора с другим написанием и его цикл при повторном запросе', async () => {
    const author = { id: 19, name: 'Фёдор Достоевский', slug: 'fedor-dostoevskij' };
    prismaMock.author.findMany.mockResolvedValue([author]);
    prismaMock.author.findUnique.mockResolvedValue(author);
    prismaMock.series.findFirst.mockImplementation(async ({ where }) => where.authorId === 19 ? { id: 7, authorId: 19 } : null);
    const result = await findOrCreateSeriesByName('Цикл', { name: 'Федор Достоевский' });
    expect(result).toMatchObject({ id: 7, authorId: 19 });
    expect(prismaMock.author.create).not.toHaveBeenCalled();
    expect(prismaMock.series.create).not.toHaveBeenCalled();
  });

  it('при нескольких совпадениях по нормализованному имени требует ручного выбора', async () => {
    prismaMock.author.findMany.mockResolvedValue([{ id: 5, name: 'А. С. Пушкин' }, { id: 8, name: 'А.С.Пушкин' }]);
    await expect(findOrCreateSeriesByName('Сказки', { name: 'А.С. Пушкин' })).rejects.toThrow(ConflictError);
    expect(prismaMock.author.create).not.toHaveBeenCalled();
    expect(prismaMock.series.create).not.toHaveBeenCalled();
  });

  it('просит повторить поиск пары, если после пустой выдачи появился одноимённый цикл другого автора', async () => {
    const author = { id: 19, name: 'Пенелопа Дуглас', slug: 'penelopa-duglas' };
    prismaMock.author.findMany.mockResolvedValue([author]);
    prismaMock.author.findUnique.mockResolvedValue(author);
    prismaMock.series.findFirst.mockImplementation(async ({ where }) =>
      where.authorId === 19 ? null : { id: 8, name: 'Ночь дьявола', authorId: 42 });
    prismaMock.series.findUnique.mockResolvedValue(null);
    prismaMock.series.create.mockResolvedValue({ id: 9, authorId: 19 });
    await expect(findOrCreateSeriesByName('Ночь дьявола', { name: author.name })).rejects.toThrow(ConflictError);
    expect(prismaMock.series.create).not.toHaveBeenCalled();
  });

  it("при создании с автором не подставляет одноимённый цикл другого автора", async () => {
    prismaMock.series.findFirst.mockImplementation(async ({ where }: { where: { authorId?: number } }) =>
      where.authorId === 7 ? null : { id: 1, authorId: 9 });
    prismaMock.author.findUnique.mockResolvedValue({ id: 7 });
    prismaMock.series.findUnique.mockResolvedValue(null);
    prismaMock.series.create.mockResolvedValue({ id: 2, name: 'Башня', slug: 'bashnya', authorId: 7 });
    expect(await findOrCreateSeriesByName('Башня', 7)).toMatchObject({ id: 2, authorId: 7 });
  });

  it('два параллельных создания цикла одного автора возвращают одну запись', async () => {
    const saved: { id: number; slug: string }[] = [];
    // Отдельные транзакции ждут друг друга только при захвате одной и той же блокировки.
    const locks = new Map<string, Promise<void>>();
    prismaMock.$transaction.mockImplementation(async fn => {
      let unlock: (() => void) | undefined;
      const tx = { ...prismaMock, $queryRaw: async (sql: TemplateStringsArray, key: string) => {
        if (!sql.join('').includes('pg_advisory_xact_lock')) return [];
        const previous = locks.get(key.toLowerCase());
        locks.set(key.toLowerCase(), new Promise<void>(done => { unlock = done; }));
        await previous;
        return [];
      } };
      try { return await fn(tx); } finally { unlock?.(); }
    });
    prismaMock.series.findFirst.mockImplementation(async () => saved[0] ?? null);
    prismaMock.author.findUnique.mockResolvedValue({ id: 7 });
    prismaMock.series.findUnique.mockImplementation(async ({ where }) => saved.find(row => row.slug === where.slug) ?? null);
    prismaMock.series.create.mockImplementation(async ({ data }) => {
      const record = { ...data, id: saved.length + 1 };
      saved.push(record);
      return record;
    });
    const [a, b] = await Promise.all([findOrCreateSeriesByName(' Дюна ', 7), findOrCreateSeriesByName('дюна', 7)]);
    expect(a.id).toBe(b.id);
    expect(saved).toHaveLength(1);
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

  // --- listPublicSeries: SQL-реализация ($queryRaw) ---

  const rawSqlText = (q: unknown): string =>
    ((q as { strings?: string[] })?.strings ?? []).join("$");
  const rawSqlValues = (q: unknown): unknown[] =>
    ((q as { values?: unknown[] })?.values ?? []) as unknown[];

  function mockPublicSeriesQueries(opts: {
    pageRows: unknown[];
    total?: number;
    genreRows?: unknown[];
  }) {
    prismaMock.$queryRaw.mockImplementation(async (q: unknown) => {
      const text = rawSqlText(q);
      if (text.includes("COUNT(DISTINCT")) return opts.genreRows ?? [];
      if (text.includes("AS total") && !text.includes("total_filtered")) {
        return [{ total: opts.total ?? 0 }];
      }
      return opts.pageRows;
    });
  }

  const hpRow = {
    id: 2,
    name: "Гарри Поттер",
    slug: "garri-potter",
    description: null,
    coverImageUrl: null,
    authorId: 2,
    author_id: 2,
    author_name: "Джоан Роулинг",
    author_slug: "dzhoan-rouling",
    booksCount: 2,
    avgRating: "9.5",
    yearFrom: 1997,
    yearTo: 1998,
    genresArr: ["Фэнтези"],
    previewCovers: ["/hp1.webp", "/hp2.webp"],
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-01"),
    totalFiltered: 2,
  };
  const duneRow = {
    ...hpRow,
    id: 3,
    name: "Дюна",
    slug: "dyuna",
    description: "Космическая сага.",
    authorId: 3,
    author_id: 3,
    author_name: "Фрэнк Герберт",
    author_slug: "frenk-gerbert",
    booksCount: 3,
    avgRating: "8.7",
    yearFrom: 1965,
    yearTo: 1976,
    genresArr: ["Научная фантастика"],
    previewCovers: ["/d1.webp", "/d2.webp", "/d3.webp"],
    totalFiltered: 2,
  };

  it("listPublicSeries маппит SQL-строки страницы и не грузит серии через findMany", async () => {
    mockPublicSeriesQueries({
      pageRows: [duneRow, hpRow],
      genreRows: [
        { genre: "Фэнтези", cnt: 1 },
        { genre: "Научная фантастика", cnt: 1 },
      ],
    });

    const all = await listPublicSeries({ sort: "books" });

    expect(prismaMock.series.findMany).not.toHaveBeenCalled();
    expect(prismaMock.$queryRaw).toHaveBeenCalled();
    expect(all.total).toBe(2);
    expect(all.items.map((i) => i.slug)).toEqual(["dyuna", "garri-potter"]);
    expect(all.items[0]).toMatchObject({
      booksCount: 3,
      avgRating: 8.7,
      yearRange: { from: 1965, to: 1976 },
      previewCovers: ["/d1.webp", "/d2.webp", "/d3.webp"],
      genres: ["Научная фантастика"],
      author: { id: 3, name: "Фрэнк Герберт", slug: "frenk-gerbert" },
    });
    expect(all.availableGenres).toEqual(["Научная фантастика", "Фэнтези"]);
  });

  it("listPublicSeries передаёт фильтры параметрами, экранирует LIKE и использует allowlist сортировки", async () => {
    mockPublicSeriesQueries({
      pageRows: [{ ...duneRow, totalFiltered: 1 }],
      total: 1,
      genreRows: [],
    });

    await listPublicSeries({
      q: "  Роулинг %_\\ ",
      genre: " Научная Фантастика ",
      authorId: 3,
      sort: "books",
      page: 2,
      limit: 1,
    });

    const calls = prismaMock.$queryRaw.mock.calls.map((c) => c[0]);
    const allValues = calls.flatMap(rawSqlValues);
    const allText = calls.map(rawSqlText).join("\n");

    expect(allValues).toContain("%роулинг \\%\\_\\\\%");
    expect(allValues).toContain("научная фантастика");
    expect(allValues).toContain(3);
    expect(allValues).toContain(1);
    expect(allText.toLowerCase()).not.toContain("роулинг");
    expect(allText).not.toContain("Научная Фантастика");
    expect(allText).toContain("HAVING COUNT(*) >= 2");
    expect(allText).toContain("gs.author_id");
    expect(allText).toContain("books_count DESC");
    expect(allText).toContain('f.name COLLATE "ru-x-icu" ASC');
    expect(allText).not.toMatch(/f\.name ASC/);
  });

  it("listPublicSeries: сортировки popular/name — только allowlist-фрагменты, неизвестная → popular", async () => {
    mockPublicSeriesQueries({ pageRows: [hpRow], genreRows: [] });

    await listPublicSeries({ sort: "name" });
    const pageCall = prismaMock.$queryRaw.mock.calls.find((c) => rawSqlText(c[0]).includes("total_filtered"));
    let text = rawSqlText(pageCall?.[0]);
    expect(text).toContain('ORDER BY f.name COLLATE "ru-x-icu" ASC, f.id ASC');
    expect(text).not.toMatch(/f\.name ASC/);

    vi.clearAllMocks();
    mockPublicSeriesQueries({ pageRows: [hpRow], genreRows: [] });
    await listPublicSeries({});
    const defaultCall = prismaMock.$queryRaw.mock.calls.find((c) => rawSqlText(c[0]).includes("total_filtered"));
    text = rawSqlText(defaultCall?.[0]);
    expect(text).toContain("COALESCE(FLOOR(");
    expect(text).toContain("a.books_count DESC");
    expect(text).toContain('f.name COLLATE "ru-x-icu" ASC');
    expect(text).not.toMatch(/f\.name ASC/);
  });

  it("listPublicSeries: пустая страница за пределами результата возвращает корректный total отдельным запросом", async () => {
    mockPublicSeriesQueries({ pageRows: [], total: 2, genreRows: [{ genre: "Фэнтези", cnt: 1 }] });

    const res = await listPublicSeries({ page: 5, limit: 48 });

    expect(res.items).toEqual([]);
    expect(res.total).toBe(2);
    expect(res.availableGenres).toEqual(["Фэнтези"]);
    const texts = prismaMock.$queryRaw.mock.calls.map((c) => rawSqlText(c[0]));
    expect(texts.some((t) => t.includes("AS total") && !t.includes("total_filtered"))).toBe(true);
  });

  it("listPublicSeries: null-агрегаты и отсутствие автора маппятся в null/пустые значения", async () => {
    mockPublicSeriesQueries({
      pageRows: [{
        ...hpRow,
        authorId: null,
        author_id: null,
        author_name: null,
        author_slug: null,
        avgRating: null,
        yearFrom: null,
        yearTo: null,
        genresArr: [],
        previewCovers: null,
        totalFiltered: 1,
      }],
      genreRows: [],
    });

    const res = await listPublicSeries({});

    expect(res.items[0]).toMatchObject({
      avgRating: null,
      yearRange: null,
      previewCovers: [],
      genres: [],
      author: null,
      booksCount: 2,
    });
  });
});

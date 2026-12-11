// backend/src/modules/collections/collection.service.spec.ts
// Автозаполнение карточки подборки из каталога: matchCatalogBook
// использует каскад matchBook (как синк) и дочитывает полные данные книги.
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../lib/prisma.js", () => ({
  prisma: {
    author: { findFirst: vi.fn() },
    book: { findUnique: vi.fn(), findMany: vi.fn() },
    collection: { findMany: vi.fn(), count: vi.fn() },
  },
}));

vi.mock("../books/bookMatching.service.js", () => ({
  matchBook: vi.fn(),
}));

import { prisma } from "../../lib/prisma.js";
import { matchBook } from "../books/bookMatching.service.js";
import { matchCatalogBook, getCollections, COLLECTION_SUMMARY_SELECT } from "./collection.service.js";

const mockedMatch = vi.mocked(matchBook);
const mockedFindUnique = vi.mocked(prisma.book.findUnique);

function bookRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    title: "Правда о деле Гарри Квеберта",
    author: "Жоэль Диккер",
    coverImageUrl: "https://cdn.example.com/cover.webp",
    publishedYear: 2012,
    genre: "Триллер",
    tags: ["Тайны прошлого", "Писатель и литература"],
    description: "Молодой писатель расследует старое убийство.",
    slug: "pravda-o-dele-garri-kveberta",
    status: "published",
    rating: 8.5,
    ...overrides,
  };
}

describe("matchCatalogBook (автозаполнение карточки подборки)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedFindUnique.mockResolvedValue(bookRow() as never);
  });

  it("точное совпадение (канон) → полные данные книги", async () => {
    mockedMatch.mockResolvedValue({
      book: { id: 1 } as never,
      confidence: "HIGH",
      candidates: [],
    });

    const result = await matchCatalogBook({
      title: "Правда о деле Гарри Квеберта",
      author: "Жоэль Диккер",
    });

    expect(mockedMatch).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ title: "Правда о деле Гарри Квеберта" }),
      { statusFilter: "published" },
    );
    expect(mockedFindUnique).toHaveBeenCalledWith({
      where: { id: 1 },
      select: expect.objectContaining({ genre: true, tags: true, description: true }),
    });
    expect(result.book).toEqual(expect.objectContaining({ title: "Правда о деле Гарри Квеберта" }));
    expect(result.candidates).toEqual([]);
  });

  it("похожие (MEDIUM) → кандидаты на выбор, канона нет", async () => {
    mockedMatch.mockResolvedValue({
      book: null,
      confidence: "MEDIUM",
      candidates: [{ id: 2 } as never, { id: 3 } as never],
    });

    const result = await matchCatalogBook({ title: "Дориан Грей", author: "Уайльд" });

    expect(result.book).toBeNull();
    expect(result.candidates).toHaveLength(2);
    expect(result.candidates[0]).toEqual(expect.objectContaining({ id: 1 }));
  });

  it("не найдено → null, кандидатов нет", async () => {
    mockedMatch.mockResolvedValue({ book: null, confidence: null, candidates: [] });

    const result = await matchCatalogBook({ title: "Несуществующая книга" });

    expect(result.book).toBeNull();
    expect(result.candidates).toEqual([]);
    expect(mockedFindUnique).not.toHaveBeenCalled();
  });

  it("пустой author допустим (поиск только по названию)", async () => {
    mockedMatch.mockResolvedValue({ book: null, confidence: null, candidates: [] });

    await matchCatalogBook({ title: "Дом, в котором…" });

    expect(mockedMatch).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ author: null, authorId: null }),
      { statusFilter: "published" },
    );
  });
});

describe("getCollections (легковесная проекция для публичных списков)", () => {
  it("в режиме summary: true использует COLLECTION_SUMMARY_SELECT и облегчает объект books", async () => {
    const mockedFindMany = vi.mocked(prisma.collection.findMany);
    const mockedCount = vi.mocked(prisma.collection.count);

    mockedFindMany.mockResolvedValueOnce([
      {
        id: 1,
        slug: "horror-books",
        title: "Ужасы",
        books: {
          "book-1": { title: "Оно", author: "Кинг", description: "Длинное описание...", notes: "Заметка" },
          "book-2": { title: "Сияние", author: "Кинг", description: "Ещё описание..." },
        },
      } as never,
    ]);
    mockedCount.mockResolvedValueOnce(1);

    const result = await getCollections({ summary: true, isFeatured: true });

    expect(mockedFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ isFeatured: true }),
        select: COLLECTION_SUMMARY_SELECT,
      }),
    );
    expect(result.data).toHaveLength(1);
    // Количество ключей книг сохранено для подсчёта (Object.keys(books).length)
    expect(Object.keys(result.data[0].books as object)).toEqual(["book-1", "book-2"]);
    // Но тяжёлые поля описания и заметок отброшены
    expect(result.data[0].books).toEqual({
      "book-1": { id: "book-1" },
      "book-2": { id: "book-2" },
    });
  });

  it("в summary подмешивает в bookCovers первые 3 обложки сверху тир-листа, если свои не заданы", async () => {
    const mockedFindMany = vi.mocked(prisma.collection.findMany);
    const mockedCount = vi.mocked(prisma.collection.count);

    mockedFindMany.mockResolvedValueOnce([
      {
        id: 7,
        slug: "horror",
        title: "Ужасы",
        bookCovers: [],
        tierOrder: ["tier_s", "tier_a"],
        tiers: {
          tier_s: { id: "tier_s", bookIds: ["book-2", "book-x", "book-1"] },
          tier_a: { id: "tier_a", bookIds: ["book-3", "book-4"] },
        },
        books: {
          "book-1": { id: "book-1", title: "Оно", coverImageUrl: "https://cdn/ono.webp" },
          "book-2": { id: "book-2", title: "Сияние", coverImageUrl: "https://cdn/shining.webp" },
          "book-3": { id: "book-3", title: "Дракула", coverImageUrl: "https://cdn/dracula.webp" },
          "book-4": { id: "book-4", title: "Франкенштейн", coverImageUrl: "https://cdn/frank.webp" },
        },
      } as never,
      {
        id: 8,
        slug: "with-covers",
        title: "Свои обложки",
        bookCovers: ["https://cdn/manual.webp"],
        tierOrder: ["tier_s"],
        tiers: { tier_s: { id: "tier_s", bookIds: ["book-1"] } },
        books: { "book-1": { id: "book-1", title: "Оно", coverImageUrl: "https://cdn/ono.webp" } },
      } as never,
    ]);
    mockedCount.mockResolvedValueOnce(2);

    const result = await getCollections({ summary: true, isFeatured: true });

    // Верхний тир (tier_s) первым, bookIds по порядку; отсутствующая книга пропускается
    expect(result.data[0].bookCovers).toEqual([
      "https://cdn/shining.webp",
      "https://cdn/ono.webp",
      "https://cdn/dracula.webp",
    ]);
    // Ручные обложки не перезаписываем
    expect(result.data[1].bookCovers).toEqual(["https://cdn/manual.webp"]);
    // tiers в лёгкую проекцию не попадает
    expect(result.data[0]).not.toHaveProperty("tiers");
  });

it("без withTierPreview: tiers не попадает в ответ, books — только { id }", async () => {
  const mockedFindMany = vi.mocked(prisma.collection.findMany);
  const mockedCount = vi.mocked(prisma.collection.count);
  mockedFindMany.mockResolvedValueOnce([
    {
      id: 1, slug: "horror", title: "Ужасы", bookCovers: [],
      tierOrder: ["tier_s"],
      tiers: { tier_s: { id: "tier_s", bookIds: ["book-1"] } },
      books: { "book-1": { title: "Оно", slug: "ono", coverImageUrl: "https://cdn/ono.webp" } },
    } as never,
  ]);
  mockedCount.mockResolvedValueOnce(1);

  const result = await getCollections({ summary: true, isFeatured: true });

  expect(result.data[0]).not.toHaveProperty("topTiers");
  expect(result.data[0]).not.toHaveProperty("tiers");
  expect(result.data[0].books).toEqual({ "book-1": { id: "book-1" } });
});

it("с withTierPreview: добавляет topTiers и slug в лёгкие книги", async () => {
  const mockedFindMany = vi.mocked(prisma.collection.findMany);
  const mockedCount = vi.mocked(prisma.collection.count);
  mockedFindMany.mockResolvedValueOnce([
    {
      id: 1, slug: "horror", title: "Ужасы", bookCovers: [],
      tierOrder: ["tier_s"],
      tiers: { tier_s: { id: "tier_s", title: "S", color: "#ff3b5c", bookIds: ["book-1"] } },
      books: { "book-1": { title: "Оно", author: "Кинг", slug: "ono", coverImageUrl: "https://cdn/ono.webp" } },
    } as never,
  ]);
  mockedCount.mockResolvedValueOnce(1);

  const result = await getCollections({ summary: true, isFeatured: true, withTierPreview: true });

  expect(result.data[0].topTiers).toEqual([
    {
      id: "tier_s", title: "S", color: "#ff3b5c", total: 1,
      books: [{ key: "book-1", slug: "ono", title: "Оно", author: "Кинг", coverImageUrl: "https://cdn/ono.webp" }],
    },
  ]);
  expect(result.data[0].books).toEqual({ "book-1": { id: "book-1", slug: "ono" } });
  expect(result.data[0]).not.toHaveProperty("tiers");
});

  it("с withTierPreview: битая обложка из снимка коллекции перекрывается свежей из каталога Book", async () => {
    const mockedFindMany = vi.mocked(prisma.collection.findMany);
    const mockedCount = vi.mocked(prisma.collection.count);
    const mockedBookFindMany = vi.mocked(prisma.book.findMany);

    mockedFindMany.mockResolvedValueOnce([
      {
        id: 1, slug: "horror", title: "Ужасы", bookCovers: [],
        tierOrder: ["tier_s"],
        tiers: { tier_s: { id: "tier_s", title: "S", color: "#ff3b5c", bookIds: ["42", "book-x"] } },
        books: {
          // Снимок: старая image-cache обложка, которой нет в бакете (403)
          "42": { title: "Оно", author: "Кинг", slug: "ono", coverImageUrl: "https://bookstrata.ru/img/image-cache/dead.webp" },
          // Книги нет в каталоге — остаётся снимок (фолбэк)
          "book-x": { title: "Редкость", author: "Автор", slug: "redkost", coverImageUrl: "https://cdn/redkost.webp" },
        },
      } as never,
    ]);
    mockedCount.mockResolvedValueOnce(1);
    mockedBookFindMany.mockResolvedValueOnce([
      { id: 42, slug: "ono", title: "Оно", author: "Кинг", coverImageUrl: "https://cdn/fresh-ono.webp" },
    ] as never);

    const result = await getCollections({ summary: true, isFeatured: true, withTierPreview: true });

    expect(result.data[0].topTiers).toEqual([
      {
        id: "tier_s", title: "S", color: "#ff3b5c", total: 2,
        books: [
          { key: "42", slug: "ono", title: "Оно", author: "Кинг", coverImageUrl: "https://cdn/fresh-ono.webp" },
          { key: "book-x", slug: "redkost", title: "Редкость", author: "Автор", coverImageUrl: "https://cdn/redkost.webp" },
        ],
      },
    ]);
    // Витринный веер (bookCovers) — тоже свежая обложка, не битая из снимка
    expect(result.data[0].bookCovers).toEqual(["https://cdn/fresh-ono.webp", "https://cdn/redkost.webp"]);
  });

  it("с withTierPreview: ключ вида curated_… без slug матчится с каталогом по title+author", async () => {
    const mockedFindMany = vi.mocked(prisma.collection.findMany);
    const mockedCount = vi.mocked(prisma.collection.count);
    const mockedBookFindMany = vi.mocked(prisma.book.findMany);

    mockedFindMany.mockResolvedValueOnce([
      {
        id: 1, slug: "fantastic", title: "Фантастика", bookCovers: [],
        tierOrder: ["tier_s"],
        tiers: { tier_s: { id: "tier_s", title: "S", color: "#ff3b5c", bookIds: ["curated_3_1785486263037"] } },
        books: {
          // Снимок: ключ не числовой, slug нет — только название и автор
          "curated_3_1785486263037": { title: "Карл - сценарий судного дня", author: "Мэтт Динниман", slug: null, coverImageUrl: "https://bookstrata.ru/img/image-cache/dead.webp" },
        },
      } as never,
    ]);
    mockedCount.mockResolvedValueOnce(1);
    mockedBookFindMany.mockResolvedValueOnce([
      { id: 77, slug: "karl-scenariy-sudnogo-dnya-mett-dinniman", title: "Карл — сценарий судного дня", author: "Мэтт Динниман", coverImageUrl: "https://cdn/fresh-karl.webp", userId: null },
    ] as never);

    const result = await getCollections({ summary: true, isFeatured: true, withTierPreview: true });

    expect(result.data[0].topTiers[0].books[0]).toMatchObject({
      slug: "karl-scenariy-sudnogo-dnya-mett-dinniman",
      coverImageUrl: "https://cdn/fresh-karl.webp",
    });
    expect(result.data[0].bookCovers).toEqual(["https://cdn/fresh-karl.webp"]);
  });

  it("с withTierPreview: разное написание названия (Нейромансер/Нейромант) матчится по автору + сходству названия", async () => {
    const mockedFindMany = vi.mocked(prisma.collection.findMany);
    const mockedCount = vi.mocked(prisma.collection.count);
    const mockedBookFindMany = vi.mocked(prisma.book.findMany);

    mockedFindMany.mockResolvedValueOnce([
      {
        id: 1, slug: "cyberpunk", title: "Киберпанк", bookCovers: [],
        tierOrder: ["tier_s"],
        tiers: { tier_s: { id: "tier_s", title: "S", color: "#ff3b5c", bookIds: ["curated_1_x"] } },
        books: {
          "curated_1_x": { title: "Нейромансер", author: "Уильям Гибсон", slug: null, coverImageUrl: "https://bookstrata.ru/img/image-cache/dead.webp" },
        },
      } as never,
    ]);
    mockedCount.mockResolvedValueOnce(1);
    mockedBookFindMany.mockResolvedValueOnce([
      { id: 2344, slug: "nejromant-uilyam-gibson", title: "Нейромант", author: "Уильям Гибсон", coverImageUrl: "https://cdn/fresh-neuromant.webp", userId: null },
      { id: 999, slug: "graf-zero-zero", title: "Граф Зеро", author: "Уильям Гибсон", coverImageUrl: "https://cdn/graf-zero.webp", userId: null },
    ] as never);

    const result = await getCollections({ summary: true, isFeatured: true, withTierPreview: true });

    expect(result.data[0].topTiers[0].books[0]).toMatchObject({
      slug: "nejromant-uilyam-gibson",
      coverImageUrl: "https://cdn/fresh-neuromant.webp",
    });
  });

  it("без summary возвращает полные данные без select", async () => {
    const mockedFindMany = vi.mocked(prisma.collection.findMany);
    const mockedCount = vi.mocked(prisma.collection.count);

    mockedFindMany.mockResolvedValueOnce([
      {
        id: 2,
        slug: "full-col",
        title: "Полная подборка",
        content: "<p>Статья</p>",
      } as never,
    ]);
    mockedCount.mockResolvedValueOnce(1);

    const result = await getCollections({ isFeatured: false });

    expect(mockedFindMany).toHaveBeenCalledWith(
      expect.not.objectContaining({
        select: expect.anything(),
      }),
    );
    expect(result.data[0]).toHaveProperty("content", "<p>Статья</p>");
  });
});

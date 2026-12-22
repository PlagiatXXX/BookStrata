import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../lib/prisma.js", () => ({
  prisma: {
    book: {
      findMany: vi.fn(),
    },
    author: {
      findMany: vi.fn(),
    },
  },
}));

import { prisma } from "../../lib/prisma.js";
import { enrichBookSnapshots, normalizeSnapshotText } from "./bookSnapshots.service.js";

const mockFindMany = prisma.book.findMany as unknown as ReturnType<typeof vi.fn>;
const mockAuthorFindMany = prisma.author.findMany as unknown as ReturnType<typeof vi.fn>;

describe("normalizeSnapshotText", () => {
  it("приводит к нижнему регистру и схлопывает пробелы", () => {
    expect(normalizeSnapshotText("  Лев  Толстой ")).toBe("лев толстой");
  });

  it("заменяет ё на е", () => {
    expect(normalizeSnapshotText("Фёдор Достоевский")).toBe("федор достоевский");
  });
});

describe("enrichBookSnapshots", () => {
  beforeEach(() => vi.clearAllMocks());

  it("добавляет slug и status published в снимки опубликованных книг", async () => {
    mockFindMany.mockResolvedValue([
      { title: "Анна Каренина", author: "Лев Толстой", slug: "anna-karenina", coverImageUrl: "https://catalog/anna.jpg" },
    ]);

    const result = await enrichBookSnapshots({
      a1: { id: "a1", title: "Анна Каренина", author: "Лев Толстой", coverImageUrl: "https://card/anna-old.jpg" },
      a2: { id: "a2", title: "Другая книга", author: "Кто-то" },
    });

    expect(result).toEqual({
      a1: {
        id: "a1",
        title: "Анна Каренина",
        author: "Лев Толстой",
        coverImageUrl: "https://catalog/anna.jpg",
        slug: "anna-karenina",
        status: "published",
      },
      a2: { id: "a2", title: "Другая книга", author: "Кто-то" },
    });
    expect(mockFindMany).toHaveBeenCalledWith({
      where: { status: "published", slug: { not: null } },
      select: {
        title: true,
        author: true,
        slug: true,
        coverImageUrl: true,
        readingGuide: true,
        contextChain: true,
        authorRel: { select: { slug: true } },
      },
    });
  });

  it("обложка каталога перезаписывает обложку карточки (единый источник)", async () => {
    mockFindMany.mockResolvedValue([
      { title: "Война и мир", author: "Лев Толстой", slug: "voyna-i-mir", coverImageUrl: "https://catalog/vim.jpg" },
    ]);

    const result = await enrichBookSnapshots({
      b1: { id: "b1", title: "Война и мир", author: "Лев Толстой", coverImageUrl: "https://card/old.jpg" },
    });

    expect((result as Record<string, Record<string, unknown>>).b1.coverImageUrl).toBe("https://catalog/vim.jpg");
  });

  it("пустая обложка каталога не затирает обложку карточки (фолбэк)", async () => {
    mockFindMany.mockResolvedValue([
      { title: "Война и мир", author: "Лев Толстой", slug: "voyna-i-mir", coverImageUrl: "" },
    ]);

    const result = await enrichBookSnapshots({
      b1: { id: "b1", title: "Война и мир", author: "Лев Толстой", coverImageUrl: "https://card/old.jpg" },
    });

    expect((result as Record<string, Record<string, unknown>>).b1.coverImageUrl).toBe("https://card/old.jpg");
  });

  it("не трогает снимок, если книга в каталоге draft", async () => {
    mockFindMany.mockResolvedValue([]);
    const books = { b1: { id: "b1", title: "Анна Каренина", author: "Лев Толстой" } };

    const result = await enrichBookSnapshots(books);

    expect(result).toBe(books);
  });

  it("сравнивает нормализованно: регистр и ё/е не мешают матчингу", async () => {
    mockFindMany.mockResolvedValue([
      { title: "Преступление и наказание", author: "Фёдор Достоевский", slug: "prestuplenie-i-nakazanie" },
    ]);

    const result = await enrichBookSnapshots({
      d1: { id: "d1", title: "Преступление и наказание", author: "ФЕДОР ДОСТОЕВСКИЙ" },
    });

    expect((result as Record<string, Record<string, unknown>>).d1.slug).toBe("prestuplenie-i-nakazanie");
  });

  it("книга без автора матчится только по названию с пустым автором", async () => {
    mockFindMany.mockResolvedValue([
      { title: "Аноним", author: null, slug: "anonim" },
      { title: "Аноним", author: "Другой Автор", slug: "anonim-drugoy" },
    ]);

    const result = await enrichBookSnapshots({
      x1: { id: "x1", title: "Аноним" },
    });

    expect((result as Record<string, Record<string, unknown>>).x1.slug).toBe("anonim");
  });

  it("возвращает как есть null, массив и не-объектные значения", async () => {
    expect(await enrichBookSnapshots(null)).toBeNull();
    expect(await enrichBookSnapshots(undefined)).toBeUndefined();
    expect(await enrichBookSnapshots("строка")).toBe("строка");
    const arr = [{ title: "Книга" }];
    expect(await enrichBookSnapshots(arr)).toBe(arr);
  });

  it("не делает запрос к каталогу, если снимков нет", async () => {
    await enrichBookSnapshots({});
    expect(mockFindMany).not.toHaveBeenCalled();
  });

  it("обогащает authorSlug из таблицы авторов, даже если книги нет в каталоге", async () => {
    mockFindMany.mockResolvedValue([]);
    mockAuthorFindMany.mockResolvedValue([
      { name: "Стивен Кинг", slug: "stiven-king" },
    ]);

    const result = await enrichBookSnapshots({
      b1: { id: "b1", title: "Сияние", author: "Стивен Кинг" },
    });

    expect(result).toEqual({
      b1: {
        id: "b1",
        title: "Сияние",
        author: "Стивен Кинг",
        authorSlug: "stiven-king",
      },
    });
  });
});

describe("enrichBookSnapshots — данные лонгрида (цитата и аудитория)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("достаёт targetAudience из readingGuide и quote из блока «Цитата» contextChain", async () => {
    mockFindMany.mockResolvedValue([
      {
        title: "Анна Каренина",
        author: "Лев Толстой",
        slug: "anna-karenina",
        coverImageUrl: "https://catalog/anna.jpg",
        readingGuide: { short_hook: "Хук", target_audience: "Тем, кто любит сагу" },
        contextChain: [
          { icon: "history", title: "Эпоха", text: "1870-е" },
          { icon: "format_quote", title: "Цитата", text: "Все счастливые семьи похожи друг на друга" },
        ],
      },
    ]);

    const result = (await enrichBookSnapshots({
      a1: { id: "a1", title: "Анна Каренина", author: "Лев Толстой" },
    })) as Record<string, Record<string, unknown>>;

    expect(result.a1.targetAudience).toBe("Тем, кто любит сагу");
    expect(result.a1.quote).toBe("Все счастливые семьи похожи друг на друга");
  });

  it("не добавляет поля, если readingGuide и contextChain пустые", async () => {
    mockFindMany.mockResolvedValue([
      {
        title: "Анна Каренина",
        author: "Лев Толстой",
        slug: "anna-karenina",
        coverImageUrl: "",
        readingGuide: null,
        contextChain: null,
      },
    ]);

    const result = (await enrichBookSnapshots({
      a1: { id: "a1", title: "Анна Каренина", author: "Лев Толстой" },
    })) as Record<string, Record<string, unknown>>;

    expect(result.a1).not.toHaveProperty("targetAudience");
    expect(result.a1).not.toHaveProperty("quote");
  });

  it("пустая строка/пробелы в target_audience не попадают в снимок", async () => {
    mockFindMany.mockResolvedValue([
      {
        title: "Анна Каренина",
        author: "Лев Толстой",
        slug: "anna-karenina",
        coverImageUrl: "",
        readingGuide: { short_hook: "Хук", target_audience: "   " },
        contextChain: [{ icon: "format_quote", title: "Цитата", text: "  " }],
      },
    ]);

    const result = (await enrichBookSnapshots({
      a1: { id: "a1", title: "Анна Каренина", author: "Лев Толстой" },
    })) as Record<string, Record<string, unknown>>;

    expect(result.a1).not.toHaveProperty("targetAudience");
    expect(result.a1).not.toHaveProperty("quote");
  });

  it("не падает на неожиданной форме readingGuide/contextChain", async () => {
    mockFindMany.mockResolvedValue([
      {
        title: "Анна Каренина",
        author: "Лев Толстой",
        slug: "anna-karenina",
        coverImageUrl: "",
        readingGuide: "строка",
        contextChain: { icon: "format_quote" },
      },
    ]);

    const result = (await enrichBookSnapshots({
      a1: { id: "a1", title: "Анна Каренина", author: "Лев Толстой" },
    })) as Record<string, Record<string, unknown>>;

    expect(result.a1.slug).toBe("anna-karenina");
    expect(result.a1).not.toHaveProperty("targetAudience");
    expect(result.a1).not.toHaveProperty("quote");
  });
});
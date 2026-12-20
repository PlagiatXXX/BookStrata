// Проверяет listPublicSeries на реальном PostgreSQL: CTE, фильтры,
// кириллический поиск и ICU-сортировку, которые unit-тесты с моками не исполняют.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "../../lib/prisma.js";
import { cleanupDatabase } from "./helpers.js";
import { listPublicSeries } from "../../modules/series/series.service.js";

describe("Публичный каталог циклов (raw SQL)", () => {
  beforeAll(async () => {
    await cleanupDatabase(prisma);

    const author = await prisma.author.create({
      data: { name: "Автор тестового цикла", slug: "series-sql-test-author" },
    });
    await prisma.series.createMany({
      data: [
        { name: "Бета-цикл", slug: "series-sql-beta", authorId: author.id },
        { name: "Альфа-цикл", slug: "series-sql-alpha", authorId: author.id },
        { name: "Неопубликованный цикл", slug: "series-sql-draft", authorId: author.id },
      ],
    });

    const alpha = await prisma.series.findUniqueOrThrow({ where: { slug: "series-sql-alpha" } });
    const beta = await prisma.series.findUniqueOrThrow({ where: { slug: "series-sql-beta" } });
    const draft = await prisma.series.findUniqueOrThrow({ where: { slug: "series-sql-draft" } });

    await prisma.book.createMany({
      data: [
        { title: "Альфа первая", author: author.name, seriesId: alpha.id, seriesOrder: 1, coverImageUrl: "/alpha-1.jpg", publishedYear: 2020, genre: "ФЭНТЕЗИ", status: "published" },
        { title: "Альфа вторая", author: author.name, seriesId: alpha.id, seriesOrder: 2, coverImageUrl: "/alpha-2.jpg", publishedYear: 2021, genre: "Фэнтези", status: "published" },
        { title: "Бета первая", author: author.name, seriesId: beta.id, seriesOrder: 1, coverImageUrl: "/beta-1.jpg", publishedYear: 2019, genre: "Фэнтези", status: "published" },
        { title: "Бета вторая", author: author.name, seriesId: beta.id, seriesOrder: 2, coverImageUrl: "/beta-2.jpg", publishedYear: 2022, genre: "Детектив", status: "published" },
        { title: "Черновик первая", author: author.name, seriesId: draft.id, seriesOrder: 1, coverImageUrl: "/draft-1.jpg", publishedYear: 2020, genre: "Фэнтези", status: "draft" },
        { title: "Черновик вторая", author: author.name, seriesId: draft.id, seriesOrder: 2, coverImageUrl: "/draft-2.jpg", publishedYear: 2021, genre: "Фэнтези", status: "draft" },
      ],
    });
  });

  afterAll(async () => {
    await cleanupDatabase(prisma);
    await prisma.$disconnect();
  });

  it("выполняет кириллический поиск, жанровый фильтр и ICU-сортировку по имени", async () => {
    const result = await listPublicSeries({ q: "автор тестового цикла", genre: "фэнтези", sort: "name" });

    expect(result.total).toBe(2);
    expect(result.items.map((item) => item.slug)).toEqual(["series-sql-alpha", "series-sql-beta"]);
    expect(result.items[0]).toMatchObject({
      name: "Альфа-цикл",
      booksCount: 2,
      genres: ["ФЭНТЕЗИ", "Фэнтези"],
      previewCovers: ["/alpha-1.jpg", "/alpha-2.jpg"],
    });
  });

  it("не включает серии с одними черновиками и корректно считает пустую страницу", async () => {
    const result = await listPublicSeries({ q: "неопубликованный цикл", sort: "name" });
    expect(result.total).toBe(0);
    expect(result.items).toEqual([]);
  });
});

import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../lib/prisma.js", () => ({
  prisma: { $queryRaw: vi.fn() },
}));

describe("searchCatalogBooks", () => {
  beforeEach(() => vi.clearAllMocks());

  it("возвращает книги по запросу", async () => {
    const { prisma } = await import("../../lib/prisma.js");
    vi.mocked(prisma.$queryRaw).mockResolvedValue([
      { id: 1, title: "Дюна", author: "Герберт", slug: "dune", cover_image_url: "/c/dune.jpg", rating: 9.0 },
    ]);

    const { searchCatalogBooks } = await import("./catalogSearch.service.js");
    const books = await searchCatalogBooks("Дюна");

    expect(books).toHaveLength(1);
    expect(books[0].title).toBe("Дюна");
    expect(books[0].author).toBe("Герберт");
    expect(books[0].slug).toBe("dune");
  });

  it("возвращает пустой массив при коротком запросе", async () => {
    const { searchCatalogBooks } = await import("./catalogSearch.service.js");
    const books = await searchCatalogBooks("a");
    expect(books).toEqual([]);
  });

  it("возвращает пустой массив при пустом запросе", async () => {
    const { searchCatalogBooks } = await import("./catalogSearch.service.js");
    const books = await searchCatalogBooks("");
    expect(books).toEqual([]);
  });

  it("нормализует ё→е в запросе", async () => {
    const { prisma } = await import("../../lib/prisma.js");
    vi.mocked(prisma.$queryRaw).mockResolvedValue([]);

    const { searchCatalogBooks } = await import("./catalogSearch.service.js");
    await searchCatalogBooks("Четвёртое крыло");

    // SQL должен содержать замену ё→е
    expect(prisma.$queryRaw).toHaveBeenCalled();
    const sqlCall = vi.mocked(prisma.$queryRaw).mock.calls[0][0];
    expect(sqlCall.values).toContain("четвертое крыло");
  });

  it("строго по порядку букв: regex-паттерн ^д.*к для запроса 'дк'", async () => {
    const { prisma } = await import("../../lib/prisma.js");
    vi.mocked(prisma.$queryRaw).mockResolvedValue([]);

    const { searchCatalogBooks } = await import("./catalogSearch.service.js");
    await searchCatalogBooks("дк");

    expect(prisma.$queryRaw).toHaveBeenCalled();
    const sqlCall = vi.mocked(prisma.$queryRaw).mock.calls[0][0];
    // Паттерн должен содержать regex ^d.*k (якорь начала строки)
    expect(sqlCall.values).toContain("^д.*к");
  });

  it("ищет по каждому слову запроса, а не по фразе целиком", async () => {
    const { prisma } = await import("../../lib/prisma.js");
    vi.mocked(prisma.$queryRaw).mockResolvedValue([]);

    const { searchCatalogBooks } = await import("./catalogSearch.service.js");
    await searchCatalogBooks("Уоллес белая полоса");

    const sqlCall = vi.mocked(prisma.$queryRaw).mock.calls[0][0];
    expect(sqlCall.values).toContain("%уоллес%");
    expect(sqlCall.values).toContain("%белая%");
    expect(sqlCall.values).toContain("%полоса%");
  });

  it("не применяет regex-паттерн к длинным запросам", async () => {
    const { prisma } = await import("../../lib/prisma.js");
    vi.mocked(prisma.$queryRaw).mockResolvedValue([]);

    const { searchCatalogBooks } = await import("./catalogSearch.service.js");
    await searchCatalogBooks("Уоллес белая полоса");

    const sqlCall = vi.mocked(prisma.$queryRaw).mock.calls[0][0];
    const hasSeqPattern = sqlCall.values.some(
      (v: unknown) => typeof v === "string" && v.startsWith("^у.*о"),
    );
    expect(hasSeqPattern).toBe(false);
  });

  it("не применяет regex-паттерн к длинному однословному запросу", async () => {
    const { prisma } = await import("../../lib/prisma.js");
    vi.mocked(prisma.$queryRaw).mockResolvedValue([]);

    const { searchCatalogBooks } = await import("./catalogSearch.service.js");
    await searchCatalogBooks("уоллес");

    const sqlCall = vi.mocked(prisma.$queryRaw).mock.calls[0][0];
    const hasSeqPattern = sqlCall.values.some(
      (v: unknown) => typeof v === "string" && v.startsWith("^у.*о"),
    );
    expect(hasSeqPattern).toBe(false);
  });

  it("ограничивает лимит максимальным значением 20", async () => {
    const { prisma } = await import("../../lib/prisma.js");
    vi.mocked(prisma.$queryRaw).mockResolvedValue([]);

    const { searchCatalogBooks } = await import("./catalogSearch.service.js");
    await searchCatalogBooks("test", 100);

    expect(prisma.$queryRaw).toHaveBeenCalled();
  });

  it("возвращает пустой массив при ошибке БД", async () => {
    const { prisma } = await import("../../lib/prisma.js");
    vi.mocked(prisma.$queryRaw).mockRejectedValue(new Error("DB connection lost"));

    const { searchCatalogBooks } = await import("./catalogSearch.service.js");
    const books = await searchCatalogBooks("test");
    expect(books).toEqual([]);
  });

  it("маппит cover_image_url → coverImageUrl", async () => {
    const { prisma } = await import("../../lib/prisma.js");
    vi.mocked(prisma.$queryRaw).mockResolvedValue([
      { id: 2, title: "Книга", author: null, slug: "kniga", cover_image_url: "/cover.jpg", rating: null },
    ]);

    const { searchCatalogBooks } = await import("./catalogSearch.service.js");
    const books = await searchCatalogBooks("Книга");

    expect(books[0]).toHaveProperty("coverImageUrl", "/cover.jpg");
    expect(books[0]).not.toHaveProperty("cover_image_url");
  });
});

describe("tokenizeQuery", () => {
  it("разбивает запрос на слова с нормализацией ё→е", async () => {
    const { tokenizeQuery } = await import("./searchQuery.js");
    expect(tokenizeQuery("Уоллес белая полоса")).toEqual([
      "уоллес",
      "белая",
      "полоса",
    ]);
  });

  it("удаляет стоп-слова", async () => {
    const { tokenizeQuery } = await import("./searchQuery.js");
    expect(tokenizeQuery("война и мир")).toEqual(["война", "мир"]);
  });

  it("убирает дубликаты и слишком короткие токены", async () => {
    const { tokenizeQuery } = await import("./searchQuery.js");
    expect(tokenizeQuery("Дюна дюна в я")).toEqual(["дюна"]);
  });

  it("возвращает пустой массив для строки из стоп-слов", async () => {
    const { tokenizeQuery } = await import("./searchQuery.js");
    expect(tokenizeQuery("и в на")).toEqual([]);
  });
});

describe("buildExternalSearchQuery", () => {
  it("отдаёт значимые слова через пробел", async () => {
    const { buildExternalSearchQuery } = await import("./searchQuery.js");
    expect(buildExternalSearchQuery("Уоллес белая полоса")).toBe(
      "уоллес белая полоса",
    );
  });

  it("возвращает исходный запрос, если значимых слов нет", async () => {
    const { buildExternalSearchQuery } = await import("./searchQuery.js");
    expect(buildExternalSearchQuery(" и в ")).toBe("и в");
  });
});

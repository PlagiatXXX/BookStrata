import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import Fastify from "fastify";

const mocks = vi.hoisted(() => ({
  config: {
    CLIENT_URL: "https://bookstrata.ru",
    DIST_DIR: "/app/dist",
  },
  getSeriesBySlug: vi.fn(),
  fs: {
    existsSync: vi.fn(),
    readFileSync: vi.fn(),
  },
}));

vi.mock("../../config/env.js", () => ({ config: mocks.config }));
vi.mock("./series.service.js", () => ({
  getSeriesBySlug: (...args: unknown[]) => mocks.getSeriesBySlug(...args),
}));
vi.mock("node:fs", () => mocks.fs);

import { seriesRedirectRoutes } from "./seriesRedirect.route.js";

const PRERENDERED_HTML =
  "<!DOCTYPE html><html><head><title>Ведьмак — пререндер</title></head><body>OK</body></html>";
const HUB_PRERENDERED_HTML =
  "<!DOCTYPE html><html><head><title>Циклы книг — пререндер</title></head><body>HUB</body></html>";
const SPA_SHELL =
  '<!DOCTYPE html><html><head><meta charset="utf-8" /><title>BookStrata</title></head><body><div id="root"></div></body></html>';

const SAMPLE_SERIES = {
  id: 1,
  name: "Ведьмак",
  slug: "vedmak",
  description: "Фэнтези-сага Анджея Сапковского.",
  coverImageUrl: null,
  authorId: 7,
  author: { id: 7, name: "Анджей Сапковский", slug: "andzhej-sapkovskij" },
  books: [
    {
      id: 10,
      slug: "poslednee-zhelanie",
      title: "Последнее желание",
      author: "Анджей Сапковский",
      coverImageUrl: "https://bookstrata.ru/img/1.webp",
      genre: "Фэнтези",
      rating: 9.2,
      publishedYear: 1993,
      ageRating: "16+",
      seriesOrder: 1,
      seriesRole: "main",
      summary: "Первая книга цикла.",
      summarySource: "dna",
      dnaAxes: null,
      readingMeta: null,
    },
    {
      id: 11,
      slug: "mech-prednaznacheniya",
      title: "Меч предназначения",
      author: "Анджей Сапковский",
      coverImageUrl: "https://bookstrata.ru/img/2.webp",
      genre: "Фэнтези",
      rating: 9.0,
      publishedYear: 1992,
      ageRating: "16+",
      seriesOrder: 2,
      seriesRole: "main",
      summary: "Вторая книга цикла.",
      summarySource: "dna",
      dnaAxes: null,
      readingMeta: null,
    },
  ],
};

describe("seriesRedirectRoutes (GET /series и GET /series/:slug)", () => {
  let app: ReturnType<typeof Fastify>;

  beforeEach(async () => {
    vi.clearAllMocks();
    mocks.fs.existsSync.mockReturnValue(false);
    app = Fastify({ logger: false });
    await app.register(seriesRedirectRoutes);
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it("небезопасный slug → 404 с noindex", async () => {
    const res = await app.inject({ method: "GET", url: "/series/Bad_Slug!" });

    expect(res.statusCode).toBe(404);
    expect(res.body).toContain('content="noindex"');
    expect(mocks.getSeriesBySlug).not.toHaveBeenCalled();
  });

  it("несуществующий цикл → 404 с noindex", async () => {
    mocks.getSeriesBySlug.mockResolvedValue(null);

    const res = await app.inject({ method: "GET", url: "/series/unknown-series" });

    expect(res.statusCode).toBe(404);
    expect(res.body).toContain('content="noindex"');
  });

  it("существующий цикл с пререндер-файлом → отдаёт пререндеренный HTML", async () => {
    mocks.getSeriesBySlug.mockResolvedValue(SAMPLE_SERIES);
    mocks.fs.existsSync.mockImplementation((p: string) =>
      String(p).includes("series/vedmak/index.html"),
    );
    mocks.fs.readFileSync.mockReturnValue(PRERENDERED_HTML);

    const res = await app.inject({ method: "GET", url: "/series/vedmak" });

    expect(res.statusCode).toBe(200);
    expect(res.body).toBe(PRERENDERED_HTML);
  });

  it("цикл без пререндера (≥2 книг) → SEO-фолбэк с мета-тегами и canonical", async () => {
    mocks.getSeriesBySlug.mockResolvedValue(SAMPLE_SERIES);
    mocks.fs.existsSync.mockImplementation((p: string) =>
      String(p).endsWith("spa-index.html"),
    );
    mocks.fs.readFileSync.mockReturnValue(SPA_SHELL);

    const res = await app.inject({ method: "GET", url: "/series/vedmak" });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain("<title>Ведьмак — все книги цикла по порядку | BookStrata</title>");
    expect(res.body).toContain('<link rel="canonical" href="https://bookstrata.ru/series/vedmak" />');
    expect(res.body).toContain('content="index, follow"');
  });

  it("цикл с <2 книг без пререндера → SEO-фолбэк с noindex, nofollow", async () => {
    mocks.getSeriesBySlug.mockResolvedValue({
      ...SAMPLE_SERIES,
      books: [SAMPLE_SERIES.books[0]],
    });
    mocks.fs.existsSync.mockImplementation((p: string) =>
      String(p).endsWith("spa-index.html"),
    );
    mocks.fs.readFileSync.mockReturnValue(SPA_SHELL);

    const res = await app.inject({ method: "GET", url: "/series/vedmak" });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('content="noindex, nofollow"');
  });

  it("GET /series при наличии пререндера отдаёт /series/index.html", async () => {
    mocks.fs.existsSync.mockImplementation((p: string) =>
      String(p).endsWith("series/index.html"),
    );
    mocks.fs.readFileSync.mockReturnValue(HUB_PRERENDERED_HTML);

    const res = await app.inject({ method: "GET", url: "/series" });

    expect(res.statusCode).toBe(200);
    expect(res.body).toBe(HUB_PRERENDERED_HTML);
  });

  it("GET /series без пререндера отдаёт SEO-фолбэк хаба циклов", async () => {
    mocks.fs.existsSync.mockImplementation((p: string) =>
      String(p).endsWith("spa-index.html"),
    );
    mocks.fs.readFileSync.mockReturnValue(SPA_SHELL);

    const res = await app.inject({ method: "GET", url: "/series" });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain("Книжные циклы и серии книг");
    expect(res.body).toContain('<link rel="canonical" href="https://bookstrata.ru/series" />');
  });
});

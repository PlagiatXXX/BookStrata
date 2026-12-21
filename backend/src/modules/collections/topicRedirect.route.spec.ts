// backend/src/modules/collections/topicRedirect.route.spec.ts
// Публичный фолбэк /topics/:categoryId[/:tropeId] (nginx проксирует сюда,
// когда нет пререндер-файла):
//   - пререндер-файл есть → готовый HTML,
//   - у категории есть опубликованные коллекции → SEO-фолбэк (200),
//   - у тропы ≥6 книг тропы в жанре → SEO-фолбэк (200),
//   - нет коллекций / троп тонкий / небезопасный сегмент → 404 noindex.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import Fastify from "fastify";

const mocks = vi.hoisted(() => ({
  config: {
    CLIENT_URL: "https://bookstrata.ru",
    DIST_DIR: "/app/dist",
  },
  prisma: {
    collection: { findFirst: vi.fn() },
    book: { count: vi.fn() },
  },
  fs: {
    existsSync: vi.fn(),
    readFileSync: vi.fn(),
  },
}));

vi.mock("../../lib/prisma.js", () => ({ prisma: mocks.prisma }));
vi.mock("../../config/env.js", () => ({ config: mocks.config }));
vi.mock("node:fs", () => mocks.fs);

import { topicRedirectRoutes } from "./topicRedirect.route.js";

const PRERENDERED_HTML =
  "<!DOCTYPE html><html><head><title>Фэнтези — пререндер</title></head><body>OK</body></html>";
const SPA_SHELL =
  "<!DOCTYPE html><html><head><meta charset=\"utf-8\" /><title>BookStrata</title></head><body><div id=\"root\"></div></body></html>";

describe("GET /topics/:categoryId[/:tropeId] (публичный фолбэк)", () => {
  let app: ReturnType<typeof Fastify>;

  async function createApp() {
    const instance = Fastify({ logger: false });
    await instance.register(topicRedirectRoutes);
    await instance.ready();
    return instance;
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    mocks.fs.existsSync.mockReturnValue(false);
    app = await createApp();
  });

  afterEach(async () => {
    await app.close();
    vi.resetAllMocks();
  });

  it("категория с коллекциями без пререндера → SEO-фолбэк 200 с meta", async () => {
    mocks.prisma.collection.findFirst.mockResolvedValue({ id: 1 });
    mocks.fs.existsSync.mockImplementation((p: string) => String(p).endsWith("spa-index.html"));
    mocks.fs.readFileSync.mockReturnValue(SPA_SHELL);

    const res = await app.inject({ method: "GET", url: "/topics/fantasy" });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain("<title>Фэнтези — подборки книг | BookStrata</title>");
    expect(res.body).toContain('<link rel="canonical" href="https://bookstrata.ru/topics/fantasy" />');
    expect(res.body).toContain('name="robots" content="index, follow"');
  });

  it("категория без опубликованных коллекций → 404 noindex", async () => {
    mocks.prisma.collection.findFirst.mockResolvedValue(null);

    const res = await app.inject({ method: "GET", url: "/topics/military" });

    expect(res.statusCode).toBe(404);
    expect(res.body).toContain('name="robots" content="noindex"');
  });

  it("пререндер-файл категории → отдаёт готовый HTML без запроса в БД", async () => {
    mocks.fs.existsSync.mockImplementation((p: string) =>
      String(p).includes("topics/fantasy/index.html"),
    );
    mocks.fs.readFileSync.mockReturnValue(PRERENDERED_HTML);

    const res = await app.inject({ method: "GET", url: "/topics/fantasy" });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain("Фэнтези — пререндер");
    expect(mocks.prisma.collection.findFirst).not.toHaveBeenCalled();
  });

  it("тропа с ≥6 книгами в жанре → SEO-фолбэк 200", async () => {
    mocks.prisma.collection.findFirst.mockResolvedValue({ id: 1 });
    mocks.prisma.book.count.mockResolvedValue(6);
    mocks.fs.existsSync.mockImplementation((p: string) => String(p).endsWith("spa-index.html"));
    mocks.fs.readFileSync.mockReturnValue(SPA_SHELL);

    const res = await app.inject({ method: "GET", url: "/topics/romance/romantasy" });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain(
      '<link rel="canonical" href="https://bookstrata.ru/topics/romance/romantasy" />',
    );
  });

  it("тонкая тропа (<6 книг) → 404 noindex", async () => {
    mocks.prisma.collection.findFirst.mockResolvedValue({ id: 1 });
    mocks.prisma.book.count.mockResolvedValue(3);

    const res = await app.inject({ method: "GET", url: "/topics/romance/romantasy" });

    expect(res.statusCode).toBe(404);
    expect(res.body).toContain('name="robots" content="noindex"');
  });

  it("неизвестная тропа → 404 noindex", async () => {
    mocks.prisma.collection.findFirst.mockResolvedValue({ id: 1 });

    const res = await app.inject({ method: "GET", url: "/topics/romance/no-such-trope" });

    expect(res.statusCode).toBe(404);
  });

  it("небезопасный сегмент (path traversal) → 404", async () => {
    const res = await app.inject({ method: "GET", url: "/topics/..%2F..%2Fetc%2Fpasswd" });

    expect(res.statusCode).toBe(404);
    expect(mocks.prisma.collection.findFirst).not.toHaveBeenCalled();
  });
});

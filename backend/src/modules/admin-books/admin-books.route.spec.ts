// backend/src/modules/admin-books/admin-books.route.spec.ts
// Админка каталога книг (Фаза 7, seobook.md): доступ только admin,
// листинг с фильтрами, правка полей + slug с историей (BookSlugHistory),
// публикация через publishBook(), merge дублей, enrich из Google Books,
// топ по просмотрам, модерация комментариев.
import { assert, describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import Fastify from "fastify";
import { Prisma } from "@prisma/client";
import { config, setConfig } from "../../config/env.js";

const mocks = vi.hoisted(() => ({
  prisma: {
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
    book: {
      findMany: vi.fn(),
      count: vi.fn(),
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
    },
    bookSlugHistory: {
      create: vi.fn(),
      findUnique: vi.fn(),
      upsert: vi.fn(),
      delete: vi.fn(),
    },
    bookEditorialDraft: { upsert: vi.fn() },
    bookEditorSetting: { findUnique: vi.fn(), upsert: vi.fn() },
    analyticsEvent: { groupBy: vi.fn() },
    bookComment: { findMany: vi.fn(), count: vi.fn(), update: vi.fn(), delete: vi.fn() },
    user: { findMany: vi.fn() },
    bookPlacement: { findMany: vi.fn() },
  },
  publishBook: vi.fn(),
  searchBooks: vi.fn(),
  mergeGroup: vi.fn().mockResolvedValue({ affectedTierListIds: [] }),
  findOrCreate: vi.fn(),
  validateRemoteImageDimensions: vi.fn().mockResolvedValue(null),
  deleteIfOrphaned: vi.fn().mockResolvedValue(true),
  processAndUploadAnimatedCover: vi.fn(),
  getBookCharactersView: vi.fn().mockResolvedValue([]),
  replaceBookCharacters: vi.fn().mockResolvedValue([]),
  transferCharactersIfCanonEmpty: vi.fn().mockResolvedValue(undefined),
  generateBookOgFromUrl: vi.fn().mockResolvedValue(null),
  invalidateTrendingCache: vi.fn(),
}));

vi.mock("./video-processor.service.js", () => ({
  processAndUploadAnimatedCover: mocks.processAndUploadAnimatedCover,
  VideoProcessingError: class VideoProcessingError extends Error {
    constructor(message: string, public code = "VIDEO_PROCESSING_FAILED") {
      super(message);
      this.name = "VideoProcessingError";
    }
  },
}));

vi.mock("../../lib/prisma.js", () => ({ prisma: mocks.prisma }));
vi.mock("../../lib/storage/file-cleanup.js", async importOriginal => ({
  ...(await importOriginal<typeof import("../../lib/storage/file-cleanup.js")>()),
  deleteIfOrphaned: mocks.deleteIfOrphaned,
}));
vi.mock("../books/bookPublish.service.js", async original => ({
  ...await original<object>(),
  publishBookTx: (_tx: unknown, id: number, mode: string) => mocks.publishBook(id, mode),
}));
vi.mock("../books/books.service.js", () => ({ searchBooks: mocks.searchBooks }));
vi.mock("../books/trending.service.js", () => ({
  invalidateTrendingCache: mocks.invalidateTrendingCache,
}));
vi.mock("../books/bookDedupe.service.js", () => ({
  mergeGroup: mocks.mergeGroup,
  normalizeTitle: (t: string) => t.toLowerCase().trim().replace(/ё/g, "е").replace(/\s+/g, " "),
}));
vi.mock("../authors/authors.service.js", () => ({
  createAuthorService: () => ({ findOrCreate: mocks.findOrCreate }),
}));
vi.mock("../characters/characters.service.js", () => ({
  getBookCharactersView: mocks.getBookCharactersView,
  replaceBookCharacters: mocks.replaceBookCharacters,
  transferCharactersIfCanonEmpty: mocks.transferCharactersIfCanonEmpty,
}));
vi.mock("../../lib/validators.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/validators.js")>()),
  validateRemoteImageDimensions: mocks.validateRemoteImageDimensions,
}));
vi.mock("../../lib/og-image.js", () => ({
  generateBookOgFromUrl: mocks.generateBookOgFromUrl,
}));
vi.mock("../auth/auth.middleware.js", () => ({
  authMiddleware: vi.fn((request: any, _reply: any, done: any) => {
    const authHeader = request.headers.authorization;
    if (authHeader === "Bearer admin-token") {
      request.user = { userId: 1, username: "admin", role: "admin" };
    } else if (authHeader === "Bearer user-token") {
      request.user = { userId: 2, username: "user", role: "user" };
    } else if (authHeader === "Bearer moderator-token") {
      request.user = { userId: 3, username: "mod", role: "moderator" };
    }
    done();
  }),
}));
vi.mock("../../middleware/requireRole.js", () => ({
  requireRole: (...roles: string[]) => {
    return (request: any, reply: any, done: any) => {
      if (!request.user) reply.code(401).send({ error: { code: "unauthorized", message: "Требуется авторизация" } });
      else if (roles.includes(request.user?.role)) done();
      else reply.code(403).send({ error: { code: "forbidden", message: "Нет прав доступа" } });
    };
  },
}));

import { adminBooksRoutes } from "./admin-books.route.js";
import { createBookAdmin, getBookAdmin } from "./admin-books.service.js";

const bookRow = {
  id: 10,
  title: "Анна Каренина",
  author: "Лев Толстой",
  slug: "anna-karenina-lev-tolstoj",
  status: "published",
  genre: "Роман",
  tags: ["классика"],
  coverImageUrl: "/cover.jpg",
  rating: 9.1,
  likesCount: 5,
  publishedAt: new Date("2026-01-01"),
  updatedAt: new Date("2026-01-02"),
  mergedIntoId: null,
  source: "local",
  externalId: null,
  _count: { comments: 2 },
};

describe("Admin Books Routes", () => {
  let app: ReturnType<typeof Fastify>;
  const initialConfig = { NODE_ENV: config.NODE_ENV, BOOK_EDITORIAL_ENABLED: config.BOOK_EDITORIAL_ENABLED };

  async function createApp() {
    const instance = Fastify({ logger: false });
    await instance.register(adminBooksRoutes, { prefix: "/api/admin/books" });
    await instance.ready();
    return instance;
  }

  beforeEach(async () => {
    setConfig({ BOOK_EDITORIAL_ENABLED: false });
    mocks.prisma.bookEditorSetting.findUnique.mockResolvedValue(null);
    vi.clearAllMocks();
    mocks.prisma.$queryRaw.mockReset().mockResolvedValue([]);
    mocks.prisma.$transaction.mockReset();
    mocks.prisma.$transaction.mockImplementation((fn: (tx: typeof mocks.prisma) => Promise<unknown>) =>
      fn(mocks.prisma),
    );
    // Сбрасываем очереди mockResolvedValueOnce между тестами
    mocks.prisma.book.findUnique.mockReset();
    mocks.prisma.book.findUniqueOrThrow.mockReset();
    mocks.prisma.book.findFirst.mockReset();
    mocks.prisma.book.updateMany.mockReset().mockResolvedValue({ count: 1 });
    mocks.prisma.book.findMany.mockReset();
    mocks.prisma.book.update.mockReset();
    mocks.prisma.book.create.mockReset();
    mocks.prisma.book.count.mockReset();
    mocks.prisma.bookComment.findMany.mockReset();
    mocks.prisma.bookComment.update.mockReset();
    mocks.prisma.bookComment.delete.mockReset();
    mocks.prisma.bookComment.count.mockReset();
    mocks.prisma.analyticsEvent.groupBy.mockReset();
    mocks.prisma.bookSlugHistory.create.mockReset();
    mocks.prisma.bookSlugHistory.findUnique.mockReset();
    mocks.prisma.bookSlugHistory.findUnique.mockResolvedValue(null);
    mocks.prisma.bookSlugHistory.upsert.mockReset();
    mocks.prisma.bookSlugHistory.delete.mockReset();
    mocks.prisma.user.findMany.mockReset();
    mocks.prisma.user.findMany.mockResolvedValue([]);
    mocks.prisma.bookPlacement.findMany.mockReset();
    mocks.prisma.bookPlacement.findMany.mockResolvedValue([]);
    mocks.searchBooks.mockReset();
    mocks.mergeGroup.mockReset();
    mocks.mergeGroup.mockResolvedValue({ affectedTierListIds: [] });
    mocks.publishBook.mockReset();
    mocks.findOrCreate.mockReset();
    mocks.publishBook.mockImplementation(() => Promise.resolve({ id: 10, status: "published" }));
    mocks.findOrCreate.mockImplementation((name: string) => Promise.resolve({ id: 99, name }));
    mocks.getBookCharactersView.mockReset();
    mocks.getBookCharactersView.mockResolvedValue([]);
    mocks.replaceBookCharacters.mockReset();
    mocks.replaceBookCharacters.mockResolvedValue([]);
    mocks.transferCharactersIfCanonEmpty.mockReset();
    mocks.transferCharactersIfCanonEmpty.mockResolvedValue(undefined);
    // По умолчанию просмотров нет; top-views тесты переопределяют ниже
    mocks.prisma.analyticsEvent.groupBy.mockResolvedValue([]);
    app = await createApp();
  });

  afterEach(async () => {
    setConfig(initialConfig);
    await app.close();
    vi.resetAllMocks();
  });

  describe('общий режим редактора книг', () => {
    const url = '/api/admin/books/editorial-mode';
    const headers = { authorization: 'Bearer admin-token' };
    const settings = mocks.prisma.bookEditorSetting;
    const catalog = () => app.inject({ method: 'GET', url: '/api/admin/books', headers });

    beforeEach(() => {
      setConfig({ NODE_ENV: 'production', BOOK_EDITORIAL_ENABLED: undefined });
      mocks.prisma.book.findMany.mockResolvedValue([]);
      mocks.prisma.book.count.mockResolvedValue(0);
    });

    it.each([[undefined, 401], ['user-token', 403], ['moderator-token', 403]] as const)(
      'не разрешает менять режим без прав администратора: %s', async (token, status) => {
        const res = await app.inject({ method: 'PUT', url, payload: { enabled: true },
          headers: token ? { authorization: `Bearer ${token}` } : {} });
        expect(res.statusCode).toBe(status);
        expect(settings.upsert).not.toHaveBeenCalled();
      },
    );

    it.each([{}, { enabled: 'false' }, { enabled: 1 }, { enabled: true, bookId: 10 }])(
      'отклоняет невалидную настройку %j', async body => {
        const res = await app.inject({ method: 'PUT', url, headers, payload: body });
        expect(res.statusCode).toBe(400);
        expect(settings.upsert).not.toHaveBeenCalled();
      },
    );

    it.each([true, false])('сохраняет %s как общую настройку, не изменяя книги и черновики', async enabled => {
      settings.upsert.mockResolvedValue({ id: 1, enabled });
      const res = await app.inject({ method: 'PUT', url, headers, payload: { enabled } });
      expect(res.statusCode).toBe(200);
      expect(res.headers['cache-control']).toBe('private, no-store');
      expect(res.json().data).toEqual({ editorialEnabled: enabled, editorialLocked: false });
      expect(settings.upsert).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 1 }, create: { id: 1, enabled }, update: { enabled },
      }));
      expect(mocks.prisma.book.update).not.toHaveBeenCalled();
      expect(mocks.prisma.bookEditorialDraft.upsert).not.toHaveBeenCalled();
    });

    it('проверяет сохранённый режим при каждом запросе, включая запись из старых вкладок', async () => {
      expect((await catalog()).json().data).toMatchObject({ editorialEnabled: false, editorialLocked: false });
      settings.findUnique.mockResolvedValue({ enabled: true });
      expect((await catalog()).json().data).toMatchObject({ editorialEnabled: true, editorialLocked: false });
      const publish = '/api/admin/books/10/publish';
      const legacy = await app.inject({ method: 'POST', url: publish, headers });
      expect(legacy.statusCode).toBe(409);
      setConfig({ NODE_ENV: 'development' });
      settings.findUnique.mockResolvedValue({ enabled: false });
      expect((await catalog()).json().data).toMatchObject({ editorialEnabled: false, editorialLocked: false });
      const draft = await app.inject({ method: 'PUT', url: '/api/admin/books/10/editorial-draft', headers, payload: {} });
      const editorial = await app.inject({ method: 'POST', url: publish, headers, payload: {} });
      expect([draft.statusCode, editorial.statusCode]).toEqual([503, 503]);
      expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
      expect(settings.upsert).not.toHaveBeenCalled();
    });

    it.each([true, false])('режим сервера %s имеет приоритет, галочка заблокирована', async forced => {
      setConfig({ BOOK_EDITORIAL_ENABLED: forced });
      settings.findUnique.mockResolvedValue({ enabled: !forced });
      expect((await catalog()).json().data).toMatchObject({ editorialEnabled: forced, editorialLocked: true });
      const res = await app.inject({ method: 'PUT', url, headers, payload: { enabled: !forced } });
      expect(res.statusCode).toBe(409);
      expect(res.json().error.code).toBe('conflict');
      expect(settings.upsert).not.toHaveBeenCalled();
    });

    it('не разрешает запись из старой формы при ошибке чтения режима', async () => {
      settings.findUnique.mockRejectedValue(new Error('Ошибка чтения настройки'));
      const res = await app.inject({ method: 'PATCH', url: '/api/admin/books/10', headers, payload: { title: 'Книга' } });
      expect(res.statusCode).toBe(500);
      expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
      expect(mocks.prisma.book.update).not.toHaveBeenCalled();
    });
  });

  describe("редакторский черновик", () => {
    beforeEach(() => setConfig({ BOOK_EDITORIAL_ENABLED: true }));
    const url = "/api/admin/books/10/editorial-draft";
    const headers = { authorization: "Bearer admin-token" };
    const current = { mergedIntoId: null, editorialDraft: null, editorialPublications: [] };
    const payload = {
      schemaVersion: 1, book: { title: "" }, cover: {},
      progress: {
        passport: "in_progress", guide: "pending", dna: "pending", chain: "pending",
        insights: "pending", characters: "pending", review: "pending",
      },
    };

    describe('включение редактора', () => {
      it('включение останавливает запись старой вкладки до проверки полей и поиска дублей', async () => {
        for (const [method, suffix, body] of [
          ['PATCH', '', { title: 'Строка' }], ['PUT', '/characters', { items: [] }],
          ['POST', '/publish', undefined], ['POST', '/enrich', undefined], ['POST', '/merge', { targetId: 11 }],
        ] as const) {
          const res = await app.inject({ method, url: '/api/admin/books/10' + suffix, headers, payload: body });
          expect(res.statusCode, `${method} ${suffix}`).toBe(409);
          expect(res.json().error.code).toBe('conflict');
        }
        expect(mocks.prisma.book.findUnique).not.toHaveBeenCalled();
      });

      it.each([
        ['production', undefined, false], ['development', undefined, true],
        ['production', true, true], ['development', false, false],
      ] as const)('каталог сообщает режим %s с настройкой %s', async (NODE_ENV, BOOK_EDITORIAL_ENABLED, enabled) => {
        setConfig({ NODE_ENV, BOOK_EDITORIAL_ENABLED });
        mocks.prisma.book.findMany.mockResolvedValue([]);
        mocks.prisma.book.count.mockResolvedValue(0);
        const res = await app.inject({ method: 'GET', url: '/api/admin/books', headers });
        expect(res.statusCode).toBe(200);
        expect(res.json().data).toMatchObject({ items: [], total: 0, editorialEnabled: enabled });
      });

      it('отключение блокирует прямую ссылку и запись из открытой вкладки до обращения к БД', async () => {
        setConfig({ BOOK_EDITORIAL_ENABLED: false });
        const input = { expectedVersion: 1, payload };
        const responses = [
          await app.inject({ method: 'GET', url, headers }),
          await app.inject({ method: 'PUT', url, headers, payload: input }),
          await app.inject({ method: 'POST', url: '/api/admin/books/10/publish', headers, payload: input }),
        ];
        for (const res of responses) {
          expect(res.statusCode).toBe(503);
          expect(res.json().error.code).toBe('service_unavailable');
          expect(res.headers['cache-control']).toBe('private, no-store');
        }
        expect(mocks.prisma.book.findUnique).not.toHaveBeenCalled();
        expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
      });

      it('отключение не разрешает старые PATCH и публикацию поверх сохранённой редакции', async () => {
        setConfig({ BOOK_EDITORIAL_ENABLED: false });
        mocks.prisma.book.findUnique.mockResolvedValue({ ...bookRow, editorialPublications: [{ version: 2 }] });
        const edit = await app.inject({ method: 'PATCH', url: '/api/admin/books/10', headers, payload: { title: 'Изменения' } });
        const publish = await app.inject({ method: 'POST', url: '/api/admin/books/10/publish', headers });
        expect([edit.statusCode, publish.statusCode]).toEqual([409, 409]);
        expect(mocks.prisma.book.update).not.toHaveBeenCalled();
      });

      it('при создании сообщает актуальный режим редактора', async () => {
        mocks.prisma.book.create.mockResolvedValue({ id: 10 });
        mocks.prisma.book.findUniqueOrThrow.mockResolvedValue(bookRow);
        const res = await app.inject({ method: 'POST', url: '/api/admin/books', headers, payload: {} });
        expect(res.statusCode).toBe(201);
        expect(res.json().data).toMatchObject({ id: 10, editorialEnabled: true });
      });

      it('после отката проверяет защиту внутри транзакции снятия с публикации', async () => {
        setConfig({ BOOK_EDITORIAL_ENABLED: false });
        mocks.prisma.$queryRaw.mockResolvedValue([{ id: 10 }]);
        mocks.prisma.book.findUnique.mockResolvedValue(bookRow);
        const res = await app.inject({ method: 'POST', url: '/api/admin/books/10/unpublish', headers });
        expect(res.statusCode).toBe(409);
        expect(mocks.prisma.book.update).not.toHaveBeenCalled();
      });
    });

    it('ошибка адреса возвращается до обращения к базе, без требований проверки №7', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/admin/books/10/publish', headers,
        payload: { expectedVersion: 1, payload } });
      expect(res.statusCode).toBe(422);
      expect(res.json().error.message).toMatch(/адрес/i);
      expect(res.json().error.message).not.toMatch(/проверка|№7/i);
      expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
    });

    it('не разрешает модератору публиковать книгу с подтверждением администратора', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/admin/books/10/publish', headers: { authorization: 'Bearer moderator-token' },
        payload: { expectedVersion: 1, payload, confirmation: { token: 'a'.repeat(64), duplicates: [] } } });
      expect(res.statusCode).toBe(403);
      expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
    });

    it('не позволяет подменить редактора в теле публикации', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/admin/books/10/publish', headers,
        payload: { expectedVersion: 1, payload, editorId: 5 } });
      expect(res.statusCode).toBe(400);
    });

    it('PATCH повторно проверяет появление черновика после блокировки строки', async () => {
      setConfig({ BOOK_EDITORIAL_ENABLED: false });
      mocks.prisma.book.findUnique.mockResolvedValueOnce(bookRow);
      mocks.prisma.$queryRaw.mockResolvedValueOnce([{ id: 10 }]).mockResolvedValueOnce([{ id: 10 }]);
      const res = await app.inject({ method: 'PATCH', url: '/api/admin/books/10', headers, payload: { title: 'Старая правка' } });
      expect(res.statusCode).toBe(409);
      expect(mocks.prisma.book.update).not.toHaveBeenCalled();
    });

    it.each(['PATCH', 'PUT', 'POST'] as const)('прежняя запись %s не обходит редакторский черновик', async method => {
      setConfig({ BOOK_EDITORIAL_ENABLED: false });
      mocks.prisma.book.findUnique.mockResolvedValue({ ...bookRow, editorialDraft: { version: 3 } });
      const res = await app.inject({ method, url: '/api/admin/books/10' + (method === 'PUT' ? '/characters' : method === 'POST' ? '/publish' : ''),
        headers, payload: method === 'PATCH' ? { title: 'Правка' } : method === 'PUT' ? { items: [] } : undefined });
      expect(res.statusCode).toBe(409);
      expect(mocks.prisma.book.update).not.toHaveBeenCalled();
      expect(mocks.replaceBookCharacters).not.toHaveBeenCalled();
    });

    it.each(["GET", "PUT"] as const)("%s закрыт для гостя, читателя и модератора", async method => {
      for (const [authorization, status] of [[undefined, 401], ["Bearer user-token", 403], ["Bearer moderator-token", 403]] as const) {
        const res = await app.inject({ method, url, headers: authorization ? { authorization } : {} });
        expect(res.statusCode).toBe(status);
      }
      expect(mocks.prisma.book.findUnique).not.toHaveBeenCalled();
      expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
    });

    it("GET из текущей книги ничего не сохраняет и не разрешает кэширование", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce(current).mockResolvedValueOnce(bookRow);
      const res = await app.inject({ method: "GET", url, headers });
      expect(res.statusCode).toBe(200);
      expect(res.headers["cache-control"]).toContain("no-store");
      expect(res.json().data).toMatchObject({ bookId: 10, version: expect.stringMatching(/^catalog:/), payload: { book: { title: "Анна Каренина" } } });
      expect(mocks.prisma.bookEditorialDraft.upsert).not.toHaveBeenCalled();
    });

    it("PUT передаёт автора из авторизации и возвращает сохранённую версию", async () => {
      mocks.prisma.$queryRaw.mockResolvedValue([{ id: 10 }]);
      mocks.prisma.book.findUnique.mockResolvedValueOnce(current).mockResolvedValueOnce(bookRow)
        .mockResolvedValueOnce(current).mockResolvedValueOnce(bookRow);
      const opened = await app.inject({ method: "GET", url, headers });
      mocks.prisma.bookEditorialDraft.upsert.mockImplementation(({ create }) => ({ ...create, updatedAt: new Date() }));
      const res = await app.inject({ method: "PUT", url, headers, payload: { expectedVersion: opened.json().data.version, payload } });
      expect(res.statusCode).toBe(200);
      expect(res.json().data).toMatchObject({ bookId: 10, version: 1, updatedById: 1, payload });
      expect(mocks.prisma.book.update).not.toHaveBeenCalled();
      expect(mocks.replaceBookCharacters).not.toHaveBeenCalled();
    });

    it.each([
      { expectedVersion: 1, payload, updatedById: 9 },
      { expectedVersion: 0, payload },
      { expectedVersion: -1, payload },
      { expectedVersion: "0", payload },
      { expectedVersion: 1, payload: { ...payload, status: "published" } },
      { expectedVersion: 1, payload: { ...payload, book: { likesCount: 5 } } },
      { expectedVersion: 1, payload: { ...payload, cover: { coverImageUrl: "data:image/png;base64,aaa" } } },
    ])("PUT отклоняет подмену и неверный формат %#", async body => {
      const res = await app.inject({ method: "PUT", url, headers, payload: body });
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe("validation_error");
      expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
    });

    it("возвращает 400 для неверного идентификатора, 404 для отсутствующей книги", async () => {
      mocks.prisma.book.findUnique.mockResolvedValue(null);
      for (const method of ["GET", "PUT"] as const) {
        const res = await app.inject({ method, url: url.replace("/10/", "/0/"), headers });
        expect(res.statusCode).toBe(400);
      }
      const missing = await app.inject({ method: "GET", url, headers });
      expect(missing.statusCode).toBe(404);
      expect(missing.json().error.code).toBe("book_not_found");
    });

    it("PUT возвращает 409 без содержимого чужой правки", async () => {
      mocks.prisma.$queryRaw.mockResolvedValue([{ id: 10 }]);
      mocks.prisma.book.findUnique.mockResolvedValue({ ...current, editorialDraft: { version: 7 } });
      const res = await app.inject({ method: "PUT", url, headers, payload: { expectedVersion: 6, payload } });
      expect(res.statusCode).toBe(409);
      expect(res.json().error).toMatchObject({ code: "conflict", details: { currentVersion: 7 } });
      expect(mocks.prisma.bookEditorialDraft.upsert).not.toHaveBeenCalled();
    });
  });

  describe("доступ", () => {
    it("без токена → 401", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin/books",
      });
      expect(res.statusCode).toBe(401);
    });

    it("обычный пользователь → 403", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin/books",
        headers: { authorization: "Bearer user-token" },
      });
      expect(res.statusCode).toBe(403);
    });

    it("admin → 200", async () => {
      mocks.prisma.book.findMany.mockResolvedValue([bookRow]);
      mocks.prisma.book.count.mockResolvedValue(1);
      const res = await app.inject({
        method: "GET",
        url: "/api/admin/books",
        headers: { authorization: "Bearer admin-token" },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json().data.items).toHaveLength(1);
      expect(res.json().data.total).toBe(1);
    });
  });

  describe("листинг и фильтры", () => {
    it("q → поиск по title/author через raw с релевантной сортировкой", async () => {
      mocks.prisma.$queryRaw.mockResolvedValue([]);
      mocks.prisma.book.count.mockResolvedValue(0);

      await app.inject({
        method: "GET",
        url: "/api/admin/books?q=толстой&status=published",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(mocks.prisma.$queryRaw).toHaveBeenCalled();
      // Первый вызов — count (raw), второй — выдача
      const calls = mocks.prisma.$queryRaw.mock.calls;
      assert.isDefined(calls[0]);
      assert.isDefined(calls[1]);
      const countCall = calls[0][0] as { strings: string[]; values: unknown[] };
      const countSql = countCall.strings.join("$");
      // enum-колонка status сравнивается через ::text — иначе Postgres падает
      // с «operator does not exist: BookCatalogStatus = text»
      // Prisma.Sql: { strings, values } — восстанавливаем текст запроса
      expect(countSql).toContain("SELECT COUNT(*)::int AS count");
      expect(countSql).toContain("b.status::text = $");
      expect(countSql).toContain('b."mergedIntoId" IS NULL');
      const itemsCall = calls[1][0] as { strings: string[] };
      const sql = itemsCall.strings.join("$");
      // колонки с @map (snake_case) — иначе Postgres: column does not exist
      expect(sql).toContain('b."updated_at"');
      expect(sql).not.toContain('b."updatedAt"');
      expect(sql).toContain("b.cover_image_url");
      expect(sql).toContain('b."mergedIntoId" IS NULL');
      expect(mocks.prisma.book.findMany).not.toHaveBeenCalled();
      // count считается тем же raw-запросом (без replace Prisma contains
      // не находит «Четвёртое крыло» по «четвертое» — total разошёлся бы)
      expect(mocks.prisma.book.count).not.toHaveBeenCalled();
    });

    it("q с «ё» → нормализация ё→е в SQL и values (Четвёртое/Четвертое крыло)", async () => {
      mocks.prisma.$queryRaw.mockResolvedValue([]);
      mocks.prisma.book.count.mockResolvedValue(0);

      await app.inject({
        method: "GET",
        url: `/api/admin/books?q=${encodeURIComponent("четвёртое крыло")}`,
        headers: { authorization: "Bearer admin-token" },
      });

      const firstCall = mocks.prisma.$queryRaw.mock.calls[0];
      assert.isDefined(firstCall);
      const call = firstCall[0] as {
        strings: string[];
        values: unknown[];
      };
      const sql = call.strings.join("$");
      // Поиск нормализует ё→е в колонке, иначе «Четвёртое крыло» не находит
      // «Четвертое крыло» (и наоборот): Postgres LIKE не считает их одной буквой
      expect(sql).toContain("replace(b.title, 'ё', 'е')");
      // Значение запроса тоже нормализовано (без ё)
      expect(call.values).toContain("%четвертое крыло%");
    });

    it("q → маппит raw-строки в items с _count", async () => {
      const row = {
        id: 10,
        title: "Война и мир",
        author: null,
        slug: "vojna-i-mir",
        status: "published",
        genre: "Роман",
        tags: ["классика"],
        cover_image_url: "/cover.jpg",
        rating: 9.1,
        likesCount: 5,
        publishedAt: new Date("2026-01-01"),
        updatedAt: new Date("2026-01-02"),
        mergedIntoId: null,
        source: "local",
        externalId: null,
        comments: 2,
        placements: 3,
        statuses: 5,
      };
      mocks.prisma.$queryRaw
        .mockResolvedValueOnce([{ count: 1 }]) // count — тоже raw (нормализация ё→е)
        .mockResolvedValueOnce([row]);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/books?q=война",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data.items).toEqual([
        expect.objectContaining({
          id: 10,
          title: "Война и мир",
          coverImageUrl: "/cover.jpg",
          author: null,
          _count: { comments: 2, placements: 3, statuses: 5 },
        }),
      ]);
      expect(res.json().data.total).toBe(1);
    });

    it("q → draft-книга с владельцем и тир-листами (единый каталог, 19.08)", async () => {
      mocks.prisma.$queryRaw.mockResolvedValue([
        {
          id: 10,
          title: "Моя книга",
          author: "Я",
          slug: null,
          status: "draft",
          genre: null,
          tags: [],
          cover_image_url: "/cover.jpg",
          rating: null,
          likesCount: 0,
          publishedAt: null,
          updatedAt: new Date("2026-01-02"),
          mergedIntoId: null,
          source: null,
          externalId: null,
          user_id: 7,
          comments: 0,
          placements: 3,
        },
      ]);
      mocks.prisma.book.count.mockResolvedValue(1);
      mocks.prisma.user.findMany.mockResolvedValue([{ id: 7, username: "reader" }]);
      mocks.prisma.bookPlacement.findMany.mockResolvedValue([
        { bookId: 10, tierList: { title: "Классика" } },
        { bookId: 10, tierList: { title: "На лето" } },
      ]);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/books?q=моя",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data.items[0]).toEqual(
        expect.objectContaining({
          id: 10,
          ownerUsername: "reader",
          tierListNames: ["Классика", "На лето"],
        }),
      );
    });

    it("поиск duplicatesOnly=true учитывает только архив в выдаче и счётчике", async () => {
      mocks.prisma.$queryRaw.mockResolvedValue([]);
      const res = await app.inject({
        method: "GET", url: "/api/admin/books?q=роман&duplicatesOnly=true",
        headers: { authorization: "Bearer admin-token" },
      });
      expect(res.statusCode).toBe(200);
      expect(mocks.prisma.$queryRaw).toHaveBeenCalledTimes(2);
      for (const [query] of mocks.prisma.$queryRaw.mock.calls) {
        expect(query.strings.join("$")).toContain('b."mergedIntoId" IS NOT NULL');
      }
    });

    it("duplicatesOnly=true → только поглощённые книги", async () => {
      mocks.prisma.book.findMany.mockResolvedValue([]);
      mocks.prisma.book.count.mockResolvedValue(0);

      await app.inject({
        method: "GET",
        url: "/api/admin/books?duplicatesOnly=true",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(mocks.prisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { mergedIntoId: { not: null } } }),
      );
    });

    it("origin=tier-list → личные книги (userId) + книги с вхождениями в тир-листы", async () => {
      mocks.prisma.book.findMany.mockResolvedValue([]);
      mocks.prisma.book.count.mockResolvedValue(0);

      await app.inject({
        method: "GET",
        url: "/api/admin/books?origin=tier-list",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(mocks.prisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            mergedIntoId: null,
            OR: [
              { userId: { not: null } },
              { placements: { some: {} } },
            ],
          },
        }),
      );
    });

    it("origin=catalog → каталоговые книги без userId и вхождений", async () => {
      mocks.prisma.book.findMany.mockResolvedValue([]);
      mocks.prisma.book.count.mockResolvedValue(0);

      await app.inject({
        method: "GET",
        url: "/api/admin/books?origin=catalog",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(mocks.prisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { placements: { none: {} }, userId: null, mergedIntoId: null },
        }),
      );
    });

    it("неизвестный origin игнорируется (все книги)", async () => {
      mocks.prisma.book.findMany.mockResolvedValue([]);
      mocks.prisma.book.count.mockResolvedValue(0);

      await app.inject({
        method: "GET",
        url: "/api/admin/books?origin=foo",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(mocks.prisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { mergedIntoId: null } }),
      );
    });

    it("authorId → фильтр по Book.authorId в where (листинг и count)", async () => {
      mocks.prisma.book.findMany.mockResolvedValue([]);
      mocks.prisma.book.count.mockResolvedValue(0);

      await app.inject({
        method: "GET",
        url: "/api/admin/books?authorId=7",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(mocks.prisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { authorId: 7, mergedIntoId: null } }),
      );
      expect(mocks.prisma.book.count).toHaveBeenCalledWith({
        where: { authorId: 7, mergedIntoId: null },
      });
    });

    it("authorId=abc → нечисловое значение игнорируется (where без authorId)", async () => {
      mocks.prisma.book.findMany.mockResolvedValue([]);
      mocks.prisma.book.count.mockResolvedValue(0);

      await app.inject({
        method: "GET",
        url: "/api/admin/books?authorId=abc",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(mocks.prisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { mergedIntoId: null } }),
      );
    });

    it("authorId=2.5 → дробное значение игнорируется (where без authorId)", async () => {
      mocks.prisma.book.findMany.mockResolvedValue([]);
      mocks.prisma.book.count.mockResolvedValue(0);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/books?authorId=2.5",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.prisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { mergedIntoId: null } }),
      );
    });

    it("authorId → pullQuote из первого блока format_quote лонгрида, кавычки обрезаются", async () => {
      mocks.prisma.book.findMany
        .mockResolvedValueOnce([bookRow])
        .mockResolvedValueOnce([
          {
            id: 10,
            contextChain: [
              { icon: "movie", title: "Экранизация", text: "Факт о кино" },
              { icon: "format_quote", title: "", text: "«Первая цитата»" },
              { icon: "format_quote", title: "", text: "«Вторая цитата»" },
            ],
          },
        ]);
      mocks.prisma.book.count.mockResolvedValue(1);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/books?authorId=7",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(200);
      // Кавычки срезаются: на странице автора они добавляются CSS-псевдоэлементами
      expect(res.json().data.items[0].pullQuote).toBe("Первая цитата");
    });

    it("extractPullQuote: срезает разные парные кавычки, непарные не трогает", async () => {
      const { extractPullQuote } = await import("./admin-books.service.js");

      expect(extractPullQuote([{ icon: "format_quote", text: "«Цитата»" }])).toBe("Цитата");
      expect(extractPullQuote([{ icon: "format_quote", text: '"Цитата"' }])).toBe("Цитата");
      expect(extractPullQuote([{ icon: "format_quote", text: "“Цитата”" }])).toBe("Цитата");
      expect(extractPullQuote([{ icon: "format_quote", text: "„Цитата“" }])).toBe("Цитата");
      expect(extractPullQuote([{ icon: "format_quote", text: "‘Цитата’" }])).toBe("Цитата");
      // Непарные кавычки — не трогаем
      expect(extractPullQuote([{ icon: "format_quote", text: "«Цитата" }])).toBe("«Цитата");
      expect(extractPullQuote([{ icon: "format_quote", text: "Цитата»" }])).toBe("Цитата»");
      // Цитата из одного символа-кавычки
      expect(extractPullQuote([{ icon: "format_quote", text: "«" }])).toBe("«");
    });

    it("extractPullQuote: точка или пробел после закрывающей кавычки не мешает обрезке", async () => {
      const { extractPullQuote } = await import("./admin-books.service.js");

      expect(extractPullQuote([{ icon: "format_quote", text: "«Цитата»." }])).toBe("Цитата.");
      expect(extractPullQuote([{ icon: "format_quote", text: "«Цитата» . " }])).toBe("Цитата.");
      expect(extractPullQuote([{ icon: "format_quote", text: '"Цитата". ' }])).toBe("Цитата.");
      expect(extractPullQuote([{ icon: "format_quote", text: "«Цитата»…" }])).toBe("Цитата…");
      // Внутренние кавычки не ломают обрезку внешних
      expect(extractPullQuote([{ icon: "format_quote", text: "«Цитата «внутри» хвост»." }])).toBe("Цитата «внутри» хвост.");
    });

    it("authorId → битые блоки лонгрида пропускаются, цитат нет — pullQuote null", async () => {
      mocks.prisma.book.findMany
        .mockResolvedValueOnce([bookRow])
        .mockResolvedValueOnce([
          {
            id: 10,
            contextChain: [
              { icon: "format_quote", title: "", text: "   " },
              "мусор вместо блока",
              { icon: "movie", text: "не цитата" },
            ],
          },
        ]);
      mocks.prisma.book.count.mockResolvedValue(1);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/books?authorId=7",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data.items[0].pullQuote).toBeNull();
    });

    it("без authorId → pullQuote не запрашивается и не отдаётся", async () => {
      mocks.prisma.book.findMany.mockResolvedValue([bookRow]);
      mocks.prisma.book.count.mockResolvedValue(1);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/books",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.prisma.book.findMany).toHaveBeenCalledTimes(1);
      expect(res.json().data.items[0].pullQuote).toBeUndefined();
    });

    it("q + authorId → фильтр и в raw-поиске (и count, и выдача)", async () => {
      mocks.prisma.$queryRaw.mockResolvedValue([]);
      mocks.prisma.book.count.mockResolvedValue(0);

      await app.inject({
        method: "GET",
        url: "/api/admin/books?q=война&authorId=7",
        headers: { authorization: "Bearer admin-token" },
      });

      const calls = mocks.prisma.$queryRaw.mock.calls;
      assert.isDefined(calls[0]);
      assert.isDefined(calls[1]);
      const countSql = (calls[0][0] as { strings: string[] }).strings.join("$");
      const itemsSql = (calls[1][0] as { strings: string[] }).strings.join("$");
      expect(countSql).toContain('b."authorId" = $');
      expect(itemsSql).toContain('b."authorId" = $');
      expect(mocks.prisma.book.findMany).not.toHaveBeenCalled();
    });

    it("views — просмотры из AnalyticsEvent, привязанные по slug", async () => {
      mocks.prisma.book.findMany.mockResolvedValue([bookRow]);
      mocks.prisma.book.count.mockResolvedValue(1);
      mocks.prisma.analyticsEvent.groupBy.mockResolvedValue([
        { url: "https://bookstrata.ru/books/anna-karenina-lev-tolstoj", _count: { url: 9 } },
        { url: "/books/anna-karenina-lev-tolstoj", _count: { url: 3 } },
      ]);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/books",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data.items[0].views).toBe(12);
      expect(mocks.prisma.analyticsEvent.groupBy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { event: "page_view", url: { contains: "/books/" } },
        }),
      );
    });
  });

  it('по прямой ссылке возвращает признак защищённой книги без данных черновика', async () => {
    mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, editorialDraft: { version: 3 }, editorialPublications: [] });
    const res = await app.inject({ method: 'GET', url: '/api/admin/books/10', headers: { authorization: 'Bearer admin-token' } });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.editorialProtected).toBe(true);
    expect(res.json().data).not.toHaveProperty('editorialDraft');
    expect(res.json().data).not.toHaveProperty('editorialPublications');
  });

  describe("PATCH /:id — правка полей и slug", () => {
    it("сброс isTrending инвалидирует кэш трендов", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 } as any);
      mocks.prisma.book.update.mockResolvedValueOnce({ ...bookRow, isTrending: false } as any);

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { isTrending: false },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.invalidateTrendingCache).toHaveBeenCalledTimes(1);
    });

    it("сохраняет количество страниц книги", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 } as any);
      mocks.prisma.book.update.mockResolvedValueOnce({
        ...bookRow,
        pageCount: 512,
      } as any);

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { pageCount: 512 },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.prisma.book.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ pageCount: 512 }),
        }),
      );
    });

    it.each([0, -1, 1.5])(
      "отклоняет нецелое или неположительное количество страниц: %s",
      async (pageCount) => {
        mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 } as any);

        const res = await app.inject({
          method: "PATCH",
          url: "/api/admin/books/10",
          headers: { authorization: "Bearer admin-token" },
          payload: { pageCount },
        });

        expect(res.statusCode).toBe(400);
        expect(mocks.prisma.book.update).not.toHaveBeenCalled();
      },
    );

    it("смена slug у published → oldSlug пишется в BookSlugHistory (upsert)", async () => {
      mocks.prisma.book.findUnique
        .mockResolvedValueOnce({ ...bookRow, id: 10 }) // текущая книга
        .mockResolvedValueOnce(null); // slug свободен
      mocks.prisma.book.update.mockResolvedValue({ ...bookRow, slug: "anna-karenina-2" });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { slug: "anna-karenina-2" },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.prisma.bookSlugHistory.upsert).toHaveBeenCalledWith({
        where: { oldSlug: "anna-karenina-lev-tolstoj" },
        create: { oldSlug: "anna-karenina-lev-tolstoj", bookId: 10 },
        update: { bookId: 10 },
      });
    });

    it("новый slug занят в BookSlugHistory другой книгой → 409", async () => {
      mocks.prisma.book.findUnique
        .mockResolvedValueOnce({ ...bookRow, id: 10 })
        .mockResolvedValueOnce(null); // в Book свободен
      mocks.prisma.bookSlugHistory.findUnique.mockResolvedValueOnce({
        id: 42,
        oldSlug: "staryj-slug-drugoj",
        bookId: 99,
      });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { slug: "staryj-slug-drugoj" },
      });

      expect(res.statusCode).toBe(409);
      expect(mocks.prisma.book.update).not.toHaveBeenCalled();
    });

    it("возврат собственного старого slug (A -> B -> A) удаляет oldSlug из истории и пишет текущий", async () => {
      mocks.prisma.book.findUnique
        .mockResolvedValueOnce({ ...bookRow, id: 10, slug: "anna-karenina-2" })
        .mockResolvedValueOnce(null);
      mocks.prisma.bookSlugHistory.findUnique.mockResolvedValueOnce({
        id: 7,
        oldSlug: "anna-karenina-lev-tolstoj",
        bookId: 10,
      });
      mocks.prisma.book.update.mockResolvedValue({ ...bookRow, slug: "anna-karenina-lev-tolstoj" });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { slug: "anna-karenina-lev-tolstoj" },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.prisma.bookSlugHistory.delete).toHaveBeenCalledWith({
        where: { oldSlug: "anna-karenina-lev-tolstoj" },
      });
      expect(mocks.prisma.bookSlugHistory.upsert).toHaveBeenCalledWith({
        where: { oldSlug: "anna-karenina-2" },
        create: { oldSlug: "anna-karenina-2", bookId: 10 },
        update: { bookId: 10 },
      });
    });

    it("смена только регистра того же slug не пишет историю", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });
      mocks.prisma.book.update.mockResolvedValue({ ...bookRow });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { slug: "Anna-Karenina-Lev-Tolstoj" },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.prisma.bookSlugHistory.upsert).not.toHaveBeenCalled();
      expect(mocks.prisma.bookSlugHistory.create).not.toHaveBeenCalled();
    });

    it("у draft-книги смена slug НЕ пишет историю", async () => {
      mocks.prisma.book.findUnique
        .mockResolvedValueOnce({ ...bookRow, id: 10, status: "draft" })
        .mockResolvedValueOnce(null);
      mocks.prisma.book.update.mockResolvedValue({ ...bookRow, slug: "anna-draft" });

      await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { slug: "anna-draft" },
      });

      expect(mocks.prisma.bookSlugHistory.upsert).not.toHaveBeenCalled();
      expect(mocks.prisma.bookSlugHistory.create).not.toHaveBeenCalled();
    });

    it("занятый slug → 409", async () => {
      mocks.prisma.book.findUnique
        .mockResolvedValueOnce({ ...bookRow, id: 10 })
        .mockResolvedValueOnce({ id: 77, slug: "drugoj-zanyat" });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { slug: "drugoj-zanyat" },
      });

      expect(res.statusCode).toBe(409);
    });

    it("невалидный slug (кириллица/пробелы) → 400", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { slug: "анна каренина" },
      });

      expect(res.statusCode).toBe(400);
    });

    it("contextChain сохраняется как JSON", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });
      mocks.prisma.book.update.mockResolvedValue({ ...bookRow });

      await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { contextChain: [{ icon: "menu_book", title: "Экранизации", text: "Текст" }] },
      });

      expect(mocks.prisma.book.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            contextChain: [{ icon: "menu_book", title: "Экранизации", text: "Текст" }],
          }),
        }),
      );
    });

    it("заключение ревью сохраняется вместе с датой проверки", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });
      mocks.prisma.book.update.mockResolvedValue({ ...bookRow });

      await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { contextReviewConclusion: "ready" },
      });

      expect(mocks.prisma.book.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            contextReviewConclusion: "ready",
            contextReviewedAt: expect.any(Date),
          }),
        }),
      );
    });

    it("заключение ревью: null снимает отметку, неизвестное значение → 400", async () => {
      mocks.prisma.book.findUnique.mockResolvedValue({ ...bookRow, id: 10 });
      mocks.prisma.book.update.mockResolvedValue({ ...bookRow });

      await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { contextReviewConclusion: null },
      });

      expect(mocks.prisma.book.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            contextReviewConclusion: null,
            contextReviewedAt: null,
          }),
        }),
      );

      const bad = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { contextReviewConclusion: "great" },
      });

      expect(bad.statusCode).toBe(400);
    });

    it("contextChain: источники факта нормализуются и сохраняются", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });
      mocks.prisma.book.update.mockResolvedValue({ ...bookRow });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: {
          contextChain: [
            { icon: "menu_book", title: "  ", text: "  " },
            {
              icon: "history",
              title: "  Зеркальное начало ",
              text: "Совпадение завязок",
              sources: [
                {
                  title: " Эксмо  PDF ",
                  url: "https://cdn.eksmo.ru/a.pdf",
                  place: " с. 7 ",
                },
              ],
            },
            {
              icon: "format_quote",
              title: "Посвящение автора",
              text: "Посвящается всем, кто остался",
              quoteKind: "dedication",
              sources: [{ title: "Эксмо", url: "https://cdn.eksmo.ru/b.pdf" }],
            },
          ],
        },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.prisma.book.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            contextChain: [
              {
                icon: "history",
                title: "Зеркальное начало",
                text: "Совпадение завязок",
                sources: [
                  {
                    title: "Эксмо PDF",
                    url: "https://cdn.eksmo.ru/a.pdf",
                    place: "с. 7",
                  },
                ],
              },
              {
                icon: "format_quote",
                title: "Посвящение автора",
                text: "Посвящается всем, кто остался",
                quoteKind: "dedication",
                sources: [{ title: "Эксмо", url: "https://cdn.eksmo.ru/b.pdf" }],
              },
            ],
          }),
        }),
      );
    });

    it("contextChain: источник без ссылки → 400", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: {
          contextChain: [
            {
              icon: "history",
              title: "Деталь",
              text: "Текст",
              sources: [{ title: "Эксмо", url: "" }],
            },
          ],
        },
      });

      expect(res.statusCode).toBe(400);
      expect(mocks.prisma.book.update).not.toHaveBeenCalled();
    });

    it("contextChain: седьмой факт → 400 (§1.1)", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: {
          contextChain: Array.from({ length: 7 }, (_, i) => ({
            icon: "history",
            title: `Факт ${i + 1}`,
            text: "Текст",
          })),
        },
      });

      expect(res.statusCode).toBe(400);
    });

    it("readingGuide: валидный паспорт сохраняется", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });
      mocks.prisma.book.update.mockResolvedValue({ ...bookRow });

      const guide = {
        short_hook: "Трагедия любви, ломающей светский порядок.",
        target_audience: "Ценителям психологической прозы и большой русской классики.",
        friction_points: "Тем, кто ищет лёгкий сюжетный роман без рефлексии.",
        reading_pace: "Размеренный",
        difficulty: "Средняя сложность",
        vibe: "Элегическая грусть",
        key_takeaways: ["Любовь и долг", "Цена выбора", "Суд общества"],
      };

      await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { readingGuide: guide },
      });

      expect(mocks.prisma.book.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ readingGuide: guide }),
        }),
      );
    });

    it("readingGuide: null очищает паспорт", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });
      mocks.prisma.book.update.mockResolvedValue({ ...bookRow });

      await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { readingGuide: null },
      });

      expect(mocks.prisma.book.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ readingGuide: Prisma.JsonNull }),
        }),
      );
    });

    it("readingGuide: нестандартный reading_pace → 400, без записи в БД", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: {
          readingGuide: {
            short_hook: "Хук",
            target_audience: "Аудитория книги",
            friction_points: "Не подходит тем-то",
            reading_pace: "Легко читается",
            difficulty: "Легкое чтение",
            vibe: "Мрачное",
            key_takeaways: ["Тезис"],
          },
        },
      });

      expect(res.statusCode).toBe(400);
      expect(mocks.prisma.book.update).not.toHaveBeenCalled();
    });

    it("bookInsights: валидный объект сохраняется", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });
      mocks.prisma.book.update.mockResolvedValue({ ...bookRow });

      const insights = {
        terms: [
          {
            term: "Термин",
            definition: "Достаточно длинное определение термина.",
          },
        ],
      };
      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { bookInsights: insights },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.prisma.book.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ bookInsights: insights }),
        }),
      );
    });

    it("bookInsights: null очищает смысловые блоки", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });
      mocks.prisma.book.update.mockResolvedValue({ ...bookRow });

      await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { bookInsights: null },
      });

      expect(mocks.prisma.book.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ bookInsights: Prisma.JsonNull }),
        }),
      );
    });

    it("bookInsights: пустой объект нормализуется в null (без записи пустого JSON)", async () => {
    mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });
    mocks.prisma.book.update.mockResolvedValue({ ...bookRow });

    const res = await app.inject({
      method: "PATCH",
      url: "/api/admin/books/10",
      headers: { authorization: "Bearer admin-token" },
      payload: { bookInsights: {} },
    });

    expect(res.statusCode).toBe(200);
    expect(mocks.prisma.book.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ bookInsights: Prisma.JsonNull }),
      }),
    );
  });

  it("bookInsights: невалидная структура → 400, без записи в БД", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: {
          bookInsights: { terms: [{ term: "x", definition: "коротко" }] },
        },
      });

      expect(res.statusCode).toBe(400);
      expect(mocks.prisma.book.update).not.toHaveBeenCalled();
    });

    it("rating сохраняется в Book.rating", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });
      mocks.prisma.book.update.mockResolvedValue({ ...bookRow, rating: 8.7 });

      await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { rating: 8.7 },
      });

      expect(mocks.prisma.book.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ rating: 8.7 }),
        }),
      );
    });

    it("rating: null сбрасывает оценку", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });
      mocks.prisma.book.update.mockResolvedValue({ ...bookRow, rating: null });

      await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { rating: null },
      });

      expect(mocks.prisma.book.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ rating: null }),
        }),
      );
    });

    it("rating вне диапазона 0–10 → 400, update не вызывается", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { rating: 42 },
      });

      expect(res.statusCode).toBe(400);
      expect(mocks.prisma.book.update).not.toHaveBeenCalled();
    });

    it("мелкая обложка (< 390×590) → 400 с текстом ошибки", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });
      mocks.validateRemoteImageDimensions.mockResolvedValueOnce(
        "Картинка слишком маленькая (182×277). Минимум 390×590",
      );

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { coverImageUrl: "https://example.com/small.jpg" },
      });

      expect(res.statusCode).toBe(400);
      expect(res.json().message).toContain("Картинка слишком маленькая");
      expect(mocks.prisma.book.update).not.toHaveBeenCalled();
    });

    it("пустой coverImageUrl (удаление обложки) не блокируется", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });
      mocks.prisma.book.update.mockResolvedValue({ ...bookRow, coverImageUrl: "" });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { coverImageUrl: "" },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.validateRemoteImageDimensions).toHaveBeenCalledWith("");
    });

    it("та же обложка → проверка не вызывается (вариант Б)", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });
      mocks.prisma.book.update.mockResolvedValue({ ...bookRow });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { title: "Новое название", coverImageUrl: "/cover.jpg" },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.validateRemoteImageDimensions).not.toHaveBeenCalled();
      // Обложка не менялась — старый файл не чистим
      expect(mocks.deleteIfOrphaned).not.toHaveBeenCalled();
    });

    it("смена обложки → старый файл чистится как осиротевший", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });
      mocks.prisma.book.update.mockResolvedValue({
        ...bookRow,
        coverImageUrl: "/new-cover.jpg",
      });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { coverImageUrl: "/new-cover.jpg" },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.deleteIfOrphaned).toHaveBeenCalledWith("/cover.jpg");
    });

    it("смена coverImageUrl без ogImageUrl генерирует новый OG и чистит старый", async () => {
      mocks.generateBookOgFromUrl.mockResolvedValueOnce(
        "https://bookstrata.ru/img/og-new.webp",
      );
      mocks.prisma.book.findUnique.mockResolvedValueOnce({
        ...bookRow,
        id: 10,
        ogImageUrl: "https://bookstrata.ru/img/og-old.webp",
      });
      mocks.prisma.book.update.mockResolvedValueOnce({
        ...bookRow,
        coverImageUrl: "https://example.com/new-cover.jpg",
        ogImageUrl: "https://bookstrata.ru/img/og-new.webp",
      });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { coverImageUrl: "https://example.com/new-cover.jpg" },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.generateBookOgFromUrl).toHaveBeenCalledWith(
        "https://example.com/new-cover.jpg",
      );
      expect(mocks.prisma.book.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            coverImageUrl: "https://example.com/new-cover.jpg",
            ogImageUrl: "https://bookstrata.ru/img/og-new.webp",
          }),
        }),
      );
      expect(mocks.deleteIfOrphaned).toHaveBeenCalledWith(
        "https://bookstrata.ru/img/og-old.webp",
      );
    });

    it("явный ogImageUrl при смене обложки сохраняется без повторной генерации", async () => {
      mocks.generateBookOgFromUrl.mockClear();
      mocks.prisma.book.findUnique.mockResolvedValueOnce({
        ...bookRow,
        id: 10,
        ogImageUrl: "https://bookstrata.ru/img/og-old.webp",
      });
      mocks.prisma.book.update.mockResolvedValueOnce({
        ...bookRow,
        coverImageUrl: "https://bookstrata.ru/img/cover-new.webp",
        ogImageUrl: "https://bookstrata.ru/img/og-uploaded.webp",
      });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: {
          coverImageUrl: "https://bookstrata.ru/img/cover-new.webp",
          ogImageUrl: "https://bookstrata.ru/img/og-uploaded.webp",
        },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.generateBookOgFromUrl).not.toHaveBeenCalled();
      expect(mocks.prisma.book.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            ogImageUrl: "https://bookstrata.ru/img/og-uploaded.webp",
          }),
        }),
      );
      expect(mocks.deleteIfOrphaned).toHaveBeenCalledWith(
        "https://bookstrata.ru/img/og-old.webp",
      );
    });

    it("ошибка генерации OG при смене обложки не ломает сохранение и сбрасывает старый ogImageUrl", async () => {
      mocks.generateBookOgFromUrl.mockResolvedValueOnce(null);
      mocks.prisma.book.findUnique.mockResolvedValueOnce({
        ...bookRow,
        id: 10,
        ogImageUrl: "https://bookstrata.ru/img/og-old.webp",
      });
      mocks.prisma.book.update.mockResolvedValueOnce({
        ...bookRow,
        coverImageUrl: "https://example.com/new-cover.jpg",
        ogImageUrl: null,
      });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { coverImageUrl: "https://example.com/new-cover.jpg" },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.prisma.book.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ ogImageUrl: null }),
        }),
      );
      expect(mocks.deleteIfOrphaned).toHaveBeenCalledWith(
        "https://bookstrata.ru/img/og-old.webp",
      );
    });

    it("смена или удаление animatedCoverUrl → старый видеофайл чистится как осиротевший", async () => {
      mocks.prisma.book.findUnique.mockResolvedValue({
        ...bookRow,
        animatedCoverUrl: "/old-video.mp4",
      });
      mocks.prisma.book.update.mockResolvedValue({
        ...bookRow,
        animatedCoverUrl: null,
      });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
        payload: { animatedCoverUrl: null },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.deleteIfOrphaned).toHaveBeenCalledWith("/old-video.mp4");
    });
  });

  it("в деталях админа возвращает реальный createdById, неизвестного создателя не подменяет владельцем", async () => {
    mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, userId: 7, createdById: null });
    expect(await getBookAdmin(10)).toMatchObject({ createdById: null });
    expect(mocks.prisma.book.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.objectContaining({ createdById: true }),
    }));
  });

  it("при создании из админки принимает ID создателя отдельным аргументом", async () => {
    mocks.prisma.book.findUnique.mockResolvedValue(null);
    mocks.prisma.book.create.mockResolvedValue({ id: 52 });
    await createBookAdmin({ title: "Книга" }, 11);
    expect(mocks.prisma.book.create).toHaveBeenCalledWith({ data: expect.objectContaining({ createdById: 11 }) });
  });

  describe("публикация", () => {
    // Канон для ручной публикации в прежнем редакторе.
    const canonForPublish = {
      id: 10,
      title: "Анна Каренина",
      author: "Лев Толстой",
      authorId: 1,
      genre: "Роман",
      tags: ["классика"],
      description: "Описание романа",
      coverImageUrl: "/cover.jpg",
      publishedYear: 1877,
      source: null,
      externalId: null,
      userId: null,
      slug: "anna-karenina",
      status: "draft",
    };

    it("архив нельзя опубликовать повторно даже при наличии всех полей", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...canonForPublish, mergedIntoId: 20 });
      const res = await app.inject({
        method: "POST", url: "/api/admin/books/10/publish",
        headers: { authorization: "Bearer admin-token" },
      });
      expect(res.statusCode).toBe(409);
      expect(mocks.prisma.book.findUnique).toHaveBeenCalledWith(expect.objectContaining({
        select: expect.objectContaining({ mergedIntoId: true }),
      }));
      expect(mocks.prisma.book.findMany).not.toHaveBeenCalled();
      expect(mocks.publishBook).not.toHaveBeenCalled();
    });

    it("отменяет публикацию, если после поиска дублей книгу уже архивировали", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce(canonForPublish);
      mocks.prisma.book.findMany.mockResolvedValue([]);
      mocks.prisma.book.updateMany.mockResolvedValueOnce({ count: 0 });
      const res = await app.inject({
        method: "POST", url: "/api/admin/books/10/publish",
        headers: { authorization: "Bearer admin-token" },
      });
      expect(res.statusCode).toBe(409);
      expect(mocks.publishBook).not.toHaveBeenCalled();
    });

    it("проверяет только активные записи и исключает разные известные ID из матчинга по названию", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...canonForPublish, source: "google_books", externalId: "A" });
      mocks.prisma.book.findFirst.mockResolvedValue(null);
      mocks.prisma.book.findMany.mockImplementation(async ({ where }) => where.authorId ? [
        { id: 20, title: canonForPublish.title, source: "google_books", externalId: "B" },
      ] : []);
      const res = await app.inject({
        method: "POST", url: "/api/admin/books/10/publish",
        headers: { authorization: "Bearer admin-token" },
      });
      expect(res.statusCode).toBe(200);
      expect(mocks.mergeGroup).not.toHaveBeenCalled();
      expect(mocks.publishBook).toHaveBeenCalledWith(10, 'editor');
      const calls = [...mocks.prisma.book.findFirst.mock.calls, ...mocks.prisma.book.findMany.mock.calls];
      for (const [query] of calls) expect(query.where.mergedIntoId).toBeNull();
    });

    it("канон без ID не склеивает разные известные издания из личных черновиков", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce(canonForPublish);
      mocks.prisma.book.findMany.mockImplementation(async ({ where }) => where.status === "draft" ? [
        { id: 20, title: canonForPublish.title, source: "google_books", externalId: "A" },
        { id: 21, title: canonForPublish.title, source: "google_books", externalId: "B" },
      ] : []);
      const res = await app.inject({
        method: "POST", url: "/api/admin/books/10/publish",
        headers: { authorization: "Bearer admin-token" },
      });
      expect(res.statusCode).toBe(200);
      expect(mocks.mergeGroup).not.toHaveBeenCalled();
    });

    it("POST /:id/publish → вызывает publishBookTx()", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce(canonForPublish);
      mocks.prisma.book.findMany.mockResolvedValue([]); // дублей нет
      mocks.prisma.book.update.mockResolvedValueOnce({ id: 10 });

      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books/10/publish",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(mocks.publishBook).toHaveBeenCalledWith(10, 'editor');
      expect(res.statusCode).toBe(200);
    });

    it("POST /:id/publish → при отсутствии ogImageUrl догенерирует его best-effort", async () => {
      mocks.generateBookOgFromUrl.mockResolvedValueOnce(
        "https://bookstrata.ru/img/og-pub.webp",
      );
      mocks.prisma.book.findUnique.mockResolvedValueOnce({
        ...canonForPublish,
        coverImageUrl: "https://bookstrata.ru/img/cover.webp",
        ogImageUrl: null,
      });
      mocks.prisma.book.findMany.mockResolvedValue([]);
      mocks.prisma.book.update.mockResolvedValueOnce({ id: 10 });

      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books/10/publish",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.generateBookOgFromUrl).toHaveBeenCalledWith(
        "https://bookstrata.ru/img/cover.webp",
      );
      expect(mocks.prisma.book.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 10, mergedIntoId: null },
          data: {
            userId: null,
            ogImageUrl: "https://bookstrata.ru/img/og-pub.webp",
          },
        }),
      );
    });

    it('не поглощает издание с другим ID при публикации по совпавшему названию', async () => {
      const current = { ...canonForPublish, authorId: 2, source: 'google_books', externalId: 'second' };
      mocks.prisma.book.findUnique.mockResolvedValueOnce(current);
      mocks.prisma.book.findFirst.mockResolvedValueOnce(null);
      mocks.prisma.book.findMany.mockResolvedValueOnce([{
        ...current, id: 9, status: 'published', externalId: null, source: null,
        editionMatch: { source: 'google_books', externalId: 'first' },
      }]).mockResolvedValue([]);
      const res = await app.inject({ method: 'POST', url: '/api/admin/books/10/publish', headers: { authorization: 'Bearer admin-token' } });
      expect(mocks.mergeGroup).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(200);
      expect(mocks.publishBook).toHaveBeenCalledWith(10, 'editor');
    });

    it("ручная публикация без года и описания сохраняет проверку дублей", async () => {
      mocks.prisma.book.findMany.mockResolvedValue([]);
      mocks.prisma.book.findUnique.mockResolvedValueOnce({
        ...canonForPublish,
        publishedYear: null,
        description: null,
        userId: 5, // владелец тир-листа
      });

      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books/10/publish",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.prisma.book.findMany).toHaveBeenCalled();
      expect(mocks.prisma.book.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ userId: null }) }));
      expect(mocks.mergeGroup).not.toHaveBeenCalled();
      expect(mocks.publishBook).toHaveBeenCalledWith(10, 'editor');
    });

    it("личная книга из тир-листа (userId) → публикуется: userId снимается, publishBook вызван", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({
        ...canonForPublish,
        userId: 5, // владелец тир-листа
      });
      mocks.prisma.book.findMany.mockResolvedValue([]); // дублей нет
      mocks.prisma.book.update.mockResolvedValueOnce({ id: 10, userId: null });

      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books/10/publish",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(200);
      // Книга становится общей (каталоговой)
      expect(mocks.prisma.book.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ userId: null }) }),
      );
      expect(mocks.publishBook).toHaveBeenCalledWith(10, 'editor');
    });

    it("каталоговый draft-дубль с тем же externalId требует сравнения до снятия userId", async () => {
      // Реальный кейс #3440 «Все закончится на нас»: в каталоге лежал draft
      // с user_id NULL и тем же (source, externalId). Шаг 1 видит только
      // published, шаг 2 — только личные книги, поэтому шаг 3 (userId = null)
      // падал на books_catalog_ext_key. Каталоговый черновик обязан попадать
      // в группу склейки, иначе публикация невозможна.
      mocks.prisma.book.findUnique.mockResolvedValueOnce({
        ...canonForPublish,
        source: "google_books",
        externalId: "8y_nDwAAQBAJ",
        userId: 7,
      });
      mocks.prisma.book.findFirst.mockResolvedValueOnce(null); // published-дубля нет

      const catalogDraft = {
        id: 90,
        title: "Анна Каренина",
        authorId: 1,
        userId: null,
        source: "google_books",
        externalId: "8y_nDwAAQBAJ",
        status: "draft",
      };
      // Эмуляция фильтров Prisma: старый код отсекал строку по userId: { not: null }
      mocks.prisma.book.findMany.mockImplementation(({ where }: any) => {
        const rows = [catalogDraft].filter((b) => {
          if (where.id?.not != null && b.id === where.id.not) return false;
          if (where.status && b.status !== where.status) return false;
          if (where.source && b.source !== where.source) return false;
          if (where.externalId && b.externalId !== where.externalId) return false;
          if (where.userId?.not === null && b.userId === null) return false;
          if (where.authorId != null && b.authorId !== where.authorId) return false;
          return true;
        });
        return Promise.resolve(rows);
      });

      const dedupeBook = (id: number, status: string) => ({
        id,
        title: "Анна Каренина",
        authorId: 1,
        slug: null,
        coverImageUrl: "/cover.jpg",
        description: "Описание",
        publishedAt: null,
        status,
        createdAt: new Date(),
        updatedAt: new Date(),
        _count: { placements: 0, ratings: 0, statuses: 0, collectionBooks: 0, celebrityBooks: 0, comments: 0, likes: 0 },
      });
      mocks.prisma.book.findUniqueOrThrow
        .mockResolvedValueOnce(dedupeBook(10, "draft"))
        .mockResolvedValueOnce(dedupeBook(90, "draft"));
      mocks.prisma.book.update.mockResolvedValueOnce({ id: 10, userId: null });

      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books/10/publish",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(409);
      expect(mocks.mergeGroup).not.toHaveBeenCalled();
      expect(mocks.publishBook).not.toHaveBeenCalled();
    });

    it("каталог уже содержит published с тем же externalId → требуется решение редактора", async () => {
      // Личный draft пользователя с (source, externalId), которые уже есть
      // в каталоге (published #30). Раньше публикация падала на P2002
      // books_catalog_ext_key ПОСЛЕ merge — состояние было испорчено.
      mocks.prisma.book.findUnique.mockResolvedValueOnce({
        ...canonForPublish,
        source: "google",
        externalId: "vol-1984",
        userId: 7,
      });
      // findCatalogPublished: published #30 в каталоге с тем же externalId
      mocks.prisma.book.findFirst.mockResolvedValueOnce({ id: 30, title: "Анна Каренина" });
      // fetchDedupeBook × 2: канон #30 и поглощаемый draft #10
      mocks.prisma.book.findUniqueOrThrow
        .mockResolvedValueOnce({
          id: 30,
          title: "Анна Каренина",
          authorId: 1,
          slug: "anna-karenina",
          coverImageUrl: "/cover.jpg",
          description: "Описание",
          publishedAt: new Date("2026-01-01"),
          status: "published",
          createdAt: new Date(),
          updatedAt: new Date(),
          _count: { placements: 3, ratings: 1, statuses: 0, collectionBooks: 0, celebrityBooks: 0, comments: 0, likes: 0 },
        })
        .mockResolvedValueOnce({
          id: 10,
          title: "Анна Каренина",
          authorId: 1,
          slug: null,
          coverImageUrl: "/cover.jpg",
          description: "Описание",
          publishedAt: null,
          status: "draft",
          createdAt: new Date(),
          updatedAt: new Date(),
          _count: { placements: 1, ratings: 0, statuses: 0, collectionBooks: 0, celebrityBooks: 0, comments: 0, likes: 0 },
        });
      // Возврат: findUniqueOrThrow каталогового канона
      mocks.prisma.book.findUniqueOrThrow.mockResolvedValueOnce({ id: 30, status: "published" });

      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books/10/publish",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(409);
      expect(mocks.mergeGroup).not.toHaveBeenCalled();
      expect(mocks.publishBook).not.toHaveBeenCalled();
      // userId у draft НЕ снимается отдельным update — книга поглощена каноном
      expect(mocks.prisma.book.updateMany).not.toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ userId: null }) }),
      );
    });

    it("чужой draft по (title, author) не поглощается автоматически", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({
        ...canonForPublish,
        userId: 7, // владелец тир-листа
      });
      mocks.prisma.book.findMany.mockResolvedValueOnce([]); // каталог без published-дубля
      // findDraftDuplicates: чужой draft #20 с тем же (authorId, title)
      mocks.prisma.book.findMany.mockResolvedValueOnce([
        { id: 20, title: "Анна Каренина", authorId: 1 },
      ]);
      mocks.prisma.book.findUniqueOrThrow
        .mockResolvedValueOnce({ // канон #10
          id: 10,
          title: "Анна Каренина",
          authorId: 1,
          slug: "anna-karenina",
          coverImageUrl: "",
          description: null,
          publishedAt: null,
          status: "draft",
          createdAt: new Date(),
          updatedAt: new Date(),
          _count: { placements: 0, ratings: 0, statuses: 0, collectionBooks: 0, celebrityBooks: 0, comments: 0, likes: 0 },
        })
        .mockResolvedValueOnce({ // поглощаемый дубль #20
          id: 20,
          title: "Анна Каренина",
          authorId: 1,
          slug: "anna-karenina-2",
          coverImageUrl: "",
          description: null,
          publishedAt: null,
          status: "draft",
          createdAt: new Date(),
          updatedAt: new Date(),
          _count: { placements: 0, ratings: 0, statuses: 0, collectionBooks: 0, celebrityBooks: 0, comments: 0, likes: 0 },
        });
      mocks.prisma.book.update.mockResolvedValueOnce({ id: 10, userId: null });

      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books/10/publish",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(409);
      expect(mocks.mergeGroup).not.toHaveBeenCalled();
      expect(mocks.prisma.book.updateMany).not.toHaveBeenCalled();
      expect(mocks.publishBook).not.toHaveBeenCalled();
    });

    it("книга не найдена → 404", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce(null);

      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books/999/publish",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(404);
      expect(mocks.publishBook).not.toHaveBeenCalled();
    });
  });

  describe("merge дублей", () => {
    it("POST /:id/merge { targetId } → mergeGroup с группой из двух книг", async () => {
      mocks.prisma.book.findUnique
        .mockResolvedValueOnce({ ...bookRow, id: 20 }) // дубль
        .mockResolvedValueOnce({ ...bookRow, id: 10 }); // канон
      mocks.prisma.book.findUniqueOrThrow.mockResolvedValue({
        id: 20,
        title: "Анна Каренина",
        authorId: 1,
        coverImageUrl: "",
        description: null,
        publishedAt: null,
        status: "draft",
        createdAt: new Date(),
        updatedAt: new Date(),
        _count: { placements: 0, ratings: 0, statuses: 0, collectionBooks: 0, celebrityBooks: 0, comments: 0, likes: 0 },
      });
      mocks.mergeGroup.mockResolvedValue(undefined);
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });

      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books/20/merge",
        headers: { authorization: "Bearer admin-token" },
        payload: { targetId: 10 },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.mergeGroup).toHaveBeenCalledWith(
        expect.objectContaining({ key: "manual:20->10", books: expect.any(Array) }),
        { forceCanonId: 10, allowDifferentEditions: true },
      );
    });

    it("published-дубль в draft-канон → 409, mergeGroup не вызывается", async () => {
      mocks.prisma.book.findUnique
        .mockResolvedValueOnce({ ...bookRow, id: 20, status: "published" }) // дубль
        .mockResolvedValueOnce({ ...bookRow, id: 10, status: "draft" }); // канон

      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books/20/merge",
        headers: { authorization: "Bearer admin-token" },
        payload: { targetId: 10 },
      });

      expect(res.statusCode).toBe(409);
      expect(mocks.mergeGroup).not.toHaveBeenCalled();
    });

    it("личную книгу пользователя (userId) склеить можно — обложка сохранится в placement", async () => {
      mocks.prisma.book.findUnique
        .mockResolvedValueOnce({ ...bookRow, id: 20, userId: 7, status: "draft" }) // личный дубль
        .mockResolvedValueOnce({ ...bookRow, id: 10, status: "published" }); // каталог-канон
      mocks.prisma.book.findUniqueOrThrow.mockResolvedValue({
        id: 20,
        title: "Анна Каренина",
        authorId: 1,
        userId: 7,
        coverImageUrl: "",
        description: null,
        publishedAt: null,
        status: "draft",
        createdAt: new Date(),
        updatedAt: new Date(),
        _count: { placements: 0, ratings: 0, statuses: 0, collectionBooks: 0, celebrityBooks: 0, comments: 0, likes: 0 },
      });
      mocks.mergeGroup.mockResolvedValue(undefined);
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });

      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books/20/merge",
        headers: { authorization: "Bearer admin-token" },
        payload: { targetId: 10 },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.mergeGroup).toHaveBeenCalled();
    });

    it("архив не может стать каноном → 409", async () => {
      mocks.prisma.book.findUnique
        .mockResolvedValueOnce({ ...bookRow, id: 20 })
        .mockResolvedValueOnce({ ...bookRow, id: 10, mergedIntoId: 20 });
      const res = await app.inject({
        method: "POST", url: "/api/admin/books/20/merge",
        headers: { authorization: "Bearer admin-token" }, payload: { targetId: 10 },
      });
      expect(res.statusCode).toBe(409);
      expect(mocks.mergeGroup).not.toHaveBeenCalled();
    });

    it("уже поглощённая книга → 409", async () => {
      mocks.prisma.book.findUnique
        .mockResolvedValueOnce({ ...bookRow, id: 20, mergedIntoId: 10 })
        .mockResolvedValueOnce({ ...bookRow, id: 10 });

      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books/20/merge",
        headers: { authorization: "Bearer admin-token" },
        payload: { targetId: 10 },
      });

      expect(res.statusCode).toBe(409);
    });
  });

  describe("enrich из Google Books", () => {
    it("заполняет поля из первого результата", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({
        id: 10,
        title: "Анна Каренина",
        author: "Лев Толстой",
        coverImageUrl: "",
        publishedYear: null,
        genre: null,
      });
      mocks.searchBooks.mockResolvedValue([
        {
          openLibraryKey: "abc",
          source: "google_books",
          externalId: "abc",
          title: "Anna Karenina",
          author: "Leo Tolstoy",
          coverUrl: "https://x/thumb.jpg",
          coverUrlLarge: "https://x/large.jpg",
          publishYear: 1877,
          subjects: ["Fiction"],
        },
      ]);
      mocks.prisma.book.update.mockResolvedValue({});

      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books/10/enrich",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.findOrCreate).toHaveBeenCalledWith("Leo Tolstoy");
      expect(mocks.prisma.book.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            title: "Anna Karenina",
            coverImageUrl: "https://x/large.jpg",
            publishedYear: 1877,
            genre: "Fiction",
          }),
        }),
      );
    });

    it("пустой результат → 404", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ id: 10, title: "X", author: null, coverImageUrl: "", publishedYear: null, genre: null });
      mocks.searchBooks.mockResolvedValue([]);

      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books/10/enrich",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(404);
    });
  });

  describe("топ по просмотрам", () => {
    it("groupBy page_view → книги по slug из url", async () => {
      mocks.prisma.analyticsEvent.groupBy.mockResolvedValue([
        { url: "/books/anna-karenina-lev-tolstoj", _count: { url: 42 } },
      ]);
      mocks.prisma.book.findMany.mockResolvedValue([bookRow]);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/books/top-views",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data.items[0].views).toBe(42);
      expect(mocks.prisma.book.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ mergedIntoId: null }),
      }));
      expect(mocks.prisma.analyticsEvent.groupBy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { event: "page_view", url: { contains: "/books/" } },
        }),
      );
    });

    it("извлекает slug и из полного href (старые события)", async () => {
      mocks.prisma.analyticsEvent.groupBy.mockResolvedValue([
        { url: "https://bookstrata.ru/books/anna-karenina-lev-tolstoj", _count: { url: 7 } },
      ]);
      mocks.prisma.book.findMany.mockResolvedValue([bookRow]);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/books/top-views",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data.items[0].views).toBe(7);
    });

    it("сливает href и путь одной книги в одну строку топа", async () => {
      mocks.prisma.analyticsEvent.groupBy.mockResolvedValue([
        { url: "https://bookstrata.ru/books/anna-karenina-lev-tolstoj", _count: { url: 14 } },
        { url: "/books/anna-karenina-lev-tolstoj", _count: { url: 2 } },
      ]);
      mocks.prisma.book.findMany.mockResolvedValue([bookRow]);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/books/top-views",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data.items).toHaveLength(1);
      expect(res.json().data.items[0].views).toBe(16);
    });
  });

  describe("POST / — создание книги", () => {
    it("создаёт книгу с дефолтными значениями", async () => {
      mocks.prisma.book.findUnique.mockResolvedValue(null); // slug свободен
      mocks.prisma.book.create.mockResolvedValue({ id: 50, slug: "novaya-kniga" });
      mocks.prisma.book.findUniqueOrThrow.mockResolvedValue({
        id: 50,
        title: "Новая книга",
        slug: "novaya-kniga",
        status: "draft",
        coverImageUrl: "/images/books/default-cover.jpg",
      });

      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books",
        headers: { authorization: "Bearer admin-token" },
        payload: {},
      });

      expect(res.statusCode).toBe(201);
      expect(res.json().data.title).toBe("Новая книга");
      expect(res.json().data.status).toBe("draft");
      expect(res.json().data.coverImageUrl).toBe("/images/books/default-cover.jpg");
      expect(res.json().data.slug).toBeTruthy();
      expect(mocks.prisma.book.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          title: "Новая книга",
          coverImageUrl: "/images/books/default-cover.jpg",
          createdById: 1,
          status: "draft",
          slug: expect.stringMatching(/^draft-[a-z0-9]+$/),
        }),
      });
    });

    it("создаёт книгу с кастомным title", async () => {
      mocks.prisma.book.findUnique.mockResolvedValue(null);
      mocks.prisma.book.create.mockResolvedValue({ id: 51, slug: "vojna-i-mir" });
      mocks.prisma.book.findUniqueOrThrow.mockResolvedValue({
        id: 51,
        title: "Война и мир",
        slug: "vojna-i-mir",
        status: "draft",
        coverImageUrl: "/images/books/default-cover.jpg",
      });

      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books",
        headers: { authorization: "Bearer admin-token" },
        payload: { title: "Война и мир" },
      });

      expect(res.statusCode).toBe(201);
      expect(res.json().data.title).toBe("Война и мир");
      expect(mocks.prisma.book.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ title: "Война и мир" }),
      });
    });

    it("создаёт книгу с кастомной обложкой", async () => {
      mocks.prisma.book.findUnique.mockResolvedValue(null);
      mocks.prisma.book.create.mockResolvedValue({ id: 52, slug: "kniga-s-oblozhkoj" });
      mocks.prisma.book.findUniqueOrThrow.mockResolvedValue({
        id: 52,
        title: "Новая книга",
        slug: "kniga-s-oblozhkoj",
        status: "draft",
        coverImageUrl: "https://example.com/cover.jpg",
      });

      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books",
        headers: { authorization: "Bearer admin-token" },
        payload: { coverImageUrl: "https://example.com/cover.jpg" },
      });

      expect(res.statusCode).toBe(201);
      expect(res.json().data.coverImageUrl).toBe("https://example.com/cover.jpg");
      expect(mocks.prisma.book.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ coverImageUrl: "https://example.com/cover.jpg" }),
      });
    });

    it("без токена → 401", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books",
        payload: {},
      });
      expect(res.statusCode).toBe(401);
    });

    it("обычный пользователь → 403", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books",
        headers: { authorization: "Bearer user-token" },
        payload: {},
      });
      expect(res.statusCode).toBe(403);
    });
  });

  describe("модерация комментариев", () => {
    it("GET /comments — листинг с фильтром по книге", async () => {
      mocks.prisma.bookComment.findMany.mockResolvedValue([]);
      mocks.prisma.bookComment.count.mockResolvedValue(0);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/books/comments?bookId=10",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.prisma.bookComment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { bookId: 10 } }),
      );
    });

    it("PATCH /comments/:id — правка контента (max 2000)", async () => {
      mocks.prisma.bookComment.update.mockResolvedValue({ id: 5, content: "новый текст" });

      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/comments/5",
        headers: { authorization: "Bearer admin-token" },
        payload: { content: "новый текст" },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.prisma.bookComment.update).toHaveBeenCalledWith({
        where: { id: 5 },
        data: { content: "новый текст", editedAt: expect.any(Date) },
      });
    });

    it("пустой контент → 400", async () => {
      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin/books/comments/5",
        headers: { authorization: "Bearer admin-token" },
        payload: { content: "   " },
      });

      expect(res.statusCode).toBe(400);
    });

    it("DELETE /comments/:id", async () => {
      mocks.prisma.bookComment.delete.mockResolvedValue({ id: 5 });

      const res = await app.inject({
        method: "DELETE",
        url: "/api/admin/books/comments/5",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.prisma.bookComment.delete).toHaveBeenCalledWith({ where: { id: 5 } });
    });
  });

  describe("POST /upload-animated-cover", () => {
    it("передает cropPosition и aspectRatio в processAndUploadAnimatedCover", async () => {
      mocks.processAndUploadAnimatedCover.mockResolvedValue({
        animatedCoverUrl: "https://cdn.bookstrata.ru/video.mp4",
        coverImageUrl: "https://cdn.bookstrata.ru/poster.webp",
      });

      const response = await app.inject({
        method: "POST",
        url: "/api/admin/books/upload-animated-cover",
        headers: { authorization: "Bearer admin-token" },
        payload: {
          videoBase64: "data:video/mp4;base64,AAAA",
          cropPosition: "left",
          aspectRatio: "2:3",
        },
      });

      expect(response.statusCode).toBe(200);
      expect(mocks.processAndUploadAnimatedCover).toHaveBeenCalledWith(
        expect.any(Buffer),
        expect.objectContaining({
          cropPosition: "left",
          aspectRatio: "2:3",
          folder: "tiermaker-pro/book-covers",
        }),
      );
    });

    it("возвращает 400 при отсутствии videoBase64", async () => {
      const response = await app.inject({
        method: "POST",
        url: "/api/admin/books/upload-animated-cover",
        headers: { authorization: "Bearer admin-token" },
        payload: {},
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe("персонажи книги (GET /:id, merge, PUT /:id/characters)", () => {
    it("GET /:id включает characters из getBookCharactersView", async () => {
      const characters = [
        {
          id: 1,
          characterId: 100,
          slug: "anna-karenina",
          name: "Анна Каренина",
          aliases: [],
          universeSlug: null,
          role: "protagonist",
          summary: "Главная героиня романа Льва Толстого.",
          traits: ["страсть"],
          relations: [],
          otherBooks: [],
        },
      ];
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });
      mocks.getBookCharactersView.mockResolvedValueOnce(characters);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/books/10",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.getBookCharactersView).toHaveBeenCalledWith(10);
      expect(res.json().data.characters).toEqual(characters);
    });

    it("GET /:id → 404 не вызывает getBookCharactersView", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce(null);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/books/999",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(404);
      expect(mocks.getBookCharactersView).not.toHaveBeenCalled();
    });

    it.each(["abc", "0", "-1", "1.5"])(
      "GET /:id → 400 при некорректном id (%s)",
      async (badId) => {
        const res = await app.inject({
          method: "GET",
          url: `/api/admin/books/${badId}`,
          headers: { authorization: "Bearer admin-token" },
        });

        expect(res.statusCode).toBe(400);
        expect(res.json().error.code).toBe("validation_error");
        expect(mocks.prisma.book.findUnique).not.toHaveBeenCalled();
        expect(mocks.getBookCharactersView).not.toHaveBeenCalled();
      },
    );

    it.each(["abc", "0", "-1", "1.5"])(
      "POST /:id/merge → 400 при некорректном id (%s)",
      async (badId) => {
        const res = await app.inject({
          method: "POST",
          url: `/api/admin/books/${badId}/merge`,
          headers: { authorization: "Bearer admin-token" },
          payload: { targetId: 10 },
        });

        expect(res.statusCode).toBe(400);
        expect(res.json().error.code).toBe("validation_error");
        expect(mocks.transferCharactersIfCanonEmpty).not.toHaveBeenCalled();
        expect(mocks.mergeGroup).not.toHaveBeenCalled();
      },
    );

    it.each([
      { desc: "null", body: null },
      { desc: "пустой объект", body: {} },
      { desc: "нечисловой targetId", body: { targetId: "10" } },
      { desc: "targetId = 0", body: { targetId: 0 } },
    ])(
      "POST /:id/merge → 400 при невалидном теле ($desc)",
      async ({ body }) => {
        const res = await app.inject({
          method: "POST",
          url: "/api/admin/books/20/merge",
          headers: {
            authorization: "Bearer admin-token",
            "content-type": "application/json",
          },
          payload: JSON.stringify(body),
        });

        expect(res.statusCode).toBe(400);
        expect(res.json().error.code).toBe("validation_error");
        expect(mocks.transferCharactersIfCanonEmpty).not.toHaveBeenCalled();
        expect(mocks.mergeGroup).not.toHaveBeenCalled();
      },
    );

    it("POST /:id/merge вызывает transferCharactersIfCanonEmpty(20, 10) ДО mergeGroup", async () => {
      const callOrder: string[] = [];
      mocks.transferCharactersIfCanonEmpty.mockImplementation(async () => {
        callOrder.push("transferCharactersIfCanonEmpty");
      });
      mocks.mergeGroup.mockImplementation(async () => {
        callOrder.push("mergeGroup");
        return undefined;
      });
      mocks.prisma.book.findUnique
        .mockResolvedValueOnce({ ...bookRow, id: 20 })
        .mockResolvedValueOnce({ ...bookRow, id: 10 });
      mocks.prisma.book.findUniqueOrThrow.mockResolvedValue({
        id: 20,
        title: "Анна Каренина",
        authorId: 1,
        coverImageUrl: "",
        description: null,
        publishedAt: null,
        status: "draft",
        createdAt: new Date(),
        updatedAt: new Date(),
        _count: { placements: 0, ratings: 0, statuses: 0, collectionBooks: 0, celebrityBooks: 0, comments: 0, likes: 0 },
      });
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ ...bookRow, id: 10 });

      const res = await app.inject({
        method: "POST",
        url: "/api/admin/books/20/merge",
        headers: { authorization: "Bearer admin-token" },
        payload: { targetId: 10 },
      });

      expect(res.statusCode).toBe(200);
      expect(mocks.transferCharactersIfCanonEmpty).toHaveBeenCalledWith(20, 10);
      expect(callOrder).toEqual(["transferCharactersIfCanonEmpty", "mergeGroup"]);
    });

    it("PUT /:id/characters → 200 при валидном списке", async () => {
      const saved = [
        {
          id: 5,
          characterId: 50,
          slug: "dante",
          name: "Данте",
          aliases: ["Поэт"],
          universeSlug: null,
          role: "protagonist",
          summary: "Странник, проходящий через круги Ада.",
          traits: ["созерцательность"],
          relations: [],
          otherBooks: [],
        },
      ];
      mocks.prisma.book.findUnique.mockResolvedValueOnce({ id: 10 });
      mocks.replaceBookCharacters.mockResolvedValueOnce(saved);

      const res = await app.inject({
        method: "PUT",
        url: "/api/admin/books/10/characters",
        headers: { authorization: "Bearer admin-token" },
        payload: {
          items: [
            {
              name: "Данте",
              aliases: ["Поэт"],
              role: "главный герой",
              summary: "Странник, проходящий через круги Ада.",
              quote: "«Оставь надежду, всяк сюда входящий.»",
              traits: ["созерцательность"],
            },
          ],
        },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ data: { characters: saved } });
      expect(mocks.replaceBookCharacters).toHaveBeenCalledWith(
        10,
        expect.arrayContaining([
          expect.objectContaining({
            name: "Данте",
            role: "protagonist",
            aliases: ["Поэт"],
            quote: "«Оставь надежду, всяк сюда входящий.»",
          }),
        ]),
      );
    });

    it("PUT /:id/characters → 404 если книги нет", async () => {
      mocks.prisma.book.findUnique.mockResolvedValueOnce(null);

      const res = await app.inject({
        method: "PUT",
        url: "/api/admin/books/999/characters",
        headers: { authorization: "Bearer admin-token" },
        payload: { items: [] },
      });

      expect(res.statusCode).toBe(404);
      expect(mocks.replaceBookCharacters).not.toHaveBeenCalled();
    });

    it("PUT /:id/characters → 400 при невалидном теле", async () => {
      const res = await app.inject({
        method: "PUT",
        url: "/api/admin/books/10/characters",
        headers: { authorization: "Bearer admin-token" },
        payload: {
          items: [
            {
              name: "",
              role: "protagonist",
              summary: "коротко",
            },
          ],
        },
      });

      expect(res.statusCode).toBe(400);
      expect(mocks.replaceBookCharacters).not.toHaveBeenCalled();
    });

    it.each(["abc", "0", "-1", "1.5"])(
      "PUT /:id/characters → 400 при некорректном id (%s)",
      async (badId) => {
        const res = await app.inject({
          method: "PUT",
          url: `/api/admin/books/${badId}/characters`,
          headers: { authorization: "Bearer admin-token" },
          payload: { items: [] },
        });

        expect(res.statusCode).toBe(400);
        expect(res.json().error.code).toBe("validation_error");
        expect(mocks.replaceBookCharacters).not.toHaveBeenCalled();
      },
    );

    it.each([
      { desc: "null", body: null },
      { desc: "пустой объект {}", body: {} },
      { desc: "строка вместо объекта", body: "str" },
    ])(
      "PUT /:id/characters → 400 при некорректном теле ($desc)",
      async ({ body }) => {
        const res = await app.inject({
          method: "PUT",
          url: "/api/admin/books/10/characters",
          headers: {
            authorization: "Bearer admin-token",
            "content-type": "application/json",
          },
          payload: JSON.stringify(body),
        });

        expect(res.statusCode).toBe(400);
        expect(res.json().error.code).toBe("validation_error");
        expect(res.json().error.details).toBeDefined();
        expect(mocks.replaceBookCharacters).not.toHaveBeenCalled();
      },
    );
  });
});

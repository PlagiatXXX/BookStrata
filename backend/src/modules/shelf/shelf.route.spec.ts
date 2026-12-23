import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import Fastify from "fastify";

const resolveSharedBook = vi.hoisted(() => vi.fn());
vi.mock("../books/sharedBook.service.js", () => ({ resolveSharedBook }));
vi.mock("../authors/authors.service.js", () => ({
  createAuthorService: () => ({ findOrCreate: async () => ({ id: 23 }) }),
}));

vi.mock("../../lib/prisma.js", () => {
  const tx = {
    $transaction: vi.fn((run) => run({})),
    book: { findUnique: vi.fn(), findMany: vi.fn() },
    bookStatus: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      upsert: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      aggregate: vi.fn(),
      deleteMany: vi.fn(),
    },
    bookReadingVote: {
      upsert: vi.fn(),
      findMany: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
      groupBy: vi.fn(),
    },
    bookReadingSession: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
  };
  return { prisma: tx };
});

vi.mock("../auth/auth.middleware.js", () => ({
  authMiddleware: vi.fn((request: any, reply: any, done: any) => {
    const authHeader = request.headers.authorization;
    if (authHeader === "Bearer user-token") {
      request.user = { userId: 1, username: "test", role: "user" };
      done();
    } else {
      reply
        .code(401)
        .send({ error: { code: "unauthorized", message: "Требуется авторизация" } });
    }
  }),
}));

import { shelfRoutes } from "./shelf.route.js";

describe("Shelf Routes", () => {
  let app: ReturnType<typeof Fastify>;

  async function createApp() {
    const instance = Fastify({ logger: false });
    const { prisma } = await import("../../lib/prisma.js");
    instance.decorate("prisma", prisma);
    instance.addHook("preHandler", (request: any, _reply: any, done: any) => {
      if (request.headers.authorization === "Bearer admin-token") {
        request.user = { userId: 1, username: "admin", role: "admin" };
      }
      done();
    });
    await instance.register(shelfRoutes, { prefix: "/api/shelf" });
    await instance.ready();
    return instance;
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    app = await createApp();
  });

  afterEach(async () => {
    await app.close();
    vi.resetAllMocks();
  });

  describe("GET /api/shelf/public/:username", () => {
    const closedUser = {
      id: 77,
      username: "owner77",
      avatarUrl: null,
      bio: null,
      shelfIsPublic: false,
    };
    const shelfRow = {
      bookId: 10,
      status: "read",
      plannedStartAt: null,
      book: {
        id: 10,
        title: "Дюна",
        author: "Фрэнк Герберт",
        authorRel: null,
        coverImageUrl: "/dune.jpg",
        genre: null,
        description: null,
        slug: "dune",
        pageCount: 560,
        seriesOrder: null,
        series: null,
      },
      readingSessions: [],
    };

    it("закрытая полка анониму — isPublic:false без записей", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.user.findUnique).mockResolvedValue(closedUser as any);

      const res = await app.inject({
        method: "GET",
        url: "/api/shelf/public/owner77",
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data.isPublic).toBe(false);
      expect(res.json().data.entries).toBeUndefined();
    });

    it("закрытая полка админу — с записями и флагом превью", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.user.findUnique).mockResolvedValue(closedUser as any);
      vi.mocked(prisma.bookStatus.findMany).mockResolvedValue([shelfRow] as any);

      const res = await app.inject({
        method: "GET",
        url: "/api/shelf/public/owner77",
        headers: { authorization: "Bearer admin-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data.isPublic).toBe(false);
      expect(res.json().data.isStaffPreview).toBe(true);
      expect(res.json().data.entries).toHaveLength(1);
    });
  });

  describe("GET /api/shelf", () => {
    it("должен вернуть полку пользователя", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookStatus.findMany).mockResolvedValue([
        { bookId: 10, status: "read", createdAt: new Date(), book: { slug: "anna-karenina" } },
        { bookId: 11, status: "want_to_read", createdAt: new Date(), book: { slug: null } },
      ] as any);

      const res = await app.inject({
        method: "GET",
        url: "/api/shelf",
        headers: { authorization: "Bearer user-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data).toHaveLength(2);
      expect(res.json().data[0]).toEqual({ bookId: 10, status: "read", plannedStartAt: null, reason: null, slug: "anna-karenina" });
      expect(res.json().data[1]).toEqual({ bookId: 11, status: "want_to_read", plannedStartAt: null, reason: null, slug: null });
    });

    it("должен вернуть 401 без авторизации", async () => {
      const res = await app.inject({ method: "GET", url: "/api/shelf" });
      expect(res.statusCode).toBe(401);
    });
  });

  describe("GET /api/shelf/books", () => {
    it("должен вернуть полку с данными книг", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookStatus.findMany).mockResolvedValue([
        {
          bookId: 10,
          status: "read",
          book: { id: 10, title: "Цирцея", author: "Мадлен Миллер" },
        },
      ] as any);

      const res = await app.inject({
        method: "GET",
        url: "/api/shelf/books",
        headers: { authorization: "Bearer user-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data).toHaveLength(1);
      expect(res.json().data[0].book.title).toBe("Цирцея");
      expect(res.json().data[0].status).toBe("read");
    });
  });

  describe("PUT /api/shelf/books/:bookKey", () => {
    it("должен установить статус книги по числовому ключу", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findUnique).mockResolvedValue({ id: 10 } as any);
      vi.mocked(prisma.bookStatus.findUnique).mockResolvedValue(null);
      vi.mocked(prisma.bookStatus.aggregate).mockResolvedValue(null as any);
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({
        bookId: 10,
        status: "read",
        book: { slug: null },
      } as any);

      const res = await app.inject({
        method: "PUT",
        url: "/api/shelf/books/10",
        headers: { authorization: "Bearer user-token" },
        payload: { status: "read" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data).toEqual({ bookId: 10, status: "read", plannedStartAt: null, reason: null, slug: null });
      expect(prisma.bookStatus.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { bookId_userId: { bookId: 10, userId: 1 } },
          create: {
            bookId: 10,
            userId: 1,
            status: "read",
            sortOrder: 0,
            statusSortOrder: 0,
            rowStart: false,
            statusRowStart: false,
            reason: null,
          },
        }),
      );
    });

    it("должен создать книгу для строкового ключа (книга коллекции)", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      resolveSharedBook.mockResolvedValueOnce({ id: 42 });
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({
        bookId: 42,
        status: "read",
        book: { slug: "astralnaya-biblioteka" },
      } as any);

      const res = await app.inject({
        method: "PUT",
        url: "/api/shelf/books/curated_1_1782461891402",
        headers: { authorization: "Bearer user-token" },
        payload: {
          status: "read",
          book: {
            title: "Астральная библиотека",
            author: "Кейт Куинн",
            coverImageUrl: "/images/collections/test.webp",
            slug: "astralnaya-biblioteka",
          },
        },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data).toEqual({ bookId: 42, status: "read", plannedStartAt: null, reason: null, slug: "astralnaya-biblioteka" });
      expect(resolveSharedBook).toHaveBeenCalledWith(
        expect.anything(), 1, expect.objectContaining({ title: "Астральная библиотека", authorId: 23 }),
      );
      expect(prisma.bookStatus.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { bookId_userId: { bookId: 42, userId: 1 } },
        }),
      );
    });

    it("должен вернуть 404 если книга не существует", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findUnique).mockResolvedValue(null);

      const res = await app.inject({
        method: "PUT",
        url: "/api/shelf/books/999",
        headers: { authorization: "Bearer user-token" },
        payload: { status: "want_to_read" },
      });

      expect(res.statusCode).toBe(404);
    });

    it("должен принимать статус «Читаю»", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findUnique).mockResolvedValue({ id: 10 } as any);
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({
        bookId: 10,
        status: "reading",
        book: { slug: null },
      } as any);

      const res = await app.inject({
        method: "PUT",
        url: "/api/shelf/books/10",
        headers: { authorization: "Bearer user-token" },
        payload: { status: "reading" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data.status).toBe("reading");
    });
  });

  describe("PUT /api/shelf/reorder", () => {
    it("переупорядочивает полку и возвращает число книг", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookStatus.findMany).mockResolvedValue([
        { bookId: 1, status: "read" },
        { bookId: 2, status: "want_to_read" },
      ] as any);
      vi.mocked(prisma.bookStatus.updateMany).mockResolvedValue({ count: 1 } as any);
      vi.mocked(prisma.$transaction).mockImplementationOnce(async (cb: any) =>
        cb(prisma),
      );

      const res = await app.inject({
        method: "PUT",
        url: "/api/shelf/reorder",
        headers: { authorization: "Bearer user-token" },
        payload: { bookIds: [2, 1], rowStartIds: [2] },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data).toEqual({ updated: 2 });
      expect(prisma.bookStatus.updateMany).toHaveBeenNthCalledWith(1, {
        where: { userId: 1, bookId: 2 },
        data: { sortOrder: 0, rowStart: true },
      });
    });

    it("переупорядочивает вкладку статуса через statusSortOrder", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookStatus.findMany).mockResolvedValue([
        { bookId: 1, status: "read" },
        { bookId: 2, status: "read" },
      ] as any);
      vi.mocked(prisma.bookStatus.updateMany).mockResolvedValue({ count: 1 } as any);
      vi.mocked(prisma.$transaction).mockImplementationOnce(async (cb: any) =>
        cb(prisma),
      );

      const res = await app.inject({
        method: "PUT",
        url: "/api/shelf/reorder",
        headers: { authorization: "Bearer user-token" },
        payload: { bookIds: [2, 1], status: "read", rowStartIds: [2] },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data).toEqual({ updated: 2 });
      expect(prisma.bookStatus.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 1, status: "read" } }),
      );
      expect(prisma.bookStatus.updateMany).toHaveBeenNthCalledWith(1, {
        where: { userId: 1, bookId: 2 },
        data: { statusSortOrder: 0, statusRowStart: true },
      });
    });

    it("требует авторизацию", async () => {
      const res = await app.inject({
        method: "PUT",
        url: "/api/shelf/reorder",
        payload: { bookIds: [1] },
      });

      expect(res.statusCode).toBe(401);
    });

    it("отклоняет пустой список книг", async () => {
      const res = await app.inject({
        method: "PUT",
        url: "/api/shelf/reorder",
        headers: { authorization: "Bearer user-token" },
        payload: { bookIds: [] },
      });

      expect(res.statusCode).toBe(400);
    });
  });

  describe("PATCH /api/shelf/books/:bookKey/reading-sessions/:sessionId", () => {
    it("сохраняет текущую страницу сессии", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookReadingSession.findFirst).mockResolvedValue({
        id: 5,
      } as any);
      vi.mocked(prisma.book.findUnique).mockResolvedValue({
        pageCount: 560,
      } as any);

      const res = await app.inject({
        method: "PATCH",
        url: "/api/shelf/books/10/reading-sessions/5",
        headers: { authorization: "Bearer user-token" },
        payload: { currentPage: 120 },
      });

      expect(res.statusCode).toBe(204);
      expect(prisma.bookReadingSession.update).toHaveBeenCalledWith({
        where: { id: 5 },
        data: { currentPage: 120 },
      });
    });

    it("отклоняет оценку вне шкалы 1–10", async () => {
      const res = await app.inject({
        method: "PATCH",
        url: "/api/shelf/books/10/reading-sessions/5",
        headers: { authorization: "Bearer user-token" },
        payload: { rating: 11 },
      });

      expect(res.statusCode).toBe(400);
    });
  });

  describe("POST /api/shelf/books/:bookId/reading-sessions", () => {
    it("создаёт запись чтения для книги без истории", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookStatus.findUnique).mockResolvedValue({
        status: "read",
      } as any);
      vi.mocked(prisma.bookReadingSession.create).mockResolvedValue({
        id: 8,
        startedAt: null,
        finishedAt: new Date("2026-01-02T12:00:00.000Z"),
        currentPage: null,
        rating: 8.5,
        clientId: null,
      } as any);

      const res = await app.inject({
        method: "POST",
        url: "/api/shelf/books/10/reading-sessions",
        headers: { authorization: "Bearer user-token" },
        payload: {
          startedAt: null,
          finishedAt: "2026-01-02T12:00:00.000Z",
          rating: 8.5,
        },
      });

      expect(res.statusCode).toBe(201);
      expect(res.json().data.id).toBe(8);
    });
  });

  describe("DELETE /api/shelf/books/:bookId/reading-sessions/:sessionId", () => {
    it("удаляет свою запись чтения и возвращает 204", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookReadingSession.findFirst).mockResolvedValue({ id: 5 } as any);
      vi.mocked(prisma.bookReadingSession.delete).mockResolvedValue({} as any);

      const res = await app.inject({
        method: "DELETE",
        url: "/api/shelf/books/10/reading-sessions/5",
        headers: { authorization: "Bearer user-token" },
      });

      expect(res.statusCode).toBe(204);
      expect(prisma.bookReadingSession.delete).toHaveBeenCalledWith({
        where: { id: 5 },
      });
    });

    it("возвращает 404 для чужой/несуществующей записи", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookReadingSession.findFirst).mockResolvedValue(null);

      const res = await app.inject({
        method: "DELETE",
        url: "/api/shelf/books/10/reading-sessions/999",
        headers: { authorization: "Bearer user-token" },
      });

      expect(res.statusCode).toBe(404);
      expect(prisma.bookReadingSession.delete).not.toHaveBeenCalled();
    });
  });

  describe("DELETE /api/shelf/books/:bookId/reading-sessions", () => {
    it("очищает всю историю чтения книги и возвращает 204", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookStatus.findUnique).mockResolvedValue({
        status: "read",
      } as any);
      vi.mocked(prisma.bookReadingSession.deleteMany).mockResolvedValue({ count: 3 } as any);

      const res = await app.inject({
        method: "DELETE",
        url: "/api/shelf/books/10/reading-sessions",
        headers: { authorization: "Bearer user-token" },
      });

      expect(res.statusCode).toBe(204);
      expect(prisma.bookReadingSession.deleteMany).toHaveBeenCalledWith({
        where: { bookId: 10, userId: 1 },
      });
    });
  });

  describe("PATCH /api/shelf/books/:bookId/planned-start-date", () => {
    it("сохраняет желаемую дату начала для книги в планах", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookStatus.findUnique).mockResolvedValue({
        status: "want_to_read",
      } as any);

      const res = await app.inject({
        method: "PATCH",
        url: "/api/shelf/books/10/planned-start-date",
        headers: { authorization: "Bearer user-token" },
        payload: { plannedStartAt: "2026-08-01T12:00:00.000Z" },
      });

      expect(res.statusCode).toBe(204);
      expect(prisma.bookStatus.update).toHaveBeenCalledWith({
        where: { bookId_userId: { bookId: 10, userId: 1 } },
        data: { plannedStartAt: new Date("2026-08-01T12:00:00.000Z") },
      });
    });
  });

  describe("DELETE /api/shelf/books/:bookKey", () => {
    it("должен снять отметку и вернуть 204", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookStatus.deleteMany).mockResolvedValue({ count: 1 } as any);

      const res = await app.inject({
        method: "DELETE",
        url: "/api/shelf/books/10",
        headers: { authorization: "Bearer user-token" },
      });

      expect(res.statusCode).toBe(204);
      expect(prisma.bookStatus.deleteMany).toHaveBeenCalledWith({
        where: { bookId: 10, userId: 1 },
      });
      expect(res.body).toBe("");
    });

    it("должен вернуть 204 для строкового ключа без удаления", async () => {
      const { prisma } = await import("../../lib/prisma.js");

      const res = await app.inject({
        method: "DELETE",
        url: "/api/shelf/books/curated_1_1782461891402",
        headers: { authorization: "Bearer user-token" },
      });

      expect(res.statusCode).toBe(204);
      expect(prisma.bookStatus.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe("POST /api/shelf/remove", () => {
    it("должен снять отметки с набора книг", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookStatus.deleteMany).mockResolvedValue({ count: 2 } as any);

      const res = await app.inject({
        method: "POST",
        url: "/api/shelf/remove",
        headers: { authorization: "Bearer user-token" },
        payload: { bookKeys: ["10", "11"] },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data).toEqual({ removed: 2 });
      expect(prisma.bookStatus.deleteMany).toHaveBeenCalledWith({
        where: { userId: 1, bookId: { in: [10, 11] } },
      });
    });

    it("должен пропустить строковые ключи при удалении", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookStatus.deleteMany).mockResolvedValue({ count: 1 } as any);

      const res = await app.inject({
        method: "POST",
        url: "/api/shelf/remove",
        headers: { authorization: "Bearer user-token" },
        payload: { bookKeys: ["10", "curated_x"] },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data).toEqual({ removed: 1 });
      expect(prisma.bookStatus.deleteMany).toHaveBeenCalledWith({
        where: { userId: 1, bookId: { in: [10] } },
      });
    });

    it("должен вернуть removed: 0 на пустой список", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/shelf/remove",
        headers: { authorization: "Bearer user-token" },
        payload: { bookKeys: [] },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data).toEqual({ removed: 0 });
    });
  });

  describe("POST /api/shelf/import", () => {
    it("должен импортировать полку с merge по числовым ключам", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findMany).mockResolvedValueOnce([{ id: 1 }, { id: 2 }] as any);
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({} as any);

      const res = await app.inject({
        method: "POST",
        url: "/api/shelf/import",
        headers: { authorization: "Bearer user-token" },
        payload: {
          items: [
            { bookKey: "1", status: "read" },
            { bookKey: "2", status: "want_to_read" },
          ],
        },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data).toEqual({ imported: 2, skipped: 0 });
      expect(prisma.bookStatus.upsert).toHaveBeenCalledTimes(2);
    });

    it("должен создать книги для строковых ключей с данными", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      resolveSharedBook.mockResolvedValueOnce({ id: 100 });
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({} as any);

      const res = await app.inject({
        method: "POST",
        url: "/api/shelf/import",
        headers: { authorization: "Bearer user-token" },
        payload: {
          items: [
            {
              bookKey: "curated_1_1782461891402",
              status: "read",
              book: { title: "Цирцея", author: "Мадлен Миллер" },
            },
          ],
        },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data).toEqual({ imported: 1, skipped: 0 });
      expect(resolveSharedBook).toHaveBeenCalledWith(
        expect.anything(), 1, expect.objectContaining({ title: "Цирцея", authorId: 23 }),
      );
    });

    it("должен пропустить строковые ключи без данных книги", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findMany).mockResolvedValueOnce([{ id: 1 }] as any);
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({} as any);

      const res = await app.inject({
        method: "POST",
        url: "/api/shelf/import",
        headers: { authorization: "Bearer user-token" },
        payload: {
          items: [
            { bookKey: "1", status: "read" },
            { bookKey: "curated_x", status: "read" }, // нет данных — пропускается
          ],
        },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data).toEqual({ imported: 1, skipped: 0 });
      expect(prisma.bookStatus.upsert).toHaveBeenCalledTimes(1);
    });

    it("должен пропустить импорт при пустом списке", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/shelf/import",
        headers: { authorization: "Bearer user-token" },
        payload: { items: [] },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data).toEqual({ imported: 0, skipped: 0 });
    });

    it("должен вернуть 401 без авторизации", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/shelf/import",
        payload: { items: [{ bookKey: "1", status: "read" }] },
      });

      expect(res.statusCode).toBe(401);
    });
  });
});

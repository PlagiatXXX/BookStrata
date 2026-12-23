import { describe, it, expect, vi, beforeEach } from "vitest";

const { bookTx, resolveSharedBook, findOrCreate } = vi.hoisted(() => ({
  bookTx: {},
  resolveSharedBook: vi.fn(),
  findOrCreate: vi.fn(),
}));
vi.mock("../books/sharedBook.service.js", () => ({ resolveSharedBook }));
vi.mock("../authors/authors.service.js", () => ({
  createAuthorService: () => ({ findOrCreate }),
}));

vi.mock("../../lib/prisma.js", () => {
  const tx = {
    $transaction: vi.fn((run) => run(bookTx)),
    book: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn() },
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
      deleteMany: vi.fn(),
      updateMany: vi.fn(),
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

import { NotFoundError } from "../../lib/errors.js";
import {
  getShelf,
  getShelfBooks,
  setShelfStatus,
  removeShelfStatus,
  removeShelfBooks,
  importShelf,
  updateReadingSession,
  deleteReadingSession,
  clearReadingSessions,
  createReadingSession,
  updatePlannedStartDate,
  getPublicShelfByUsername,
  reorderShelf,
} from "./shelf.service.js";

describe("Shelf Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getShelf", () => {
    it("должен вернуть пустую полку", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookStatus.findMany).mockResolvedValue([]);

      const shelf = await getShelf(1);
      expect(shelf).toEqual([]);
      expect(prisma.bookStatus.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 1 } }),
      );
    });

    it("должен маппить статусы в ShelfEntry", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookStatus.findMany).mockResolvedValue([
        {
          bookId: 10,
          status: "read",
          plannedStartAt: null,
          book: { slug: "anna-karenina" },
        },
        {
          bookId: 11,
          status: "want_to_read",
          plannedStartAt: null,
          book: {
            slug: null,
            editionMatch: { source: "google_books", externalId: "abc" },
          },
        },
      ] as any);

      const shelf = await getShelf(1);
      expect(shelf).toEqual([
        {
          bookId: 10,
          status: "read",
          plannedStartAt: null,
          reason: null,
          slug: "anna-karenina",
        },
        {
          bookId: 11,
          status: "want_to_read",
          plannedStartAt: null,
          reason: null,
          slug: null,
          source: "google_books",
          externalId: "abc",
        },
      ]);
    });
  });

  describe("getShelfBooks", () => {
    it("возвращает количество страниц книги вместе с данными полки", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookStatus.findMany).mockResolvedValue([
        {
          bookId: 10,
          status: "read",
          plannedStartAt: null,
          reason: null,
          sortOrder: 0,
          statusSortOrder: 2,
          createdAt: new Date("2026-01-02T00:00:00.000Z"),
          book: {
            id: 10,
            title: "Дюна",
            author: "Фрэнк Герберт",
            authorRel: { slug: "frank-herbert" },
            coverImageUrl: "/dune.jpg",
            genre: "Фантастика",
            description: null,
            slug: "dune",
            pageCount: 560,
            seriesOrder: 1,
            series: { name: "Хроники Дюны", slug: "dune-series" },
          },
        },
      ] as any);

      await expect(getShelfBooks(1)).resolves.toEqual([
        {
          bookId: 10,
          status: "read",
          plannedStartAt: null,
          reason: null,
          sortOrder: 0,
          statusSortOrder: 2,
          rowStart: false,
          statusRowStart: false,
          createdAt: new Date("2026-01-02T00:00:00.000Z"),
          book: {
            id: 10,
            title: "Дюна",
            author: "Фрэнк Герберт",
            authorSlug: "frank-herbert",
            coverImageUrl: "/dune.jpg",
            genre: "Фантастика",
            description: null,
            slug: "dune",
            pageCount: 560,
            series: { name: "Хроники Дюны", slug: "dune-series", order: 1 },
          },
          readingSessions: [],
        },
      ]);
      expect(prisma.bookStatus.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            book: {
              select: expect.objectContaining({ pageCount: true }),
            },
            readingSessions: expect.objectContaining({
              orderBy: { createdAt: "desc" },
            }),
          }),
        }),
      );
    });
  });

  describe("reorderShelf", () => {
    async function setup() {
      const { prisma } = await import("../../lib/prisma.js");
      // Глобальный порядок полки: read и want_to_read перемешаны
      const all = [
        { bookId: 1, status: "read" },
        { bookId: 2, status: "want_to_read" },
        { bookId: 3, status: "read" },
        { bookId: 4, status: "want_to_read" },
      ];
      vi.mocked(prisma.bookStatus.findMany).mockImplementation(async (args: any) => {
        const status = args?.where?.status;
        return (status ? all.filter((row) => row.status === status) : all) as any;
      });
      vi.mocked(prisma.bookStatus.updateMany).mockResolvedValue({ count: 1 } as any);
      // Мок транзакции: передаём сам мок-prisma как tx (одноразово, иначе
      // реализация протечёт в соседние тесты setShelfStatus/importShelf).
      vi.mocked(prisma.$transaction).mockImplementationOnce(async (cb: any) => cb(prisma));
      return prisma;
    }

    it("во вкладке статуса меняет только statusSortOrder/statusRowStart своего статуса", async () => {
      const prisma = await setup();

      const updated = await reorderShelf(7, [3, 1], "read", [3]);

      expect(updated).toBe(2);
      expect(prisma.bookStatus.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 7, status: "read" },
          orderBy: [
            { statusSortOrder: { sort: "asc", nulls: "last" } },
            { createdAt: "asc" },
          ],
        }),
      );
      expect(prisma.bookStatus.updateMany).toHaveBeenCalledTimes(2);
      expect(prisma.bookStatus.updateMany).toHaveBeenNthCalledWith(1, {
        where: { userId: 7, bookId: 3 },
        data: { statusSortOrder: 0, statusRowStart: true },
      });
      expect(prisma.bookStatus.updateMany).toHaveBeenNthCalledWith(2, {
        where: { userId: 7, bookId: 1 },
        data: { statusSortOrder: 1, statusRowStart: false },
      });
    });

    it("без статуса переупорядочивает всю полку (sortOrder/rowStart)", async () => {
      const prisma = await setup();

      const updated = await reorderShelf(7, [4, 1], undefined, [4]);

      expect(updated).toBe(4);
      expect(prisma.bookStatus.updateMany).toHaveBeenNthCalledWith(1, {
        where: { userId: 7, bookId: 4 },
        data: { sortOrder: 0, rowStart: true },
      });
      expect(prisma.bookStatus.updateMany).toHaveBeenNthCalledWith(2, {
        where: { userId: 7, bookId: 1 },
        data: { sortOrder: 1, rowStart: false },
      });
      expect(prisma.bookStatus.updateMany).toHaveBeenNthCalledWith(3, {
        where: { userId: 7, bookId: 2 },
        data: { sortOrder: 2, rowStart: false },
      });
      expect(prisma.bookStatus.updateMany).toHaveBeenNthCalledWith(4, {
        where: { userId: 7, bookId: 3 },
        data: { sortOrder: 3, rowStart: false },
      });
    });

    it("без rowStartIds не трогает флаги разрывов рядов", async () => {
      const prisma = await setup();

      const updated = await reorderShelf(7, [4, 1]);

      expect(updated).toBe(4);
      expect(prisma.bookStatus.updateMany).toHaveBeenNthCalledWith(1, {
        where: { userId: 7, bookId: 4 },
        data: { sortOrder: 0 },
      });
      expect(prisma.bookStatus.updateMany).toHaveBeenNthCalledWith(2, {
        where: { userId: 7, bookId: 1 },
        data: { sortOrder: 1 },
      });
    });

    it("во вкладке статуса не трогает книги других статусов", async () => {
      const prisma = await setup();

      await reorderShelf(7, [3, 1], "read");

      const calls = vi.mocked(prisma.bookStatus.updateMany).mock.calls;
      const ids = calls.map(
        ([arg]) => (arg as { where: { bookId: number } }).where.bookId,
      );
      expect(ids).toEqual([3, 1]);
    });

    it("игнорирует id, которых нет на полке пользователя, и дубли", async () => {
      const prisma = await setup();

      const updated = await reorderShelf(7, [999, 2, 2, 1]);

      expect(updated).toBe(4);
      expect(prisma.bookStatus.updateMany).not.toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ bookId: 999 }) }),
      );
      expect(prisma.bookStatus.updateMany).toHaveBeenNthCalledWith(1, {
        where: { userId: 7, bookId: 2 },
        data: { sortOrder: 0 },
      });
    });
  });

  describe("getPublicShelfByUsername", () => {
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
      readingSessions: [{
        id: 5,
        startedAt: null,
        finishedAt: null,
        currentPage: null,
        rating: null,
        clientId: "private-client-token",
      }],
    };

    it("закрытая полка для анонима — без записей", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.user.findUnique).mockResolvedValue(closedUser as any);

      const result = await getPublicShelfByUsername("owner77", null);
      expect(result.isPublic).toBe(false);
      if (!result.isPublic) expect(result.entries).toBeUndefined();
    });

    it("закрытая полка для staff — с записями и флагом превью", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.user.findUnique).mockResolvedValue(closedUser as any);
      vi.mocked(prisma.bookStatus.findMany).mockResolvedValue([
        shelfRow,
      ] as any);

      const result = await getPublicShelfByUsername("owner77", {
        userId: 1,
        role: "admin",
      });
      expect(result.isPublic).toBe(false);
      if (!result.isPublic) {
        expect(result.isStaffPreview).toBe(true);
        expect(result.entries).toHaveLength(1);
      }
    });

    it("закрытая полка для владельца — с записями, без staff-превью", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.user.findUnique).mockResolvedValue(closedUser as any);
      vi.mocked(prisma.bookStatus.findMany).mockResolvedValue([
        shelfRow,
      ] as any);

      const result = await getPublicShelfByUsername("owner77", {
        userId: 77,
        role: "user",
      });
      expect(result.isPublic).toBe(false);
      if (!result.isPublic) {
        expect(result.isStaffPreview).toBeFalsy();
        expect(result.entries).toHaveLength(1);
      }
    });

    it("открытая полка видна всем", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.user.findUnique).mockResolvedValue({
        ...closedUser,
        shelfIsPublic: true,
      } as any);
      vi.mocked(prisma.bookStatus.findMany).mockResolvedValue([
        shelfRow,
      ] as any);

      const result = await getPublicShelfByUsername("owner77", null);
      expect(result.isPublic).toBe(true);
      if (result.isPublic) {
        expect(result.entries[0].readingSessions[0].clientId).toBeNull();
      }
    });
  });

  describe("setShelfStatus", () => {
    it("создаёт незавершённую сессию при переходе в статус «Читаю»", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findUnique).mockResolvedValue({ id: 10 } as any);
      vi.mocked(prisma.bookStatus.findUnique).mockResolvedValue(null);
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({
        bookId: 10,
        status: "reading",
        book: { slug: null },
      } as any);
      vi.mocked(prisma.bookReadingSession.findFirst).mockResolvedValue(null);

      await setShelfStatus(1, "10", "reading");

      expect(prisma.bookReadingSession.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          bookId: 10,
          userId: 1,
          startedAt: expect.any(Date),
        }),
      });
    });

    it("завершает текущую сессию при переходе в «Прочитал»", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findUnique).mockResolvedValue({ id: 10 } as any);
      vi.mocked(prisma.bookStatus.findUnique).mockResolvedValue({
        status: "reading",
      } as any);
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({
        bookId: 10,
        status: "read",
        book: { slug: null },
      } as any);
      vi.mocked(prisma.bookReadingSession.findFirst).mockResolvedValue({
        id: 5,
      } as any);

      await setShelfStatus(1, "10", "read");

      expect(prisma.bookReadingSession.update).toHaveBeenCalledWith({
        where: { id: 5 },
        data: { finishedAt: expect.any(Date) },
      });
    });

    it("при смене статуса переносит книгу в конец полки и сбрасывает разрывы рядов", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findUnique).mockResolvedValue({ id: 10 } as any);
      vi.mocked(prisma.bookStatus.findUnique).mockResolvedValue({
        status: "read",
      } as any);
      vi.mocked(prisma.bookStatus.aggregate)
        .mockResolvedValueOnce({ _max: { sortOrder: 4 } } as any)
        .mockResolvedValueOnce({ _max: { statusSortOrder: 2 } } as any);
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({
        bookId: 10,
        status: "reading",
        book: { slug: null },
      } as any);
      vi.mocked(prisma.bookReadingSession.findFirst).mockResolvedValue(null);

      await setShelfStatus(1, "10", "reading");

      expect(prisma.bookStatus.aggregate).toHaveBeenCalledWith({
        where: { userId: 1 },
        _max: { sortOrder: true },
      });
      expect(prisma.bookStatus.aggregate).toHaveBeenCalledWith({
        where: { userId: 1, status: "reading" },
        _max: { statusSortOrder: true },
      });
      expect(prisma.bookStatus.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: expect.objectContaining({
            status: "reading",
            sortOrder: 5,
            statusSortOrder: 3,
            rowStart: false,
            statusRowStart: false,
          }),
        }),
      );
    });

    it("новая книга встаёт в конец и «Всех книг», и своего статуса", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findUnique).mockResolvedValue({ id: 10 } as any);
      vi.mocked(prisma.bookStatus.findUnique).mockResolvedValue(null);
      vi.mocked(prisma.bookStatus.aggregate)
        .mockResolvedValueOnce({ _max: { sortOrder: 4 } } as any)
        .mockResolvedValueOnce({ _max: { statusSortOrder: 2 } } as any);
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({
        bookId: 10,
        status: "read",
        book: { slug: null },
      } as any);

      await setShelfStatus(1, "10", "read");

      expect(prisma.bookStatus.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: {
            bookId: 10,
            userId: 1,
            status: "read",
            sortOrder: 5,
            statusSortOrder: 3,
            rowStart: false,
            statusRowStart: false,
            reason: null,
          },
        }),
      );
    });

    it("должен кинуть NotFoundError если книга не найдена (числовой ключ)", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findUnique).mockResolvedValue(null);

      await expect(setShelfStatus(1, "999", "read")).rejects.toBeInstanceOf(
        NotFoundError,
      );
      expect(prisma.bookStatus.upsert).not.toHaveBeenCalled();
    });

    it("не добавляет архивную книгу по ID даже при наличии данных книги", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findUnique).mockResolvedValueOnce({
        id: 10,
        mergedIntoId: 11,
      } as any);

      await expect(
        setShelfStatus(1, "10", "reading", { title: "Архив" }),
      ).rejects.toBeInstanceOf(NotFoundError);
      expect(prisma.book.findUnique).toHaveBeenCalledWith({
        where: { id: 10 },
        select: expect.objectContaining({ mergedIntoId: true }),
      });
      expect(prisma.bookStatus.upsert).not.toHaveBeenCalled();
      expect(prisma.bookReadingSession.create).not.toHaveBeenCalled();
      expect(resolveSharedBook).not.toHaveBeenCalled();
    });

    describe("updateReadingSession", () => {
      it("обновляет страницу сессии, принадлежащей пользователю", async () => {
        const { prisma } = await import("../../lib/prisma.js");
        vi.mocked(prisma.bookReadingSession.findFirst).mockResolvedValue({
          id: 5,
        } as any);
        vi.mocked(prisma.book.findUnique).mockResolvedValue({
          pageCount: 560,
        } as any);

        await updateReadingSession(1, 10, 5, { currentPage: 120 });

        expect(prisma.bookReadingSession.findFirst).toHaveBeenCalledWith({
          where: { id: 5, bookId: 10, userId: 1 },
          select: { id: true },
        });
        expect(prisma.bookReadingSession.update).toHaveBeenCalledWith({
          where: { id: 5 },
          data: { currentPage: 120 },
        });
      });

      it("не позволяет изменить чужую сессию по известному ID", async () => {
        const { prisma } = await import("../../lib/prisma.js");
        vi.mocked(prisma.bookReadingSession.findFirst).mockResolvedValue(null);

        await expect(updateReadingSession(1, 10, 5, { currentPage: 120 }))
          .rejects.toBeInstanceOf(NotFoundError);
        expect(prisma.bookReadingSession.update).not.toHaveBeenCalled();
      });

      it("не позволяет удалить чужую сессию по известному ID", async () => {
        const { prisma } = await import("../../lib/prisma.js");
        vi.mocked(prisma.bookReadingSession.findFirst).mockResolvedValue(null);

        await expect(deleteReadingSession(1, 10, 5)).rejects.toBeInstanceOf(NotFoundError);
        expect(prisma.bookReadingSession.delete).not.toHaveBeenCalled();
      });

      it("очищает историю только если книга принадлежит полке пользователя", async () => {
        const { prisma } = await import("../../lib/prisma.js");
        vi.mocked(prisma.bookStatus.findUnique).mockResolvedValue(null);

        await expect(clearReadingSessions(1, 10)).rejects.toBeInstanceOf(NotFoundError);
        expect(prisma.bookReadingSession.deleteMany).not.toHaveBeenCalled();
      });

      it("отклоняет прогресс выше количества страниц", async () => {
        const { prisma } = await import("../../lib/prisma.js");
        vi.mocked(prisma.bookReadingSession.findFirst).mockResolvedValue({
          id: 5,
        } as any);
        vi.mocked(prisma.book.findUnique).mockResolvedValue({
          pageCount: 100,
        } as any);

        await expect(
          updateReadingSession(1, 10, 5, { currentPage: 101 }),
        ).rejects.toThrow("Текущая страница больше количества страниц книги");
        expect(prisma.bookReadingSession.update).not.toHaveBeenCalled();
      });
    });

    it("должен кинуть NotFoundError для строкового ключа без данных", async () => {
      const { prisma } = await import("../../lib/prisma.js");

      await expect(
        setShelfStatus(1, "curated_x", "read"),
      ).rejects.toBeInstanceOf(NotFoundError);
      expect(prisma.bookStatus.upsert).not.toHaveBeenCalled();
    });

    it("должен создать запись через upsert", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findUnique).mockResolvedValue({ id: 10 } as any);
      vi.mocked(prisma.bookStatus.findUnique).mockResolvedValue(null);
      vi.mocked(prisma.bookStatus.aggregate).mockResolvedValue(null as any);
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({
        bookId: 10,
        status: "want_to_read",
        book: { slug: null },
      } as any);

      const entry = await setShelfStatus(1, "10", "want_to_read");
      expect(entry).toEqual({
        bookId: 10,
        status: "want_to_read",
        plannedStartAt: null,
        reason: null,
        slug: null,
      });
      expect(prisma.bookStatus.upsert).toHaveBeenCalledWith({
        where: { bookId_userId: { bookId: 10, userId: 1 } },
        create: {
          bookId: 10,
          userId: 1,
          status: "want_to_read",
          sortOrder: 0,
          statusSortOrder: 0,
          rowStart: false,
          statusRowStart: false,
          reason: null,
        },
        update: { status: "want_to_read", reason: null },
        select: {
          bookId: true,
          status: true,
          plannedStartAt: true,
          reason: true,
          book: { select: { slug: true } },
        },
      });
    });

    it("определяет автора до транзакции и передаёт данные книги общему сервису", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      findOrCreate.mockResolvedValueOnce({ id: 17 });
      resolveSharedBook.mockResolvedValueOnce({ id: 42 });
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({
        bookId: 42,
        status: "read",
        book: { slug: "tsirtseya" },
      } as any);

      const book = {
        title: "Цирцея",
        author: "Мадлен Миллер",
        slug: "tsirtseya",
        source: "google_books" as const,
        externalId: "circe-123",
        publishedYear: 2018,
        pageCount: 400,
        coverImageUrl: "/circe.jpg",
        genre: "Фэнтези",
        description: "Роман",
      };
      const entry = await setShelfStatus(
        1,
        "curated_1_1782461891402",
        "read",
        book,
      );

      expect(entry).toEqual({
        bookId: 42,
        status: "read",
        plannedStartAt: null,
        reason: null,
        slug: "tsirtseya",
      });
      expect(findOrCreate).toHaveBeenCalledWith("Мадлен Миллер");
      expect(findOrCreate).toHaveBeenCalledBefore(
        vi.mocked(prisma.$transaction),
      );
      expect(resolveSharedBook).toHaveBeenCalledWith(bookTx, 1, {
        ...book,
        authorId: 17,
      });
      expect(prisma.book.create).not.toHaveBeenCalled();
      expect(prisma.bookStatus.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { bookId_userId: { bookId: 42, userId: 1 } },
        }),
      );
    });

    it("использует полученный ID и не создаёт автора без имени", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      resolveSharedBook.mockResolvedValueOnce({ id: 7 });
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({
        bookId: 7,
        status: "read",
        book: { slug: null },
      } as any);

      const entry = await setShelfStatus(1, "curated_x", "read", {
        title: "Цирцея",
      });

      expect(entry).toEqual({
        bookId: 7,
        status: "read",
        plannedStartAt: null,
        reason: null,
        slug: null,
      });
      expect(prisma.book.create).not.toHaveBeenCalled();
      expect(findOrCreate).not.toHaveBeenCalled();
      expect(resolveSharedBook).toHaveBeenCalledWith(bookTx, 1, {
        title: "Цирцея",
        authorId: null,
      });
      expect(prisma.bookStatus.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { bookId_userId: { bookId: 7, userId: 1 } },
        }),
      );
    });

    it("должен обновить статус при повторной установке (upsert update)", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findUnique).mockResolvedValue({ id: 10 } as any);
      vi.mocked(prisma.bookStatus.findUnique).mockResolvedValue({
        status: "read",
      } as any);
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({
        bookId: 10,
        status: "read",
        book: { slug: "some-slug" },
      } as any);

      const entry = await setShelfStatus(1, "10", "read");
      expect(entry.status).toBe("read");
      expect(entry.slug).toBe("some-slug");
      expect(prisma.bookStatus.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: { status: "read", plannedStartAt: null, reason: null },
        }),
      );
    });

    it("перемещает накопительный голос пользователя при смене статуса", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findUnique).mockResolvedValue({ id: 10 } as any);
      vi.mocked(prisma.bookStatus.findUnique).mockResolvedValue({
        status: "want_to_read",
      } as any);
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({
        bookId: 10,
        status: "reading",
        book: { slug: null },
      } as any);

      await setShelfStatus(1, "10", "reading");

      expect(prisma.bookReadingVote.upsert).toHaveBeenCalledWith({
        where: {
          bookId_sourceKey: {
            bookId: 10,
            sourceKey: "status:user:1",
          },
        },
        create: {
          bookId: 10,
          sourceKey: "status:user:1",
          bucket: "reading",
          userId: 1,
          guestToken: null,
        },
        update: { bucket: "reading" },
      });
    });

    it("не двигает голос при переводе в «Анхол» и не удаляет его при снятии с полки", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findUnique).mockResolvedValue({ id: 10 } as any);
      vi.mocked(prisma.bookStatus.findUnique).mockResolvedValue({
        status: "reading",
      } as any);
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({
        bookId: 10,
        status: "anhol",
        book: { slug: null },
      } as any);

      await setShelfStatus(1, "10", "anhol", undefined, "не зашло");
      expect(prisma.bookReadingVote.upsert).not.toHaveBeenCalled();

      vi.mocked(prisma.bookStatus.deleteMany).mockResolvedValue({ count: 1 } as any);
      await removeShelfStatus(1, 10);
      expect(prisma.bookReadingVote.deleteMany).not.toHaveBeenCalled();
      expect(prisma.bookReadingVote.updateMany).not.toHaveBeenCalled();
    });
  });

  describe("createReadingSession", () => {
    it("создаёт сессию для книги без истории чтения", async () => {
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

      const result = await createReadingSession(1, 10, {
        startedAt: null,
        finishedAt: "2026-01-02T12:00:00.000Z",
        rating: 8.5,
      });

      expect(result.id).toBe(8);
      expect(prisma.bookReadingSession.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            bookId: 10,
            userId: 1,
            startedAt: null,
            finishedAt: new Date("2026-01-02T12:00:00.000Z"),
            rating: 8.5,
          }),
        }),
      );
    });
  });

  describe("updatePlannedStartDate", () => {
    it("сохраняет желаемую дату только для книг в планах", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookStatus.findUnique).mockResolvedValue({
        status: "want_to_read",
      } as any);

      await updatePlannedStartDate(1, 10, "2026-08-01T12:00:00.000Z");

      expect(prisma.bookStatus.update).toHaveBeenCalledWith({
        where: { bookId_userId: { bookId: 10, userId: 1 } },
        data: { plannedStartAt: new Date("2026-08-01T12:00:00.000Z") },
      });
    });
  });

  describe("removeShelfStatus", () => {
    it("должен удалить отметку", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookStatus.deleteMany).mockResolvedValue({
        count: 1,
      } as any);

      await removeShelfStatus(1, 10);
      expect(prisma.bookStatus.deleteMany).toHaveBeenCalledWith({
        where: { bookId: 10, userId: 1 },
      });
    });
  });

  describe("removeShelfBooks", () => {
    it("должен удалить отметки по числовым ключам", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.bookStatus.deleteMany).mockResolvedValue({
        count: 2,
      } as any);

      const result = await removeShelfBooks(1, ["10", "11"]);
      expect(result).toEqual({ removed: 2 });
      expect(prisma.bookStatus.deleteMany).toHaveBeenCalledWith({
        where: { userId: 1, bookId: { in: [10, 11] } },
      });
    });

    it("должен пропустить строковые ключи", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      const result = await removeShelfBooks(1, ["curated_x", "yl_2"]);

      expect(result).toEqual({ removed: 0 });
      expect(prisma.bookStatus.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe("importShelf", () => {
    it("должен вернуть 0 при пустом списке без запросов в БД", async () => {
      const result = await importShelf(1, []);

      expect(result).toEqual({ imported: 0, skipped: 0 });
    });

    it("должен импортировать по числовым ключам", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findMany).mockResolvedValueOnce([
        { id: 1 },
        { id: 2 },
      ] as any);
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({} as any);

      const result = await importShelf(1, [
        { bookKey: "1", status: "read" },
        { bookKey: "2", status: "want_to_read" },
      ]);

      expect(result).toEqual({ imported: 2, skipped: 0 });
      expect(prisma.bookStatus.upsert).toHaveBeenCalledTimes(2);
      expect(prisma.bookReadingVote.upsert).toHaveBeenCalledTimes(2);
      expect(prisma.bookReadingVote.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            bookId_sourceKey: { bookId: 1, sourceKey: "status:user:1" },
          },
          create: expect.objectContaining({ bucket: "read", userId: 1 }),
        }),
      );
    });

    it("импорт не создаёт голос для статуса anhol", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findMany).mockResolvedValueOnce([{ id: 1 }] as any);
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({} as any);

      await importShelf(1, [{ bookKey: "1", status: "anhol", reason: "не моё" }]);

      expect(prisma.bookReadingVote.upsert).not.toHaveBeenCalled();
    });

    it("импортирует только действующие ID и пропускает сессии архивных книг", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findMany).mockResolvedValueOnce([{ id: 1 }] as any);
      const result = await importShelf(7, [
        {
          bookKey: "2",
          status: "read",
          book: { title: "Архив" },
          readingSessions: [
            {
              clientId: "old",
              startedAt: null,
              finishedAt: null,
              currentPage: 42,
              rating: null,
            },
          ],
        },
        { bookKey: "1", status: "read" },
      ]);

      expect(result).toEqual({ imported: 1, skipped: 0 });
      expect(prisma.book.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: { in: expect.arrayContaining([1, 2]) },
            mergedIntoId: null,
          },
        }),
      );
      expect(prisma.bookStatus.upsert).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          where: { bookId_userId: { bookId: 1, userId: 7 } },
        }),
      );
      expect(prisma.bookReadingSession.create).not.toHaveBeenCalled();
      expect(resolveSharedBook).not.toHaveBeenCalled();
    });

    it("импортирует строковый ключ через общий сервис с автором и ID пользователя", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      findOrCreate.mockResolvedValueOnce({ id: 31 });
      resolveSharedBook.mockResolvedValueOnce({ id: 100 });
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({} as any);

      const result = await importShelf(9, [
        {
          bookKey: "curated_1_1782461891402",
          status: "read",
          book: { title: "Цирцея", author: "Мадлен Миллер" },
        },
      ]);

      expect(result).toEqual({ imported: 1, skipped: 0 });
      expect(resolveSharedBook).toHaveBeenCalledWith(bookTx, 9, {
        title: "Цирцея",
        author: "Мадлен Миллер",
        authorId: 31,
      });
      expect(prisma.bookStatus.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { bookId_userId: { bookId: 100, userId: 9 } },
        }),
      );
      expect(prisma.book.create).not.toHaveBeenCalled();
    });

    it("должен пропустить строковые ключи без данных книги", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findMany).mockResolvedValueOnce([{ id: 1 }] as any);
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({} as any);

      const result = await importShelf(1, [
        { bookKey: "1", status: "read" },
        { bookKey: "curated_x", status: "read" },
      ]);

      expect(result).toEqual({ imported: 1, skipped: 0 });
      expect(prisma.bookStatus.upsert).toHaveBeenCalledTimes(1);
    });

    it("skipExisting не перезаписывает книги, уже стоящие на полке", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      vi.mocked(prisma.book.findMany).mockResolvedValueOnce([
        { id: 1 },
        { id: 2 },
      ] as any);
      // Книга 2 уже стоит на полке — её статус должен остаться прежним
      vi.mocked(prisma.bookStatus.findMany).mockResolvedValueOnce([
        { bookId: 2, status: "reading" },
      ] as any);
      vi.mocked(prisma.bookStatus.upsert).mockResolvedValue({} as any);

      const result = await importShelf(
        1,
        [
          { bookKey: "1", status: "read" },
          { bookKey: "2", status: "read" },
        ],
        { skipExisting: true },
      );

      expect(result).toEqual({ imported: 1, skipped: 1 });
      expect(prisma.bookStatus.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 1 } }),
      );
      expect(prisma.bookStatus.upsert).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          where: { bookId_userId: { bookId: 1, userId: 1 } },
        }),
      );
    });

    it("skipExisting пропускает новую строковую книгу, если resolveSharedBook вернул уже стоящий на полке id", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      findOrCreate.mockResolvedValueOnce({ id: 31 });
      resolveSharedBook.mockResolvedValueOnce({ id: 100 });
      vi.mocked(prisma.bookStatus.findMany).mockResolvedValueOnce([
        { bookId: 100, status: "want_to_read" },
      ] as any);

      const result = await importShelf(
        9,
        [
          {
            bookKey: "livelib:/book/1",
            status: "read",
            book: { title: "Дюна", author: "Фрэнк Герберт" },
          },
        ],
        { skipExisting: true },
      );

      expect(result).toEqual({ imported: 0, skipped: 1 });
      expect(prisma.bookStatus.upsert).not.toHaveBeenCalled();
    });
  });
});

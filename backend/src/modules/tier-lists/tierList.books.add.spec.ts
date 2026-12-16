import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  addBooksToTierList,
  linkBooksToTierList,
} from "./tierList.books.service.js";

const { db, tx, resolveSharedBook } = vi.hoisted(() => {
  const bookPlacement = { findMany: vi.fn(), create: vi.fn(), update: vi.fn() };
  const book = { findMany: vi.fn(), create: vi.fn(), update: vi.fn() };
  const tx = { bookPlacement, book };
  const db = {
    ...tx,
    tierList: { findUnique: vi.fn() },
    $transaction: vi.fn(async (run) => run(tx)),
  };
  return { db, tx, resolveSharedBook: vi.fn() };
});

vi.mock("../../lib/prisma.js", () => ({ prisma: db }));
vi.mock("../books/sharedBook.service.js", () => ({ resolveSharedBook }));
vi.mock("../authors/authors.service.js", () => ({
  createAuthorService: () => ({
    findOrCreateMany: async () => new Map([["Orwell", { id: 999 }]]),
  }),
}));
// Пост-обработка обложек ходит в сеть/S3 — в юнит-тестах не нужна
vi.mock("../../lib/external-covers.js", () => ({
  migrateBookCoversByIds: vi.fn(async () => {}),
}));

const book = {
  title: "1984",
  author: "Orwell",
  coverImageUrl: "/personal.jpg",
  thoughts: "Мои мысли",
  externalId: "vol-1",
  source: "google_books" as const,
};

beforeEach(() => {
  vi.resetAllMocks();
  db.tierList.findUnique.mockResolvedValue({ id: "1", userId: 105 });
  db.bookPlacement.findMany.mockResolvedValue([]);
  db.bookPlacement.create.mockImplementation(async ({ data }) => ({
    ...data,
    book: { id: data.bookId },
  }));
  db.bookPlacement.update.mockImplementation(async ({ where, data }) => ({
    ...data,
    book: { id: where.tierListId_bookId.bookId },
  }));

  db.book.findMany.mockResolvedValue([]);
  resolveSharedBook.mockResolvedValue({ id: 7 });
});

describe("addBooksToTierList", () => {
  it("переносит точное издание с полки владельца без повторного поиска по названию", async () => {
    db.book.findMany.mockResolvedValue([{ id: 12 }]);
    const added = await addBooksToTierList("1", [{ ...book, shelfBookId: 12 }]);
    expect(added).toMatchObject([{ bookId: 12 }]);
    expect(resolveSharedBook).not.toHaveBeenCalled();
    expect(db.book.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: { in: [12] },
          mergedIntoId: null,
          statuses: { some: { userId: 105 } },
        },
      }),
    );
  });

  it("отклоняет книгу, которая больше не на полке", async () => {
    await expect(
      addBooksToTierList("1", [{ ...book, shelfBookId: 12 }]),
    ).rejects.toThrow(/полке/);
    expect(db.bookPlacement.create).not.toHaveBeenCalled();
  });
  it("передаёт владельца и данные издания в общий поиск внутри транзакции", async () => {
    const result = await addBooksToTierList("1", [book]);

    expect(resolveSharedBook).toHaveBeenCalledWith(
      tx,
      105,
      expect.objectContaining({
        title: "1984",
        authorId: 999,
        source: "google_books",
        externalId: "vol-1",
      }),
    );
    expect(result).toMatchObject([
      {
        bookId: 7,
        tierListId: "1",
        thoughts: "Мои мысли",
        coverImageUrl: "/personal.jpg",
      },
    ]);
    expect(db.book.update).not.toHaveBeenCalled();
    expect(db.book.create).not.toHaveBeenCalled();
    expect(db.bookPlacement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        include: {
          book: { select: expect.objectContaining({ id: true, title: true }) },
        },
      }),
    );
    expect(
      db.bookPlacement.create.mock.calls[0]![0].include.book.select,
    ).not.toHaveProperty("createdById");
  });

  it("обрабатывает внешнее издание без автора через тот же поиск", async () => {
    resolveSharedBook.mockResolvedValue({ id: 42 });
    const result = await addBooksToTierList("1", [{ ...book, author: null }]);
    expect(result[0]?.book.id).toBe(42);
  });

  it("оставляет одно вхождение на общий ID и назначает ранги без пропусков", async () => {
    resolveSharedBook
      .mockResolvedValueOnce({ id: 7 })
      .mockResolvedValueOnce({ id: 7 })
      .mockResolvedValueOnce({ id: 8 });
    const result = await addBooksToTierList("1", [
      book,
      { ...book, author: null, thoughts: null },
      { ...book, externalId: "vol-2" },
    ]);

    expect(result).toMatchObject([
      { bookId: 7, rank: 0, thoughts: "Мои мысли" },
      { bookId: 8, rank: 1 },
    ]);
    expect(db.bookPlacement.create).toHaveBeenCalledTimes(2);
    expect(db.bookPlacement.update).not.toHaveBeenCalled();
  });

  it("повторное добавление не меняет позицию, обложку и заметки", async () => {
    db.bookPlacement.findMany.mockResolvedValue([{ bookId: 7, rank: 5 }]);
    expect(await addBooksToTierList("1", [book])).toEqual([]);
    expect(db.bookPlacement.update).not.toHaveBeenCalled();
    expect(db.bookPlacement.create).not.toHaveBeenCalled();
  });

  it("возвращает только новое издание без пропуска позиции после дубля", async () => {
    db.bookPlacement.findMany.mockResolvedValue([{ bookId: 7, rank: 5 }]);
    resolveSharedBook
      .mockResolvedValueOnce({ id: 7 })
      .mockResolvedValueOnce({ id: 8 });
    const added = await addBooksToTierList("1", [
      book,
      { ...book, externalId: "other" },
    ]);
    expect(added).toMatchObject([{ bookId: 8, rank: 6 }]);
    expect(db.bookPlacement.update).not.toHaveBeenCalled();
  });

  it("пробрасывает ошибку общего поиска без создания локальной копии", async () => {
    resolveSharedBook.mockRejectedValue(new Error("Ошибка поиска"));
    await expect(addBooksToTierList("1", [book])).rejects.toThrow(
      "Ошибка поиска",
    );
    expect(db.bookPlacement.create).not.toHaveBeenCalled();
    expect(db.book.create).not.toHaveBeenCalled();
  });

  it("передаёт увеличенный таймаут интерактивной транзакции (пакет на сотни книг)", async () => {
    await addBooksToTierList("1", [book]);
    expect(db.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      timeout: 30000,
      maxWait: 10000,
    });
  });
});

describe("linkBooksToTierList", () => {
  it("отклоняет архивную книгу до создания размещений", async () => {
    db.book.findMany.mockImplementation(async ({ where }) =>
      where.mergedIntoId === null ? [{ id: 7 }] : [{ id: 7 }, { id: 8 }],
    );
    await expect(linkBooksToTierList("1", [7, 8])).rejects.toMatchObject({
      statusCode: 400,
    });
    expect(db.bookPlacement.create).not.toHaveBeenCalled();
  });

  it("привязывает опубликованные книги без повторов и без данных создателя", async () => {
    db.book.findMany.mockResolvedValue([{ id: 7 }, { id: 8 }]);
    db.bookPlacement.findMany.mockResolvedValue([{ bookId: 8, rank: 1 }]);
    const result = await linkBooksToTierList("1", [7, 8, 7]);

    expect(db.book.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: "published",
          mergedIntoId: null,
        }),
      }),
    );
    expect(result).toMatchObject([{ bookId: 7, rank: 2 }]);
    expect(db.bookPlacement.create).toHaveBeenCalledTimes(1);
    const { select } = db.bookPlacement.create.mock.calls[0]![0].include.book;
    expect(select).toMatchObject({ id: true, title: true });
    expect(select).not.toHaveProperty("createdById");
  });

  it("передаёт увеличенный таймаут интерактивной транзакции", async () => {
    db.book.findMany.mockResolvedValue([{ id: 7 }]);
    await linkBooksToTierList("1", [7]);
    expect(db.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      timeout: 30000,
      maxWait: 10000,
    });
  });
});

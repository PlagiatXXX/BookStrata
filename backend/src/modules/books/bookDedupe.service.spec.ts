import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  deleteIfOrphaned: vi.fn().mockResolvedValue(true),
}));

vi.mock("../../lib/storage/file-cleanup.js", () => ({
  deleteIfOrphaned: mocks.deleteIfOrphaned,
}));

vi.mock("../../lib/prisma.js", () => ({
  prisma: {
    $transaction: vi.fn(),
    book: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    bookPlacement: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    bookRating: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    bookStatus: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    bookReadingSession: { updateMany: vi.fn() },
    collectionBook: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    celebrityBook: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    bookSlugHistory: {
      create: vi.fn(),
      upsert: vi.fn(),
      updateMany: vi.fn(),
    },
    readingDna: {
      findMany: vi.fn().mockResolvedValue([]),
      update: vi.fn(),
    },
  },
}));

import { prisma } from "../../lib/prisma.js";
import {
  normalizeTitle,
  collectDuplicateGroups,
  pickCanon,
  mergeGroup,
  type DuplicateGroup,
} from "./bookDedupe.service.js";

interface RawBook {
  id: number;
  title: string;
  authorId: number | null;
  userId: number | null;
  slug: string | null;
  coverImageUrl: string;
  description: string | null;
  publishedAt: Date | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  source: string | null;
  externalId: string | null;
  _count: Record<string, number>;
}

const now = new Date("2026-08-13T00:00:00Z");

function rawBook(partial: Partial<RawBook>): RawBook {
  return {
    id: 1,
    title: "Война и мир",
    authorId: 10,
    userId: null,
    slug: null,
    coverImageUrl: "/cover.jpg",
    description: "desc",
    publishedAt: null,
    status: "draft",
    createdAt: now,
    updatedAt: now,
    source: null,
    externalId: null,
    _count: {
      placements: 0,
      ratings: 0,
      statuses: 0,
      collectionBooks: 0,
      celebrityBooks: 0,
      comments: 0,
      likes: 0,
    },
    ...partial,
  };
}

describe("normalizeTitle", () => {
  it("приводит к нижнему регистру, тримит, схлопывает пробелы, ё→е", () => {
    expect(normalizeTitle("  Война и мир  ")).toBe("война и мир");
    expect(normalizeTitle("Ёлка   и    Пень")).toBe("елка и пень");
  });
});

describe("collectDuplicateGroups", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("выбирает только активные книги и не объединяет разные внешние ID по названию", async () => {
    (prisma.book.findMany as any).mockResolvedValue([
      rawBook({ id: 1, source: "google_books", externalId: "a" }),
      rawBook({ id: 2, source: "google_books", externalId: "b" }),
      rawBook({ id: 3, externalId: "c" }),
      rawBook({ id: 4, externalId: "d" }),
    ]);
    expect(await collectDuplicateGroups()).toEqual([]);
    expect(prisma.book.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ mergedIntoId: null }),
      select: expect.objectContaining({ editionMatch: true }),
    }));
  });

  it('учитывает первое внешнее совпадение у опубликованных книг без редакторского ID', async () => {
    (prisma.book.findMany as any).mockResolvedValue([
      { ...rawBook({ id: 1 }), editionMatch: { source: 'google_books', externalId: 'A' } },
      { ...rawBook({ id: 2 }), editionMatch: { source: 'google_books', externalId: 'B' } },
    ]);
    expect(await collectDuplicateGroups()).toEqual([]);
  });

  it("группирует только полные дубли: (source, externalId) и точные (title, authorId)", async () => {
    (prisma.book.findMany as any).mockResolvedValue([
      rawBook({ id: 1, title: "1984", authorId: 5, source: "google_books", externalId: "vol-1" }),
      rawBook({ id: 2, title: "1984", authorId: 5, source: "google_books", externalId: "vol-1" }),
      rawBook({ id: 3, title: "1984", authorId: 5 }),
      rawBook({ id: 4, title: "1984", authorId: 5 }),
      rawBook({ id: 5, title: "1984", authorId: 6 }),
      rawBook({ id: 6, title: "Скотный двор", authorId: 5 }),
    ]);

    const groups = await collectDuplicateGroups();

    expect(groups.length).toBe(2);
    const keys = groups.map((g) => g.key).sort();
    expect(keys).toContain("ext:google_books:vol-1");
    expect(keys).toContain("local:1984:5");
  });

  it("НЕ склеивает вариации названий и разных авторов (Book = издание)", async () => {
    (prisma.book.findMany as any).mockResolvedValue([
      rawBook({ id: 1, title: "Война и мир", authorId: 10 }),
      rawBook({ id: 2, title: "War and Peace", authorId: 10 }),
      rawBook({ id: 3, title: "Война и мир", authorId: 11 }),
    ]);

    const groups = await collectDuplicateGroups();

    expect(groups.length).toBe(0);
  });

  it("без автора и внешнего ID одного названия недостаточно для объединения", async () => {
    (prisma.book.findMany as any).mockResolvedValue([
      rawBook({ id: 1, title: "Аноним", authorId: null }),
      rawBook({ id: 2, title: "Аноним", authorId: null }),
      rawBook({ id: 3, title: "Аноним", authorId: 7 }),
    ]);

    const groups = await collectDuplicateGroups();

    expect(groups).toEqual([]);
  });

  it("НЕ группирует личные книги пользователей (userId != null) — они вне каталога", async () => {
    (prisma.book.findMany as any).mockResolvedValue([
      rawBook({ id: 1, title: "1984", authorId: 5, userId: null }),
      rawBook({ id: 2, title: "1984", authorId: 5, userId: 7 }), // личная книга из тир-листа
      rawBook({ id: 3, title: "1984", authorId: 5, userId: 8 }), // личная книга другого пользователя
    ]);

    const groups = await collectDuplicateGroups();

    // Две личные книги с одним названием НЕ образуют группу дублей каталога
    expect(groups.length).toBe(0);
  });
});

describe("pickCanon", () => {
  const book = (partial: Partial<DuplicateGroup["books"][number]>): DuplicateGroup["books"][number] => ({
    id: 1,
    title: "t",
    authorId: 1,
    userId: null,
    slug: null,
    coverImageUrl: "",
    description: null,
    publishedAt: null,
    status: "draft",
    createdAt: new Date("2020-01-01"),
    updatedAt: new Date("2020-01-01"),
    placementsCount: 0,
    ratingsCount: 0,
    statusesCount: 0,
    collectionBooksCount: 0,
    celebrityBooksCount: 0,
    commentsCount: 0,
    likesCount: 0,
    ...partial,
  });

  it("канон — с большим числом placements (вес *3)", () => {
    const canon = pickCanon([
      book({ id: 1, placementsCount: 1, coverImageUrl: "/a.jpg" }),
      book({ id: 2, placementsCount: 2 }),
    ]);
    expect(canon.id).toBe(2);
  });

  it("при равном score published первее draft", () => {
    const canon = pickCanon([
      book({ id: 1, status: "draft", coverImageUrl: "/a.jpg" }),
      book({ id: 2, status: "published", coverImageUrl: "/b.jpg" }),
    ]);
    expect(canon.id).toBe(2);
  });

  it("при полном равенстве — самый старый createdAt (детерминизм)", () => {
    const canon = pickCanon([
      book({ id: 1, createdAt: new Date("2021-06-01"), coverImageUrl: "/a.jpg", updatedAt: new Date("2021-06-01") }),
      book({ id: 2, createdAt: new Date("2020-01-01"), coverImageUrl: "/b.jpg", updatedAt: new Date("2021-06-01") }),
    ]);
    expect(canon.id).toBe(2);
  });

  it("бросает ошибку на пустой группе", () => {
    expect(() => pickCanon([])).toThrow("пустая группа");
  });
});

describe("mergeGroup", () => {
  const groupBook = (id: number): DuplicateGroup["books"][number] => ({
    id,
    title: `book-${id}`,
    authorId: 1,
    userId: null,
    slug: null,
    coverImageUrl: "/a.jpg",
    description: null,
    publishedAt: null,
    status: "draft",
    createdAt: new Date("2020-01-01"),
    updatedAt: new Date("2020-01-01"),
    placementsCount: 0,
    ratingsCount: 0,
    statusesCount: 0,
    collectionBooksCount: 0,
    celebrityBooksCount: 0,
    commentsCount: 0,
    likesCount: 0,
  });

  const group: DuplicateGroup = { key: "local:book:1", books: [groupBook(1), groupBook(2)] };

  beforeEach(() => {
    vi.clearAllMocks();
    // Дефолты: пустые выборки по всем связям (mergeGroup итерирует findMany)
    (prisma.bookPlacement.findMany as any).mockResolvedValue([]);
    (prisma.bookRating.findMany as any).mockResolvedValue([]);
    (prisma.bookStatus.findMany as any).mockResolvedValue([]);
    (prisma.collectionBook.findMany as any).mockResolvedValue([]);
    (prisma.celebrityBook.findMany as any).mockResolvedValue([]);
    (prisma.bookPlacement.findUnique as any).mockResolvedValue(null);
    (prisma.bookRating.findUnique as any).mockResolvedValue(null);
    (prisma.bookStatus.findUnique as any).mockResolvedValue(null);
    (prisma.collectionBook.findUnique as any).mockResolvedValue(null);
    (prisma.celebrityBook.findUnique as any).mockResolvedValue(null);
    (prisma.$transaction as any).mockImplementation((run: (tx: typeof prisma) => unknown) => run(prisma));
    (prisma.book.findMany as any).mockResolvedValue(group.books.map(({ id, authorId }) => ({ id, authorId, mergedIntoId: null })));
    (prisma.book.findFirst as any).mockResolvedValue(null);
    (prisma.bookStatus.deleteMany as any).mockResolvedValue({ count: 1 });
  });

  it('останавливает старую склейку при появлении редакторского черновика', async () => {
    vi.mocked(prisma.book.findMany).mockResolvedValueOnce([{ id: 1, authorId: 1 }, { id: 2, authorId: 1, editorialDraft: { version: 1 } }] as never);
    await expect(mergeGroup(group)).rejects.toMatchObject({ code: 'editorial_conflict' });
    expect(prisma.book.update).not.toHaveBeenCalled();
  });

  it('при смене автора после формирования группы останавливает автоматическое объединение', async () => {
    (prisma.book.findMany as any).mockResolvedValue([{ id: 1, authorId: 1 }, { id: 2, authorId: 9 }]);
    await expect(mergeGroup(group)).rejects.toMatchObject({ code: 'different_editions' });
    expect(prisma.book.update).not.toHaveBeenCalled();
  });

  it('повторно сверяет внешние совпадения в транзакции', async () => {
    (prisma.book.findMany as any).mockResolvedValue([
      { id: 1, authorId: 1, editionMatch: { source: 'google_books', externalId: 'A' } },
      { id: 2, authorId: 1, source: 'google_books', externalId: 'B' },
    ]);
    await expect(mergeGroup(group)).rejects.toMatchObject({ code: 'different_editions' });
    expect(prisma.book.update).not.toHaveBeenCalled();
  });

  it("переносит placements; при конфликте (канон уже в листе) удаляет строку дубля", async () => {
    (prisma.bookPlacement.findMany as any)
      .mockResolvedValueOnce([
        // dupPlacements (dup.id = 2)
        { tierListId: "tl-1", bookId: 2, tierId: 1, rank: 0 },
        { tierListId: "tl-2", bookId: 2, tierId: null, rank: 1 },
      ])
      .mockResolvedValueOnce([
        // existingPlacements for canon (canon.id = 1)
        { tierListId: "tl-2", coverImageUrl: null }, // tl-2 конфликт
      ]);

    await mergeGroup(group);

    expect(prisma.bookPlacement.update).toHaveBeenCalledTimes(1);
    expect(prisma.bookPlacement.update).toHaveBeenCalledWith({
      where: { tierListId_bookId: { tierListId: "tl-1", bookId: 2 } },
      data: { bookId: 1 },
    });
    // У архивной книги не должно остаться вхождений в листы.
    expect(prisma.bookPlacement.delete).toHaveBeenCalledWith({
      where: { tierListId_bookId: { tierListId: "tl-2", bookId: 2 } },
    });
    expect(prisma.book.delete).not.toHaveBeenCalled();
  });

  it.each([[null, 'заметка'], ['первая', 'первая\n\nзаметка']])('сохраняет личные заметки при совпадении размещений (%s)', async (thoughts, expected) => {
    vi.mocked(prisma.bookPlacement.findMany as any)
      .mockResolvedValueOnce([{ tierListId: 'tl-2', bookId: 2, thoughts: 'заметка' }])
      .mockResolvedValueOnce([{ tierListId: 'tl-2', bookId: 1, thoughts }]);
    await mergeGroup(group);
    expect(prisma.bookPlacement.update).toHaveBeenCalledWith({
      where: { tierListId_bookId: { tierListId: 'tl-2', bookId: 1 } },
      data: { thoughts: expected },
    });
  });

  it("конфликт placement: сохраняет обложку дубля на вхождении канона, если у того её нет", async () => {
    (prisma.bookPlacement.findMany as any)
      .mockResolvedValueOnce([
        // dupPlacements
        { tierListId: "tl-2", bookId: 2, tierId: null, rank: 1, coverImageUrl: "https://s3.example/dup.webp" },
      ])
      .mockResolvedValueOnce([
        // existingPlacements for canon — вхождение без обложки
        { tierListId: "tl-2", coverImageUrl: null },
      ]);

    await mergeGroup(group);

    // Личная обложка не теряется: переносится на строку канона в этом листе
    expect(prisma.bookPlacement.update).toHaveBeenCalledWith({
      where: { tierListId_bookId: { tierListId: "tl-2", bookId: 1 } },
      data: { coverImageUrl: "https://s3.example/dup.webp" },
    });
    expect(prisma.bookPlacement.delete).toHaveBeenCalledWith({
      where: { tierListId_bookId: { tierListId: "tl-2", bookId: 2 } },
    });
    expect(prisma.book.delete).not.toHaveBeenCalled();
  });

  it("переносит личную обложку дубля (userId) в placement — обложка пользователя не теряется", async () => {
    const dup = groupBook(2);
    dup.userId = 7; // личная книга пользователя
    dup.coverImageUrl = "/user-cover.jpg";
    const canon = groupBook(1);
    canon.coverImageUrl = "/catalog-cover.jpg";
    (prisma.bookPlacement.findMany as any)
      .mockResolvedValueOnce([
        // dupPlacements
        { tierListId: "tl-1", bookId: 2, tierId: 1, rank: 0, coverImageUrl: null },
      ])
      .mockResolvedValueOnce([]); // existingPlacements for canon — пусто

    await mergeGroup({ key: "local:book:1", books: [canon, dup] });

    expect(prisma.bookPlacement.update).toHaveBeenCalledWith({
      where: { tierListId_bookId: { tierListId: "tl-1", bookId: 2 } },
      data: { bookId: 1, coverImageUrl: "/user-cover.jpg" },
    });
  });

  it("НЕ перезаписывает обложку placement, если у вхождения уже есть своя", async () => {
    const dup = groupBook(2);
    dup.userId = 7;
    dup.coverImageUrl = "/user-cover.jpg";
    (prisma.bookPlacement.findMany as any)
      .mockResolvedValueOnce([
        // dupPlacements
        { tierListId: "tl-1", bookId: 2, tierId: 1, rank: 0, coverImageUrl: "/my-own.jpg" },
      ])
      .mockResolvedValueOnce([]); // existingPlacements for canon — пусто

    await mergeGroup(group);

    expect(prisma.bookPlacement.update).toHaveBeenCalledWith({
      where: { tierListId_bookId: { tierListId: "tl-1", bookId: 2 } },
      data: { bookId: 1 },
    });
  });

  it("НЕ переносит обложку дубля, если она совпадает с обложкой канона", async () => {
    const dup = groupBook(2);
    dup.userId = 7;
    dup.coverImageUrl = "/same.jpg";
    const canon = groupBook(1);
    canon.coverImageUrl = "/same.jpg";
    (prisma.bookPlacement.findMany as any)
      .mockResolvedValueOnce([
        // dupPlacements
        { tierListId: "tl-1", bookId: 2, tierId: 1, rank: 0, coverImageUrl: null },
      ])
      .mockResolvedValueOnce([]); // existingPlacements for canon — пусто

    await mergeGroup({ key: "local:book:1", books: [canon, dup] });

    expect(prisma.bookPlacement.update).toHaveBeenCalledWith({
      where: { tierListId_bookId: { tierListId: "tl-1", bookId: 2 } },
      data: { bookId: 1 },
    });
  });

  it("НЕ переносит обложку каталогового дубля (userId = null) — канон диктует обложку", async () => {
    const dup = groupBook(2);
    dup.coverImageUrl = "/another-edition.jpg"; // другая обложка издания
    (prisma.bookPlacement.findMany as any)
      .mockResolvedValueOnce([
        // dupPlacements
        { tierListId: "tl-1", bookId: 2, tierId: 1, rank: 0, coverImageUrl: null },
      ])
      .mockResolvedValueOnce([]); // existingPlacements for canon — пусто

    await mergeGroup(group);

    expect(prisma.bookPlacement.update).toHaveBeenCalledWith({
      where: { tierListId_bookId: { tierListId: "tl-1", bookId: 2 } },
      data: { bookId: 1 },
    });
  });

  it("#3394 → #3422 сохраняет обложку, автора записи и ID в архиве, затем копирует свободную пару канону", async () => {
    const canon = { ...groupBook(3422), source: "local", externalId: null, createdById: null };
    const dup = { ...groupBook(3394), source: "google_books", externalId: "vol-3394", createdById: 7, coverImageUrl: "/dup.webp" };
    (prisma.book.findMany as any).mockResolvedValue([canon, dup]);
    await mergeGroup({ key: "manual:3394->3422", books: [canon, dup] }, { forceCanonId: 3422 });
    expect(prisma.book.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { source: 'google_books', externalId: 'vol-3394', mergedIntoId: null, legacyExternalCopy: false },
    }));

    expect(prisma.book.delete).not.toHaveBeenCalled();
    expect(mocks.deleteIfOrphaned).not.toHaveBeenCalled();
    expect(prisma.book.update).toHaveBeenNthCalledWith(1, {
      where: { id: 3394 }, data: { mergedIntoId: 3422, status: "draft", slug: null },
    });
    expect(prisma.book.update).toHaveBeenNthCalledWith(2, {
      where: { id: 3422 }, data: { source: "google_books", externalId: "vol-3394" },
    });
  });

  it.each(["other", null])("не перезаписывает ID канона (%s) и не присваивает занятый ID", async (externalId) => {
    (prisma.book.findMany as any).mockResolvedValue([
      { id: 1, source: "google_books", externalId },
      { id: 2, source: "google_books", externalId: "vol", userId: 7 },
    ]);
    (prisma.book.findFirst as any).mockResolvedValue({ id: 3 });
    await mergeGroup({ ...group, key: "manual:2->1" }, { forceCanonId: 1, allowDifferentEditions: true });
    expect(prisma.book.update).toHaveBeenCalledTimes(1);
    expect(prisma.book.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 2 } }));
  });

  it("не использует архив из устаревшей группы повторно", async () => {
    (prisma.book.findMany as any).mockResolvedValue([{ id: 1 }, { id: 2, mergedIntoId: 3 }]);
    await expect(mergeGroup(group)).rejects.toMatchObject({ code: "already_merged" });
    expect(prisma.book.update).not.toHaveBeenCalled();
  });

  it("отменяет автоматическую склейку, если у кандидатов уже разные ID на момент транзакции", async () => {
    (prisma.book.findMany as any).mockResolvedValue([
      { id: 1, source: "google_books", externalId: "A" },
      { id: 2, source: "google_books", externalId: "B" },
    ]);
    await expect(mergeGroup({ ...group, key: "publish:1" }, { forceCanonId: 1 }))
      .rejects.toMatchObject({ code: "different_editions" });
    expect(prisma.book.update).not.toHaveBeenCalled();
  });

  it("откатывает слияние при остаточных сессиях вместо каскадного удаления", async () => {
    (prisma.bookStatus.findMany as any)
      .mockResolvedValueOnce([{ id: 50, userId: 7, status: "want_to_read" }])
      .mockResolvedValueOnce([{ id: 40, userId: 7, status: "read", readingSessions: [] }]);
    (prisma.bookStatus.deleteMany as any).mockResolvedValueOnce({ count: 0 });
    await expect(mergeGroup(group)).rejects.toMatchObject({ code: "reading_conflict" });
    expect(prisma.bookStatus.update).not.toHaveBeenCalled();
    expect(prisma.bookStatus.delete).not.toHaveBeenCalled();
  });

  it("BookRating: при конфликте пользователя остаётся новейшая оценка", async () => {
    (prisma.bookRating.findMany as any)
      .mockResolvedValueOnce([
        // dupRatings
        { id: 20, bookId: 2, userId: 7, createdAt: new Date("2026-01-10") },
      ])
      .mockResolvedValueOnce([
        // existingRatings for canon
        { id: 10, bookId: 1, userId: 7, createdAt: new Date("2026-01-01") },
      ]);

    await mergeGroup(group);

    // Старая оценка канона удалена, дубль перенесён на канон
    expect(prisma.bookRating.delete).toHaveBeenCalledWith({ where: { id: 10 } });
    expect(prisma.bookRating.update).toHaveBeenCalledWith({
      where: { id: 20 },
      data: { bookId: 1 },
    });
  });

  it("BookRating: если оценка канона новее — дубль удаляется", async () => {
    (prisma.bookRating.findMany as any)
      .mockResolvedValueOnce([
        // dupRatings
        { id: 20, bookId: 2, userId: 7, createdAt: new Date("2026-01-01") },
      ])
      .mockResolvedValueOnce([
        // existingRatings for canon
        { id: 10, bookId: 1, userId: 7, createdAt: new Date("2026-01-10") },
      ]);

    await mergeGroup(group);

    expect(prisma.bookRating.delete).toHaveBeenCalledWith({ where: { id: 20 } });
    expect(prisma.bookRating.update).not.toHaveBeenCalled();
  });

  it("переносит CollectionBook/CelebrityBook; при конфликте удаляет строку дубля", async () => {
    (prisma.collectionBook.findMany as any)
      .mockResolvedValueOnce([
        // dupCollectionBooks
        { id: 30, collectionId: 5, bookId: 2, rank: 0 },
      ])
      .mockResolvedValueOnce([]); // existingCollectionBooks for canon — пусто
    (prisma.celebrityBook.findMany as any)
      .mockResolvedValueOnce([
        // dupCelebrityBooks
        { id: 40, celebrityId: 8, bookId: 2, rank: 1 },
      ])
      .mockResolvedValueOnce([
        // existingCelebrityBooks for canon
        { celebrityId: 8 }, // конфликт
      ]);

    await mergeGroup(group);

    expect(prisma.collectionBook.update).toHaveBeenCalledWith({
      where: { id: 30 },
      data: { bookId: 1 },
    });
    // Конфликтная строка дубля удаляется (канон уже связан).
    expect(prisma.celebrityBook.update).not.toHaveBeenCalled();
    expect(prisma.celebrityBook.delete).toHaveBeenCalledWith({ where: { id: 40 } });
    expect(prisma.book.delete).not.toHaveBeenCalled();
  });

  it("CollectionBook: при конфликте (канон уже в коллекции) удаляет строку дубля", async () => {
    (prisma.collectionBook.findMany as any)
      .mockResolvedValueOnce([
        // dupCollectionBooks
        { id: 31, collectionId: 5, bookId: 2, rank: 0 },
      ])
      .mockResolvedValueOnce([
        // existingCollectionBooks for canon
        { collectionId: 5 }, // конфликт
      ]);

    await mergeGroup(group);

    expect(prisma.collectionBook.update).not.toHaveBeenCalled();
    expect(prisma.collectionBook.delete).toHaveBeenCalledWith({ where: { id: 31 } });
    expect(prisma.book.delete).not.toHaveBeenCalled();
  });

  it("BookStatus: переносит чтение и все сессии до удаления статуса, снимает только конфликтующий clientId", async () => {
    (prisma.bookStatus.findMany as any)
      .mockResolvedValueOnce([
        // dupStatuses
        { id: 50, bookId: 2, userId: 7, status: "reading" },
      ])
      .mockResolvedValueOnce([
        // existingStatuses for canon
        { id: 40, userId: 7, status: "want_to_read", readingSessions: [{ clientId: "same" }, { clientId: null }] },
      ]);

    await mergeGroup(group);

    expect(prisma.bookStatus.update).toHaveBeenCalledWith({
      where: { id: 40 }, data: expect.objectContaining({ status: "reading" }),
    });
    expect(prisma.bookReadingSession.updateMany).toHaveBeenNthCalledWith(1, {
      where: { bookId: 2, userId: 7, clientId: { in: ["same"] } }, data: { clientId: null },
    });
    expect(prisma.bookReadingSession.updateMany).toHaveBeenNthCalledWith(2, {
      where: { bookId: 2, userId: 7 }, data: { bookId: 1 },
    });
    expect(prisma.bookStatus.deleteMany).toHaveBeenCalledWith({ where: { id: 50, readingSessions: { none: {} } } });
    expect(vi.mocked(prisma.bookReadingSession.updateMany).mock.invocationCallOrder[1]).toBeLessThan(
      vi.mocked(prisma.bookStatus.deleteMany).mock.invocationCallOrder[0]!,
    );
    expect(prisma.bookStatus.delete).not.toHaveBeenCalled();
  });

  it("переносит статус без конфликта одним UPDATE (сессии следуют по ON UPDATE CASCADE)", async () => {
    (prisma.bookStatus.findMany as any).mockResolvedValueOnce([{ id: 50, userId: 7, status: "read" }]);
    await mergeGroup(group);
    expect(prisma.bookStatus.update).toHaveBeenCalledWith({ where: { id: 50 }, data: { bookId: 1 } });
    expect(prisma.bookStatus.deleteMany).not.toHaveBeenCalled();
    expect(prisma.bookStatus.delete).not.toHaveBeenCalled();
  });

  it("ошибка переноса сессий прерывает транзакцию до удаления статуса", async () => {
    (prisma.bookStatus.findMany as any)
      .mockResolvedValueOnce([{ id: 50, userId: 7, status: "reading" }])
      .mockResolvedValueOnce([{ id: 40, userId: 7, status: "read", readingSessions: [] }]);
    (prisma.bookReadingSession.updateMany as any).mockRejectedValueOnce(new Error("session failure"));
    await expect(mergeGroup(group)).rejects.toThrow("session failure");
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.bookStatus.deleteMany).not.toHaveBeenCalled();
    expect(prisma.bookStatus.delete).not.toHaveBeenCalled();
  });

  it("проставляет mergedIntoId для аудита", async () => {
    await mergeGroup(group);

    expect(prisma.book.update).toHaveBeenCalledWith({
      where: { id: 2 },
      data: { mergedIntoId: 1, status: "draft", slug: null },
    });
  });

  it("forceCanonId: канон — явно указанная книга, даже если pickCanon выбрал бы другую", async () => {
    // Равные по score книги: pickCanon выбрал бы #1 (стабильный порядок),
    // но админ указал #2 — его выбор имеет приоритет (фикс бага «Ртути»)
    await mergeGroup(group, { forceCanonId: 2 });

    expect(prisma.book.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { mergedIntoId: 2, status: "draft", slug: null },
    });
  });

  it("НЕ поглощает published-книгу черновиком (дубль пропускается)", async () => {
    const g: DuplicateGroup = {
      key: "local:book:1",
      books: [groupBook(1), { ...groupBook(2), status: "published" }],
    };

    await mergeGroup(g, { forceCanonId: 1 });

    // Дубль #2 (published) в канон #1 (draft) не слит: ни mergedIntoId, ни удаления
    expect(prisma.book.update).not.toHaveBeenCalled();
    expect(prisma.book.delete).not.toHaveBeenCalled();
  });

  it("slug поглощаемой книги пишется в slugHistory канона (301)", async () => {
    const g: DuplicateGroup = {
      key: "local:book:1",
      books: [
        { ...groupBook(1), slug: "rtut-kelly-hart" },
        { ...groupBook(2), slug: "rtut-kelli-hart" },
      ],
    };

    await mergeGroup(g);

    expect(prisma.bookSlugHistory.upsert).toHaveBeenCalledWith({
      where: { oldSlug: "rtut-kelli-hart" },
      create: { oldSlug: "rtut-kelli-hart", bookId: 1 },
      update: { bookId: 1 },
    });
  });

  it("если у канона нет slug — забирает slug дубля (URL не теряется)", async () => {
    const g: DuplicateGroup = {
      key: "local:book:1",
      books: [groupBook(1), { ...groupBook(2), slug: "rtut-kelli-hart" }],
    };

    await mergeGroup(g);

    expect(prisma.book.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { slug: "rtut-kelli-hart" },
    });
  });

  it("одинаковые slug канона и дубля не пишутся в историю", async () => {
    const g: DuplicateGroup = {
      key: "local:book:1",
      books: [
        { ...groupBook(1), slug: "rtut" },
        { ...groupBook(2), slug: "rtut" },
      ],
    };

    await mergeGroup(g);

    expect(prisma.bookSlugHistory.upsert).not.toHaveBeenCalled();
  });

  it("переносит ссылки и снимки книг в reading_dna с дубля на канон при склейке", async () => {
    const g: DuplicateGroup = {
      key: "local:book:1",
      books: [
        { ...groupBook(1), title: "Канон", coverImageUrl: "https://bookstrata.ru/canon.webp", status: "published" },
        { ...groupBook(2), title: "черновик", coverImageUrl: "", status: "draft" },
      ],
    };

    (prisma.readingDna.findMany as any).mockResolvedValue([
      {
        id: 10,
        favoriteBookIds: [2, 55],
        kryptoniteBookId: 2,
        favoriteBooks: [
          { title: "черновик", bookId: 2 },
          { title: "Другая книга", author: "Автор", bookId: 55, coverImageUrl: "https://bookstrata.ru/55.webp" },
        ],
        kryptoniteBook: { title: "черновик", bookId: 2 },
      },
    ]);

    await mergeGroup(g, { forceCanonId: 1 });

    expect(prisma.readingDna.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: expect.objectContaining({
        favoriteBookIds: [1, 55],
        kryptoniteBookId: 1,
        favoriteBooks: [
          {
            title: "Канон",
            bookId: 1,
            coverImageUrl: "https://bookstrata.ru/canon.webp",
          },
          {
            title: "Другая книга",
            author: "Автор",
            bookId: 55,
            coverImageUrl: "https://bookstrata.ru/55.webp",
          },
        ],
        kryptoniteBook: {
          title: "Канон",
          bookId: 1,
          coverImageUrl: "https://bookstrata.ru/canon.webp",
        },
      }),
    });
  });
});

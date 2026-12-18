import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    bookReadingVote: {
      groupBy: vi.fn(),
      upsert: vi.fn(),
      findMany: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    $executeRaw: vi.fn(),
  },
}));

vi.mock("../../lib/prisma.js", () => ({ prisma: mockPrisma }));

import {
  castGuestReadingVote,
  castUserReadingVote,
  claimGuestReadingVotes,
  getReadingStatusCounts,
  isReadingVoteBucket,
  statusGuestSourceKey,
  statusUserSourceKey,
  syncBookReadingVotes,
  tierListUserSourceKey,
} from "./bookReadingVotes.service.js";

describe("bookReadingVotes.service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.bookReadingVote.groupBy.mockResolvedValue([]);
    mockPrisma.$executeRaw.mockResolvedValue(0);
  });

  it("строит ключи источников", () => {
    expect(statusUserSourceKey(42)).toBe("status:user:42");
    expect(statusGuestSourceKey("guest-token")).toBe("status:guest:guest-token");
    expect(tierListUserSourceKey(7)).toBe("tierlist:user:7");
  });

  it("isReadingVoteBucket допускает только три отображаемых статуса", () => {
    expect(isReadingVoteBucket("want_to_read")).toBe(true);
    expect(isReadingVoteBucket("reading")).toBe(true);
    expect(isReadingVoteBucket("read")).toBe(true);
    expect(isReadingVoteBucket("anhol")).toBe(false);
    expect(isReadingVoteBucket("unknown")).toBe(false);
  });

  it("getReadingStatusCounts маппит bucket'ы и подставляет нули для отсутствующих", async () => {
    mockPrisma.bookReadingVote.groupBy.mockResolvedValue([
      { bucket: "reading", _count: { _all: 3 } },
      { bucket: "read", _count: { _all: 5 } },
    ]);

    const counts = await getReadingStatusCounts(10);

    expect(counts).toEqual({ wantToRead: 0, reading: 3, read: 5 });
    expect(mockPrisma.bookReadingVote.groupBy).toHaveBeenCalledWith({
      by: ["bucket"],
      where: { bookId: 10 },
      _count: { _all: true },
    });
  });

  it("castGuestReadingVote создаёт/перемещает гостевой голос и возвращает счётчики", async () => {
    mockPrisma.bookReadingVote.groupBy.mockResolvedValue([
      { bucket: "reading", _count: { _all: 1 } },
    ]);

    const counts = await castGuestReadingVote(10, "guest-token", "reading");

    expect(mockPrisma.bookReadingVote.upsert).toHaveBeenCalledWith({
      where: {
        bookId_sourceKey: {
          bookId: 10,
          sourceKey: "status:guest:guest-token",
        },
      },
      create: {
        bookId: 10,
        sourceKey: "status:guest:guest-token",
        bucket: "reading",
        userId: null,
        guestToken: "guest-token",
      },
      update: { bucket: "reading", guestToken: "guest-token" },
    });
    expect(counts).toEqual({ wantToRead: 0, reading: 1, read: 0 });
  });

  it("castUserReadingVote перемещает голос пользователя без удаления", async () => {
    await castUserReadingVote(10, 42, "read");

    expect(mockPrisma.bookReadingVote.upsert).toHaveBeenCalledWith({
      where: {
        bookId_sourceKey: {
          bookId: 10,
          sourceKey: "status:user:42",
        },
      },
      create: {
        bookId: 10,
        sourceKey: "status:user:42",
        bucket: "read",
        userId: 42,
        guestToken: null,
      },
      update: { bucket: "read" },
    });
    expect(mockPrisma.bookReadingVote.deleteMany).not.toHaveBeenCalled();
  });

  it("syncBookReadingVotes идемпотентно досчитывает полку и тир-листы, не удаляя голоса", async () => {
    await syncBookReadingVotes(10, { title: "Война и мир", author: "Лев Толстой" });

    expect(mockPrisma.$executeRaw).toHaveBeenCalledTimes(2);
    expect(mockPrisma.bookReadingVote.deleteMany).not.toHaveBeenCalled();

    const statusSql = mockPrisma.$executeRaw.mock.calls[0][0].join(" ");
    expect(statusSql).toContain('INSERT INTO "book_reading_votes"');
    expect(statusSql).toContain('FROM "book_statuses"');
    expect(statusSql).toContain("status:user:");
    expect(statusSql).toContain("'want_to_read', 'reading', 'read'");
    expect(statusSql).toContain("ON CONFLICT");
    expect(statusSql).toContain("DO UPDATE");
    expect(statusSql).not.toContain("DELETE");
    expect(mockPrisma.$executeRaw.mock.calls[0]).toContain(10);

    const tierSql = mockPrisma.$executeRaw.mock.calls[1][0].join(" ");
    expect(tierSql).toContain('INSERT INTO "book_reading_votes"');
    expect(tierSql).toContain('FROM "tier_lists"');
    expect(tierSql).toContain("tierlist:user:");
    expect(tierSql).toContain("DO NOTHING");
    expect(tierSql).not.toContain("DELETE");
    expect(tierSql).toContain("regexp_replace");
    expect(mockPrisma.$executeRaw.mock.calls[1]).toContain("война и мир");
    expect(mockPrisma.$executeRaw.mock.calls[1]).toContain("лев толстой");
  });

  it("syncBookReadingVotes для книги без автора передаёт null в проверку автора", async () => {
    await syncBookReadingVotes(11, { title: "Без автора", author: null });

    expect(mockPrisma.$executeRaw.mock.calls[1]).toContain(null);
  });

  it("claimGuestReadingVotes переносит только голоса без дубля у аккаунта", async () => {
    mockPrisma.bookReadingVote.findMany
      .mockResolvedValueOnce([
        { id: 1, bookId: 10 },
        { id: 2, bookId: 11 },
      ])
      .mockResolvedValueOnce([{ bookId: 11 }]);
    mockPrisma.bookReadingVote.updateMany.mockResolvedValue({ count: 1 });

    const result = await claimGuestReadingVotes(42, "guest-token");

    expect(result).toEqual({ moved: 1 });
    expect(mockPrisma.bookReadingVote.findMany).toHaveBeenNthCalledWith(1, {
      where: {
        sourceKey: "status:guest:guest-token",
        guestToken: "guest-token",
      },
      select: { id: true, bookId: true },
    });
    expect(mockPrisma.bookReadingVote.findMany).toHaveBeenNthCalledWith(2, {
      where: {
        sourceKey: "status:user:42",
        userId: 42,
        bookId: { in: [10, 11] },
      },
      select: { bookId: true },
    });
    expect(mockPrisma.bookReadingVote.updateMany).toHaveBeenCalledWith({
      where: { id: { in: [1] } },
      data: {
        sourceKey: "status:user:42",
        userId: 42,
        guestToken: null,
      },
    });
    expect(mockPrisma.bookReadingVote.deleteMany).not.toHaveBeenCalled();
  });

  it("claimGuestReadingVotes ничего не делает при отсутствии гостевых голосов", async () => {
    mockPrisma.bookReadingVote.findMany.mockResolvedValueOnce([]);

    expect(await claimGuestReadingVotes(42, "guest-token")).toEqual({ moved: 0 });
    expect(mockPrisma.bookReadingVote.updateMany).not.toHaveBeenCalled();
  });
});

import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock Prisma
vi.mock("../../lib/prisma.js", () => ({
  prisma: {
    tierList: {
      findUniqueOrThrow: vi.fn(),
      create: vi.fn(),
    },
    book: {
      create: vi.fn(),
    },
    bookPlacement: {
      create: vi.fn(),
    },
    $transaction: vi.fn((cb) => cb(prismaMock)),
  },
}));

const prismaMock = {
  tierList: {
    create: vi.fn(),
    update: vi.fn(),
  },
  book: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
  },
  bookPlacement: {
    create: vi.fn(),
  },
};

import { prisma } from "../../lib/prisma.js";
import { forkTierList } from "./tierList.fork.service.js";

describe("Tier List forkTierList BOLA Security Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Re-bind prismaMock to the transaction mock for each test
    (prisma.$transaction as any).mockImplementation((cb: any) => cb(prismaMock));
  });

  it("should NOT allow forking a private tier list that belongs to another user", async () => {
    const victimTierListId = 1;
    const attackerUserId = 999;
    const victimUserId = 42;

    // Mock the original tier list as PRIVATE and belonging to the victim
    (prisma.tierList.findUniqueOrThrow as any).mockResolvedValue({
      id: victimTierListId,
      userId: victimUserId,
      title: "Secret List",
      isPublic: false,
      tiers: [],
      placements: [],
    });

    // Mock the creation of the new tier list
    prismaMock.tierList.create.mockResolvedValue({
      id: 102,
      userId: attackerUserId,
      title: "Secret List (копия)",
      tiers: []
    });

    // In a vulnerable version, this succeeds (NO ERROR).
    // In a secured version, this should throw Forbidden (403).
    await expect(forkTierList(victimTierListId, attackerUserId)).rejects.toThrow("Forbidden");

    // Create should not have been called
    expect(prismaMock.tierList.create).not.toHaveBeenCalled();
  });

  it("should allow forking a public tier list that belongs to another user", async () => {
    const victimTierListId = 2;
    const attackerUserId = 999;
    const victimUserId = 42;

    // Mock the original tier list as PUBLIC
    (prisma.tierList.findUniqueOrThrow as any).mockResolvedValue({
      id: victimTierListId,
      userId: victimUserId,
      title: "Public List",
      isPublic: true,
      tiers: [],
      placements: [],
    });

    // Mock the creation of the new tier list
    prismaMock.tierList.create.mockResolvedValue({
        id: 100,
        userId: attackerUserId,
        title: "Public List (копия)",
        tiers: []
    });

    await forkTierList(victimTierListId, attackerUserId);

    expect(prismaMock.tierList.create).toHaveBeenCalled();
  });

  it("should allow forking your own private tier list", async () => {
    const userId = 42;
    const tierListId = 3;

    // Mock the original tier list as PRIVATE but belonging to the same user
    (prisma.tierList.findUniqueOrThrow as any).mockResolvedValue({
      id: tierListId,
      userId: userId,
      title: "My Private List",
      isPublic: false,
      tiers: [],
      placements: [],
    });

    prismaMock.tierList.create.mockResolvedValue({
        id: 101,
        userId: userId,
        title: "My Private List (копия)",
        tiers: []
    });

    await forkTierList(tierListId, userId);

    expect(prismaMock.tierList.create).toHaveBeenCalled();
  });

  it("ссылается на исходный draft даже при наличии другой книги с тем же внешним ID", async () => {
    const userId = 7;

    (prisma.tierList.findUniqueOrThrow as any).mockResolvedValue({
      id: "10",
      userId: 99,
      title: "Public List",
      isPublic: true,
      tiers: [{ id: 1, title: "S", color: "#ffffff", rank: 0 }],
      placements: [{
        tierId: 1,
        rank: 0,
        thoughts: null,
        bookId: 321,
        book: {
          id: 321,
          mergedIntoId: null,
          title: "Война и мир",
          author: "Толстой",
          authorId: 5,
          coverImageUrl: "u",
          description: "d",
          genre: null,
          tags: [],
          publishedYear: 1869,
          externalId: "abc",
          source: "google_books",
          userId: 99,
          status: "draft",
        },
      }],
    });

    prismaMock.tierList.create.mockResolvedValue({
      id: 200,
      userId,
      title: "Public List (копия)",
      tiers: [{ id: 11, title: "S", color: "#ffffff", rank: 0 }],
    });

    // У форкающего УЖЕ есть своя книга с тем же внешним ID
    (prismaMock.book.findFirst as any).mockResolvedValue({ id: 555 });
    prismaMock.book.findMany.mockResolvedValue([]);

    await forkTierList("10", userId);

    expect(prismaMock.book.findFirst).not.toHaveBeenCalled();
    expect(prismaMock.book.create).not.toHaveBeenCalled();
    expect(prismaMock.tierList.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          placements: expect.objectContaining({
            create: [expect.objectContaining({
              book: { connect: { id: 321 } }, tier: { connect: { id: 11 } },
            })],
          }),
        }),
      }),
    );
  });

  it("сохраняет мысли и личную обложку в копии вхождения общего draft", async () => {
    const userId = 8;

    (prisma.tierList.findUniqueOrThrow as any).mockResolvedValue({
      id: "11",
      userId: 99,
      title: "Public List 2",
      isPublic: true,
      tiers: [],
      placements: [{
        tierId: null,
        rank: 0,
        thoughts: "мысль",
        coverImageUrl: "custom.jpg",
        bookId: 456,
        book: {
          id: 456,
          mergedIntoId: null,
          title: "Анна Каренина",
          author: "Толстой",
          authorId: 5,
          coverImageUrl: "u",
          description: "d",
          genre: null,
          tags: [],
          publishedYear: 1877,
          externalId: "xyz",
          source: "google_books",
          userId: 99,
          status: "draft",
        },
      }],
    });

    prismaMock.tierList.create.mockResolvedValue({
      id: 201,
      userId,
      title: "Public List 2 (копия)",
      tiers: [],
    });

    // Своей книги нет
    (prismaMock.book.findFirst as any).mockResolvedValue(null);
    prismaMock.book.findMany.mockResolvedValue([]);

    await forkTierList("11", userId);

    expect(prismaMock.tierList.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          placements: expect.objectContaining({
            create: [
              expect.objectContaining({
                book: { connect: { id: 456 } },
                thoughts: "мысль",
                coverImageUrl: "custom.jpg",
              }),
            ],
          }),
        }),
      }),
    );
  });

  it("пропускает архивную книгу и сохраняет ссылку на опубликованную книгу без автора", async () => {
    const userId = 8;

    (prisma.tierList.findUniqueOrThrow as any).mockResolvedValue({
      id: "12",
      userId: 99,
      title: "Public Published List",
      isPublic: true,
      tiers: [],
      placements: [{
        tierId: null,
        rank: 0,
        thoughts: "мысль",
        bookId: 777,
        book: {
          id: 777,
          mergedIntoId: null,
          title: "Книга без автора",
          author: null,
          authorId: null,
          coverImageUrl: "u",
          description: "d",
          genre: null,
          tags: [],
          publishedYear: 2020,
          externalId: null,
          source: null,
          userId: null,
          status: "published",
        },
      }, {
        tierId: null,
        rank: 1,
        bookId: 888,
        book: { id: 888, mergedIntoId: 777, status: "draft", title: "Архивная книга" },
      }],
    });

    prismaMock.tierList.create.mockResolvedValue({
      id: 202,
      userId,
      title: "Public Published List (копия)",
      tiers: [],
    });

    await forkTierList("12", userId);

    expect(prismaMock.book.create).not.toHaveBeenCalled();
    expect(prismaMock.tierList.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          placements: expect.objectContaining({
            create: [
              expect.objectContaining({
                book: { connect: { id: 777 } },
              }),
            ],
          }),
        }),
      }),
    );
  });
});

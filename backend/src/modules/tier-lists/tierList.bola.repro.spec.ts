import { describe, it, expect, vi, beforeEach } from "vitest";
import { prisma } from "../../lib/prisma.js";
import * as service from "./tierList.service.js";

vi.mock("../../lib/prisma.js", () => {
  const prismaMock = {
    $transaction: vi.fn(async (arg: any) =>
      typeof arg === "function" ? arg(prismaMock) : Promise.all(arg),
    ),
    tierList: {
      findUnique: vi.fn().mockResolvedValue({ id: "1" }),
    },
    book: { count: vi.fn().mockResolvedValue(1) },
    bookPlacement: {
      findMany: vi.fn().mockResolvedValue([]),
      update: vi.fn().mockResolvedValue({}),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      createMany: vi.fn().mockResolvedValue({ count: 1 }),
      count: vi.fn(),
    },
    tier: {
      count: vi.fn(),
    },
  };
  return { prisma: prismaMock };
});

describe("Tier List BOLA Reproduction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("перед добавлением размещения проверяет, что общая книга активна", async () => {
    const myTierListId = "1";
    const sharedBookId = 999;

    const placements = [
      { bookId: sharedBookId, tierId: null, rank: 0 }
    ];

    await service.updatePlacements(myTierListId, placements);

    expect(prisma.book.count).toHaveBeenCalledWith({ where: { id: { in: [sharedBookId] }, mergedIntoId: null } });
    expect(prisma.bookPlacement.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.arrayContaining([
        expect.objectContaining({ bookId: sharedBookId })
      ])
    }));
  });
});

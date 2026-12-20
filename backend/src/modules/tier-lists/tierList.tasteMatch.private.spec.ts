import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  resolveTierListId: vi.fn(),
  findUserTierListIds: vi.fn(),
  tierListFindUnique: vi.fn(),
  placementFindMany: vi.fn(),
}));

vi.mock("../../lib/storage/file-cleanup.js", () => ({ deleteIfOrphaned: vi.fn() }));
vi.mock("../../lib/cache.js", () => ({ getFromCache: vi.fn(), setToCache: vi.fn() }));
vi.mock("./tierList.utils.js", () => ({
  resolveTierListId: mocks.resolveTierListId,
  tierListRepository: { findUserTierListIds: mocks.findUserTierListIds },
  prisma: {
    tierList: { findUnique: mocks.tierListFindUnique },
    bookPlacement: { findMany: mocks.placementFindMany },
  },
}));

import { getTierListTasteMatch } from "./tierList.crud.service.js";

describe("getTierListTasteMatch private-list access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolveTierListId.mockResolvedValue("private-list-id");
    mocks.tierListFindUnique.mockResolvedValue({
      id: "private-list-id",
      userId: 22,
      isPublic: false,
      tiers: [],
      placements: [],
    });
  });

  it("does not reveal size or matches for another user's private list", async () => {
    await expect(getTierListTasteMatch("private-list-id", 11)).rejects.toThrow("Tier list not found");
    expect(mocks.placementFindMany).not.toHaveBeenCalled();
    expect(mocks.findUserTierListIds).not.toHaveBeenCalled();
  });

  it("allows the owner to calculate taste-match for their private list", async () => {
    mocks.findUserTierListIds.mockResolvedValue([]);

    await expect(getTierListTasteMatch("private-list-id", 22)).resolves.toMatchObject({
      totalBooks: 0,
      matches: [],
    });
  });

  it("allows staff (admin/moderator) to preview taste-match of another user's private list", async () => {
    mocks.findUserTierListIds.mockResolvedValue([]);

    await expect(
      getTierListTasteMatch("private-list-id", 11, { isStaffViewer: true }),
    ).resolves.toMatchObject({
      totalBooks: 0,
      matches: [],
    });
    expect(mocks.findUserTierListIds).toHaveBeenCalledWith(11);
  });
});

import { prisma, tierListRepository } from "./tierList.utils.js";
import { AuthorizationError } from "../../lib/errors.js";
import { createLogger } from "../../lib/logger.js";
import { generateUniqueSlug } from "../../utils/slugify.js";

const logger = createLogger("TierListsFork", { color: "cyan" });

export async function forkTierList(id: string, userId: number) {
  logger.debug("forkTierList вызван", { id, userId });

  const original = await tierListRepository.getForkSource(id);

  if (!original.isPublic && original.userId !== userId) {
    logger.warn("Security Alert: Attempt to fork private tier list", {
      originalId: id,
      requesterUserId: userId,
      ownerUserId: original.userId,
    });
    throw new AuthorizationError("Forbidden");
  }

  return prisma.$transaction(async (tx) => {
    const newTitle = original.title;
    const slug = generateUniqueSlug(newTitle, crypto.randomUUID());
    const newTierList = await tx.tierList.create({
      data: {
        userId,
        title: newTitle,
        slug,
        description: original.description ?? null,
        isPublic: true,
        publishedAt: new Date(),
        originalTierListId: original.id,
        tiers: {
          create: original.tiers.map((tier) => ({
            title: tier.title,
            color: tier.color,
            rank: tier.rank,
          })),
        },
      },
      include: {
        tiers: {
          orderBy: { rank: "asc" },
        },
      },
    });

    const tierMap = new Map<number, number>();
    if (newTierList.tiers.length === original.tiers.length) {
      original.tiers.forEach((oldTier, index) => {
        const newTier = newTierList.tiers[index];
        if (!newTier) return;
        tierMap.set(oldTier.id, newTier.id);
      });
    }

    const placementCreates = [];
    for (const placement of original.placements) {
      if (placement.book.mergedIntoId != null) continue;

      const mappedTierId =
        placement.tierId === null ? null : tierMap.get(placement.tierId);

      if (placement.tierId !== null && mappedTierId === undefined) {
        throw new Error(
          `Mapped tier ID not found for source tier ID: ${placement.tierId}`,
        );
      }

      placementCreates.push({
        rank: placement.rank,
        ...(mappedTierId != null && { tier: { connect: { id: mappedTierId } } }),
        thoughts: placement.thoughts ?? null,
        coverImageUrl: placement.coverImageUrl ?? null,
        book: { connect: { id: placement.book.id } },
      });
    }

    await tx.tierList.update({
      where: { id: newTierList.id },
      data: {
        placements: {
          create: placementCreates,
        },
      },
    });

    logger.info("Тир-лист успешно скопирован (forked)", {
      originalId: id,
      newId: newTierList.id,
      userId,
    });

    return newTierList;
  });
}

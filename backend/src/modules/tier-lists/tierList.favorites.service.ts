import { prisma } from "./tierList.utils.js";
import { AppError } from "../../lib/errors.js";
import { ErrorCodes } from "../../lib/api-response.js";
import { generateUniqueSlug, slugify } from "../../utils/slugify.js";
import { isPrismaP2002 } from "../../lib/slug.js";
import { DEFAULT_TIER_LIST_TIERS } from "../../repositories/tier-list.repository.js";

// Системная подборка «Мои любимые книги»: агрегация книг из верхних тиров
// (минимальный rank) тир-листов пользователя, дедуп по книге.

export interface FavoritesPreview {
  totalBooks: number;
  totalLists: number;
  covers: string[];
  years: number[];
  existingListId: string | null;
}

export interface CollectFavoritesResult {
  id: string;
  slug: string | null;
  created: boolean;
  booksCount: number;
}

interface FavoriteBookEntry {
  bookId: number;
  count: number;
  lastPlacedAt: Date;
  coverImageUrl: string | null;
}

const FAVORITES_SYSTEM_KIND = "favorites";

/** Существующий системный лист подборки для скоупа (год или null), самый свежий по updatedAt */
async function findExistingFavoritesList(userId: number, year?: number) {
  return prisma.tierList.findFirst({
    where: { userId, systemKind: FAVORITES_SYSTEM_KIND, year: year ?? null },
    orderBy: { updatedAt: "desc" },
    select: { id: true, slug: true },
  });
}

/**
 * Агрегация: книги из верхних тиров (min rank, может быть несколько тиров
 * с одинаковым min) листов пользователя в скоупе, сгруппированные по книге.
 * Системные листы (systemKind='favorites') источниками не являются.
 */
async function collectFavoriteBooks(
  userId: number,
  year?: number,
): Promise<{ books: FavoriteBookEntry[]; totalLists: number }> {
  const lists = await prisma.tierList.findMany({
    where: {
      userId,
      systemKind: null,
      ...(year
        ? {
            createdAt: {
              gte: new Date(Date.UTC(year, 0, 1)),
              lt: new Date(Date.UTC(year + 1, 0, 1)),
            },
          }
        : {}),
    },
    select: { id: true },
  });
  const listIds = lists.map((l) => l.id);
  if (listIds.length === 0) {
    return { books: [], totalLists: 0 };
  }

  const mins = await prisma.tier.groupBy({
    by: ["tierListId"],
    where: { tierListId: { in: listIds } },
    _min: { rank: true },
  });
  const topTierConditions = mins
    .filter((m) => m._min.rank !== null)
    .map((m) => ({ tierListId: m.tierListId, rank: m._min.rank as number }));
  if (topTierConditions.length === 0) {
    return { books: [], totalLists: 0 };
  }

  const topTiers = await prisma.tier.findMany({
    where: { OR: topTierConditions },
    select: { id: true, tierListId: true },
  });
  const topTierIds = topTiers.map((t) => t.id);
  if (topTierIds.length === 0) {
    return { books: [], totalLists: 0 };
  }
  // Mapping tierId → tierListId из уже загруженных топ-тиров (без новых запросов):
  // нужен, чтобы totalLists считал только листы-источники, реально давшие книги.
  const tierListIdByTierId = new Map(topTiers.map((t) => [t.id, t.tierListId]));

  const placements = await prisma.bookPlacement.findMany({
    where: { tierId: { in: topTierIds } },
    select: {
      bookId: true,
      tierId: true,
      createdAt: true,
      coverImageUrl: true,
      book: { select: { coverImageUrl: true } },
    },
  });

  const byBook = new Map<number, FavoriteBookEntry>();
  for (const p of placements) {
    // Личная обложка вхождения приоритетнее каталожной (fallback как в схеме)
    const cover = p.coverImageUrl ?? p.book.coverImageUrl;
    const entry = byBook.get(p.bookId);
    if (!entry) {
      byBook.set(p.bookId, {
        bookId: p.bookId,
        count: 1,
        lastPlacedAt: p.createdAt,
        coverImageUrl: cover,
      });
    } else {
      entry.count += 1;
      if (p.createdAt.getTime() > entry.lastPlacedAt.getTime()) {
        entry.lastPlacedAt = p.createdAt;
      }
      if (!entry.coverImageUrl && cover) {
        entry.coverImageUrl = cover;
      }
    }
  }

  const books = [...byBook.values()].sort(
    (a, b) =>
      b.count - a.count ||
      b.lastPlacedAt.getTime() - a.lastPlacedAt.getTime() ||
      a.bookId - b.bookId,
  );
  // totalLists — число РАЗНЫХ листов-источников, реально давших книги в топ-тир
  // (не все листы скоупа): считаем distinct tierListId по placements топ-тиров.
  const sourceListIds = new Set<string>();
  for (const p of placements) {
    if (p.tierId === null || p.tierId === undefined) continue;
    const tierListId = tierListIdByTierId.get(p.tierId);
    if (tierListId) sourceListIds.add(tierListId);
  }
  return { books, totalLists: sourceListIds.size };
}

/** Превью подборки для карточки: счётчики, обложки, годы и существующий лист */
export async function getFavoritesPreview(
  userId: number,
  year?: number,
): Promise<FavoritesPreview> {
  const [collected, yearRows, existing] = await Promise.all([
    collectFavoriteBooks(userId, year),
    prisma.tierList.findMany({
      where: { userId, systemKind: null },
      select: { createdAt: true },
    }),
    findExistingFavoritesList(userId, year),
  ]);

  const years = [...new Set(yearRows.map((r) => r.createdAt.getUTCFullYear()))].sort(
    (a, b) => b - a,
  );
  const covers = collected.books
    .map((b) => b.coverImageUrl)
    .filter((c): c is string => Boolean(c))
    .slice(0, 8);

  return {
    totalBooks: collected.books.length,
    totalLists: collected.totalLists,
    covers,
    years,
    existingListId: existing?.id ?? null,
  };
}

/**
 * Собирает (или пересобирает) системный лист подборки:
 * при 0 книгах — AppError 409 FAVORITES_EMPTY; существующий лист обновляется
 * в транзакции (slug и публичность не меняются), иначе создаётся новый
 * публичный со стандартными тирами и slug по username.
 */
export async function collectFavorites(
  userId: number,
  year?: number,
): Promise<CollectFavoritesResult> {
  const { books } = await collectFavoriteBooks(userId, year);
  if (books.length === 0) {
    throw new AppError(
      409,
      ErrorCodes.FAVORITES_EMPTY,
      "Нет книг из верхних тиров тир-листов за выбранный период",
    );
  }

  const placementData = (tierListId: string, tierId: number) =>
    books.map((b, i) => ({ tierListId, bookId: b.bookId, tierId, rank: i }));

  const existing = await findExistingFavoritesList(userId, year);
  if (existing) {
    await prisma.$transaction(async (tx) => {
      await tx.bookPlacement.deleteMany({ where: { tierListId: existing.id } });
      const firstTier = await tx.tier.findFirst({
        where: { tierListId: existing.id },
        orderBy: { rank: "asc" },
        select: { id: true },
      });
      if (!firstTier) {
        throw new AppError(
          500,
          ErrorCodes.INTERNAL_ERROR,
          "У существующего листа подборки нет тиров",
        );
      }
      await tx.bookPlacement.createMany({
        data: placementData(existing.id, firstTier.id),
      });
      await tx.tierList.update({ where: { id: existing.id }, data: {} });
    });
    return {
      id: existing.id,
      slug: existing.slug ?? null,
      created: false,
      booksCount: books.length,
    };
  }

  const title = year ? `Любимое за ${year}` : "Мои любимые книги из всех тир-листов";
  // Slug нового листа — по username: без года moi-lyubimye-knigi-{username},
  // с годом moi-lyubimye-knigi-{year}-{username}. Username нужен только в
  // create-ветке: у существующего листа slug (и isPublic) не трогаем.
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { username: true },
  });
  const usernameSlug = user?.username ? slugify(user.username) : "";
  const baseSlug = usernameSlug
    ? year
      ? `moi-lyubimye-knigi-${year}-${usernameSlug}`
      : `moi-lyubimye-knigi-${usernameSlug}`
    : generateUniqueSlug(title, Math.random().toString(36).substring(2, 8));

  const createList = (candidateSlug: string) =>
    prisma.$transaction(async (tx) => {
      const tierList = await tx.tierList.create({
        data: {
          userId,
          title,
          slug: candidateSlug,
          year: year ?? null,
          systemKind: FAVORITES_SYSTEM_KIND,
          isPublic: true,
          publishedAt: new Date(),
          tiers: { create: [...DEFAULT_TIER_LIST_TIERS] },
        },
        select: {
          id: true,
          slug: true,
          tiers: { orderBy: { rank: "asc" }, select: { id: true, rank: true } },
        },
      });
      const firstTier = tierList.tiers[0];
      if (!firstTier) {
        throw new AppError(
          500,
          ErrorCodes.INTERNAL_ERROR,
          "Не удалось создать тиры листа подборки",
        );
      }
      await tx.bookPlacement.createMany({
        data: placementData(tierList.id, firstTier.id),
      });
      return tierList;
    });

  // Коллизия slug (@unique, P2002 абортит транзакцию) — повторяем создание
  // целиком со случайным суффиксом (паттерн createTierList), а не падаем.
  let slug = baseSlug;
  let created!: Awaited<ReturnType<typeof createList>>;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      created = await createList(slug);
      break;
    } catch (error) {
      if (!isPrismaP2002(error) || attempt === 2) throw error;
      slug = generateUniqueSlug(baseSlug, Math.random().toString(36).substring(2, 8));
    }
  }

  return {
    id: created.id,
    slug: created.slug ?? null,
    created: true,
    booksCount: books.length,
  };
}

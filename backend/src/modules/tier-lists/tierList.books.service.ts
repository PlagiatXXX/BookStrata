import {
  prisma,
  resolveTierListId,
  tierListRepository,
} from "./tierList.utils.js";
import { NotFoundError, ValidationError } from "../../lib/errors.js";
import { createLogger } from "../../lib/logger.js";
import { sanitize } from "../../lib/sanitizer.js";
import {
  createAuthorService,
  type AuthorResult,
} from "../authors/authors.service.js";
import { resolveSharedBook } from "../books/sharedBook.service.js";
import { migrateBookCoversByIds } from "../../lib/external-covers.js";
import type { Prisma } from "@prisma/client";

/**
 * Лёгкая нормализация названия/автора для SQL-матчинга:
 * lower, trim, ё→е, схлопывание пробелов. Семантически совпадает
 * с SQL-выражением lower(trim(regexp_replace(translate(x, 'Ёё', 'Ее'), '\s+', ' ', 'g'))).
 */
export function normTitleForSql(text: string): string {
  return text.toLowerCase().trim().replace(/ё/g, "е").replace(/\s+/g, " ");
}

const logger = createLogger("TierListsBooks", { color: "cyan" });
const authorService = createAuthorService(prisma);

// Размещения возвращаются клиенту напрямую. Данные создателя остаются в каталоге.
const placementInclude = {
  book: {
    select: {
      id: true,
      title: true,
      author: true,
      authorId: true,
      slug: true,
      coverImageUrl: true,
      animatedCoverUrl: true,
      ogImageUrl: true,
      description: true,
      genre: true,
      tags: true,
      source: true,
      externalId: true,
      status: true,
      publishedAt: true,
      publishedYear: true,
      isbn: true,
      pageCount: true,
      ageRating: true,
      rating: true,
      likesCount: true,
      isTrending: true,
      seriesId: true,
      seriesOrder: true,
      seriesRole: true,
      contextChain: true,
      readingGuide: true,
      readingProfile: true,
      createdAt: true,
      updatedAt: true,
    },
  },
} satisfies Prisma.BookPlacementInclude;

type PlacementWithBook = Prisma.BookPlacementGetPayload<{
  include: typeof placementInclude;
}>;

export async function updatePlacements(
  tierListId: string,
  placements: { bookId: number; tierId: number | null; rank: number }[],
) {
  const startTime = Date.now();

  if (placements.length === 0) return [];

  const realTierListId = await resolveTierListId(tierListId);

  const tierIds = Array.from(
    new Set(
      placements
        .filter((p) => p.tierId !== null)
        .map((p) => p.tierId as number),
    ),
  );

  if (tierIds.length > 0) {
    const tierCount = await prisma.tier.count({
      where: {
        id: { in: tierIds },
        tierListId: realTierListId,
      },
    });

    if (tierCount !== tierIds.length) {
      throw new ValidationError(
        "One or more tiers do not belong to this tier list",
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    const existing = await tx.bookPlacement.findMany({
      where: { tierListId: realTierListId },
      select: { bookId: true },
    });

    const existingBookIds = new Set(existing.map((p) => p.bookId));
    const incoming = new Map(placements.map((p) => [p.bookId, p]));
    const toCreate = [...incoming.values()].filter(
      (p) => !existingBookIds.has(p.bookId),
    );
    if (toCreate.length > 0) {
      const activeCount = await tx.book.count({
        where: {
          id: { in: toCreate.map((p) => p.bookId) },
          mergedIntoId: null,
        },
      });
      if (activeCount !== toCreate.length) {
        throw new ValidationError("One or more books are missing or archived");
      }
    }

    // Существующие placements — обновляем позицию, не пересоздаём
    for (const p of incoming.values()) {
      if (!existingBookIds.has(p.bookId)) continue;
      await tx.bookPlacement.update({
        where: {
          tierListId_bookId: { tierListId: realTierListId, bookId: p.bookId },
        },
        data: { tierId: p.tierId, rank: p.rank },
      });
    }

    // Новые книги — создаём
    if (toCreate.length > 0) {
      await tx.bookPlacement.createMany({
        data: toCreate.map((p) => ({
          tierListId: realTierListId,
          bookId: p.bookId,
          tierId: p.tierId,
          rank: p.rank,
        })),
      });
    }

    // Исчезнувшие из итогового состояния — удаляем (только реально ушедшие)
    const toDelete = existing
      .filter((p) => !incoming.has(p.bookId))
      .map((p) => p.bookId);
    if (toDelete.length > 0) {
      await tx.bookPlacement.deleteMany({
        where: { tierListId: realTierListId, bookId: { in: toDelete } },
      });
    }
  });

  const totalTime = Date.now() - startTime;
  logger.debug("updatePlacements завершено", {
    placementsCount: placements.length,
    totalTimeMs: totalTime,
  });
}

export async function addBooksToTierList(
  tierListId: string,
  books: {
    shelfBookId?: number;
    title: string;
    author?: string | null;
    coverImageUrl: string;
    description?: string | null;
    thoughts?: string | null;
    genre?: string | null;
    tags?: string[];
    /** Внешний ID книги (Фаза 2.1): google volumeId / OpenLibrary key / LiveLib id */
    externalId?: string | null;
    /** Значение enum BookSource (google_books | open_library | livelib) */
    source?: "google_books" | "open_library" | "livelib" | null;
  }[],
) {
  if (books.length === 0) return [];

  const realTierListId = await resolveTierListId(tierListId);
  const tierList = await prisma.tierList.findUnique({
    where: { id: realTierListId },
    select: { userId: true },
  });
  if (!tierList) throw new NotFoundError("Tier list not found");
  const ownerId = tierList.userId;

  // Batch: находим или создаём всех авторов за один проход
  const authorNames = books
    .filter((b) => b.shelfBookId == null)
    .map((b) => b.author)
    .filter(Boolean) as string[];
  const authorMap =
    authorNames.length > 0
      ? await authorService.findOrCreateMany(authorNames)
      : new Map<string, AuthorResult>();
  const booksWithAuthors = books.map((bookData) => ({
    ...bookData,
    authorId: bookData.author
      ? (authorMap.get(bookData.author)?.id ?? null)
      : null,
  }));

  const placements = await prisma.$transaction(
    async (tx) => {
      const shelfIds = [
        ...new Set(
          books.flatMap((book) =>
            book.shelfBookId == null ? [] : [book.shelfBookId],
          ),
        ),
      ];
      if (shelfIds.length) {
        const available = await tx.book.findMany({
          where: {
            id: { in: shelfIds },
            mergedIntoId: null,
            statuses: { some: { userId: ownerId } },
          },
          select: { id: true },
        });
        if (available.length !== shelfIds.length) {
          throw new ValidationError(
            "Книга больше не найдена на полке. Обновите страницу.",
          );
        }
      }
      // Следующий поиск видит книги, созданные ранее в этой транзакции.
      const resolved = new Map<number, (typeof books)[number]>();
      for (const bookData of booksWithAuthors) {
        const id =
          bookData.shelfBookId ??
          (await resolveSharedBook(tx, ownerId, bookData)).id;
        if (!resolved.has(id)) resolved.set(id, bookData);
      }

      const existing = await tx.bookPlacement.findMany({
        where: { tierListId: realTierListId },
        select: { bookId: true, rank: true },
      });
      const existingBookIds = new Set(existing.map((p) => p.bookId));
      const startRank = Math.max(
        existing.length,
        ...existing.map((p) => p.rank + 1),
      );
      const created: PlacementWithBook[] = [];
      for (const [bookId, bookData] of resolved) {
        if (existingBookIds.has(bookId)) continue;
        const data = {
          rank: startRank + created.length,
          ...(bookData.thoughts
            ? { thoughts: sanitize(bookData.thoughts) }
            : {}),
          ...(bookData.shelfBookId == null && bookData.coverImageUrl
            ? { coverImageUrl: bookData.coverImageUrl }
            : {}),
        };
        const placement = await tx.bookPlacement.create({
          data: { tierListId: realTierListId, bookId, ...data },
          include: placementInclude,
        });
        created.push(placement);
      }
      return created;
    },
    {
      // Пакетный импорт (сотни книг) не укладывается в дефолтные 5 с транзакции Prisma
      timeout: 30000,
      maxWait: 10000,
    },
  );

  // Обложки новых книг переводим на наш CDN после коммита: сетевой fetch
  // внутри транзакции держал бы коннект и мог исчерпать пул.
  void migrateBookCoversByIds(
    placements
      .map((placement) => placement.book?.id)
      .filter((id): id is number => typeof id === "number"),
  );

  return placements;
}

/**
 * Линковка существующих каталоговых книг к тир-листу по ID.
 * Используется при добавлении книг с сайта (source='bookstrata'):
 * книга уже в каталоге (published), создаём только BookPlacement.
 */
export async function linkBooksToTierList(
  tierListId: string,
  bookIds: number[],
) {
  if (bookIds.length === 0) return [];

  const realTierListId = await resolveTierListId(tierListId);
  const tierList = await prisma.tierList.findUnique({
    where: { id: realTierListId },
    select: { userId: true },
  });
  if (!tierList) throw new NotFoundError("Tier list not found");

  return prisma.$transaction(
    async (tx) => {
      const uniqueIds = [...new Set(bookIds)];
      const books = await tx.book.findMany({
        where: {
          id: { in: uniqueIds },
          status: "published",
          mergedIntoId: null,
        },
        select: { id: true },
      });
      const validBookIds = new Set(books.map((b) => b.id));
      const invalidIds = uniqueIds.filter((id) => !validBookIds.has(id));
      if (invalidIds.length > 0) {
        throw new ValidationError(
          `Books not found or not published: ${invalidIds.join(", ")}`,
        );
      }

      const existing = await tx.bookPlacement.findMany({
        where: { tierListId: realTierListId },
        select: { bookId: true, rank: true },
      });
      const existingBookIds = new Set(existing.map((p) => p.bookId));
      const startRank = Math.max(
        existing.length,
        ...existing.map((p) => p.rank + 1),
      );

      const placements: PlacementWithBook[] = [];
      for (const bookId of uniqueIds) {
        if (existingBookIds.has(bookId)) continue;
        const placement = await tx.bookPlacement.create({
          data: {
            tierListId: realTierListId,
            bookId,
            rank: startRank + placements.length,
          },
          include: placementInclude,
        });
        placements.push(placement);
      }
      return placements;
    },
    {
      timeout: 30000,
      maxWait: 10000,
    },
  );
}

/**
 * Фаза 2.3 (seobook.md): разделение API «каталог vs вхождение».
 *
 * updateBookPlacement — личные данные вхождения (владелец тир-листа):
 * мысли, личная обложка, позиция. Глобальная Book (каталог) НЕ трогается.
 * coverImageUrl = null → сброс на обложку каталога.
 */
export async function updateBookPlacement(
  tierListId: string,
  bookId: number,
  data: {
    thoughts?: string | null;
    coverImageUrl?: string | null;
    tierId?: number | null;
    rank?: number;
  },
) {
  const tierList = await tierListRepository.findById(tierListId, {
    select: { id: true },
  });

  if (!tierList) {
    throw new NotFoundError("Tier list not found");
  }

  const bookPlacement = await prisma.bookPlacement.findUnique({
    where: { tierListId_bookId: { tierListId: tierList.id, bookId } },
  });

  if (!bookPlacement) {
    throw new NotFoundError("Book does not belong to this tier list");
  }

  const updateData: Prisma.BookPlacementUncheckedUpdateInput = {};
  if (data.thoughts !== undefined) {
    updateData.thoughts = data.thoughts ? sanitize(data.thoughts) : null;
  }
  if (data.coverImageUrl !== undefined) {
    // null → сброс на обложку каталога
    updateData.coverImageUrl = data.coverImageUrl || null;
  }
  if (data.tierId !== undefined) updateData.tierId = data.tierId;
  if (data.rank !== undefined) updateData.rank = data.rank;

  return prisma.bookPlacement.update({
    where: { tierListId_bookId: { tierListId: tierList.id, bookId } },
    data: updateData,
    include: placementInclude,
  });
}

/**
 * Фаза 2.3: обновление КАТАЛОГА (эталона). Только админка (проверка на роуте).
 * Пользовательский редактор работает с updateBookPlacement и не имеет права
 * менять эталон: обложка/описание/жанр «своей» книги не должны меняться у всех.
 */
export async function updateBookCatalog(
  bookId: number,
  data: {
    title?: string;
    author?: string | null;
    description?: string | null;
    genre?: string | null;
    tags?: string[];
    coverImageUrl?: string;
    publishedYear?: number | null;
  },
) {
  const sanitizedData: Record<string, unknown> = { ...data };
  if (sanitizedData.description !== undefined) {
    sanitizedData.description = sanitizedData.description
      ? sanitize(sanitizedData.description as string)
      : null;
  }
  if (sanitizedData.genre !== undefined) {
    sanitizedData.genre = sanitizedData.genre
      ? sanitize(sanitizedData.genre as string)
      : null;
  }
  if (sanitizedData.title === undefined) delete sanitizedData.title;
  if (sanitizedData.tags === undefined) delete sanitizedData.tags;
  if (sanitizedData.coverImageUrl === undefined)
    delete sanitizedData.coverImageUrl;
  if (sanitizedData.publishedYear === undefined)
    delete sanitizedData.publishedYear;

  // Если автор передан — находим или создаём в реестре
  if (sanitizedData.author !== undefined) {
    if (sanitizedData.author) {
      const author = await authorService.findOrCreate(
        sanitizedData.author as string,
      );
      sanitizedData.authorId = author.id;
    } else {
      sanitizedData.authorId = null;
    }
  } else {
    delete sanitizedData.author;
    delete sanitizedData.authorId;
  }

  return prisma.book.update({
    where: { id: bookId },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data: sanitizedData as any,
  });
}

/** Для совместимости с редактором проверяем вхождение. Черновики тоже общие. */
export async function updateBookCatalogIfPlaced(
  tierListId: string,
  bookId: number,
  _data: Parameters<typeof updateBookCatalog>[1],
) {
  // Редактор адресует лист по uuid ИЛИ slug, а BookPlacement хранит uuid тир-листа.
  // Без резолва правка карточки по slug-адресу всегда давала 404 «Book does not belong…»
  const tierList = await tierListRepository.findById(tierListId, {
    select: { id: true },
  });

  if (!tierList) {
    throw new NotFoundError("Tier list not found");
  }

  const bookPlacement = await prisma.bookPlacement.findUnique({
    where: { tierListId_bookId: { tierListId: tierList.id, bookId } },
  });

  if (!bookPlacement) {
    throw new NotFoundError("Book does not belong to this tier list");
  }

  return null;
}

export async function removeBookFromTierList(
  tierListId: string,
  bookId: number,
) {
  const tierList = await tierListRepository.findById(tierListId, {
    select: { id: true },
  });

  if (!tierList) return;

  // Книга остаётся в каталоге и после удаления последнего вхождения.
  await prisma.bookPlacement.deleteMany({
    where: { tierListId: tierList.id, bookId },
  });
}

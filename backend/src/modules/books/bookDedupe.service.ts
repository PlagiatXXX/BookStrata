/**
 * Дедупликация каталога книг (Фаза 1.3, seobook.md).
 *
 * Правило: Book = Издание → склеиваются ТОЛЬКО полные дубли:
 *   - совпадение (source, externalId), либо
 *   - точное (lower(trim(title)), authorId) при отсутствии externalId (нормализация ё→е).
 * Разные вариации названий, обложки, переводы НЕ склеиваются.
 *
 * Выбор канона — детерминированный (воспроизводимый на тех же данных):
 *   score = placements * 3 + (cover ? 2 : 0) + (description ? 1 : 0) + (publishedAt ? 2 : 0) + updatedAtMs * 0.01
 *   при равенстве: published > draft, затем самый старый createdAt.
 *
 * Перенос связей и архивирование атомарны. Дубль остаётся черновиком с
 * mergedIntoId, исходной обложкой, создателем и внешним идентификатором.
 *
 * Чистые функции (normalizeTitle, pickCanon) покрыты unit-тестами (bookDedupe.service.spec.ts).
 */
import type { Prisma } from "@prisma/client";
import { prisma as db } from "../../lib/prisma.js";

export function normalizeTitle(title: string): string {
  return title.toLowerCase().trim().replace(/ё/g, "е").replace(/\s+/g, " ");
}

export interface DedupeBook {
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
  placementsCount: number;
  ratingsCount: number;
  statusesCount: number;
  collectionBooksCount: number;
  celebrityBooksCount: number;
  commentsCount: number;
  likesCount: number;
}

export interface DuplicateGroup {
  key: string;
  books: DedupeBook[];
}

/** Ошибка склейки (например, поглощение published-книги черновиком). */
export class MergeError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "MergeError";
  }
}

export async function collectDuplicateGroups(): Promise<DuplicateGroup[]> {
  const books = await db.book.findMany({
    where: { mergedIntoId: null, userId: null, editorialDraft: null, editorialPublications: { none: {} } },
    select: {
      id: true,
      title: true,
      authorId: true,
      userId: true,
      slug: true,
      coverImageUrl: true,
      description: true,
      publishedAt: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      source: true,
      externalId: true,
      editionMatch: true,
      _count: {
        select: {
          placements: true,
          ratings: true,
          statuses: true,
          collectionBooks: true,
          celebrityBooks: true,
          comments: true,
          likes: true,
        },
      },
    },
    orderBy: { id: "asc" },
  });

  const groups = new Map<string, DuplicateGroup>();

  for (const b of books) {
    // Личные книги пользователей (userId != null) — имущество владельца,
    // в дедупе каталога не участвуют: склейка уничтожила бы их обложку/запись
    // (единый каталог, 19.08).
    if (b.userId != null) continue;

    // Группировка по (source, externalId) для внешних книг
    let key: string;
    const edition = b.externalId ? b : b.editionMatch;
    if (edition?.externalId) {
      if (!edition.source || edition.source === "local") continue;
      key = `ext:${edition.source}:${edition.externalId}`;
    } else {
      if (b.authorId == null || !normalizeTitle(b.title)) continue;
      key = `local:${normalizeTitle(b.title)}:${b.authorId}`;
    }

    const group = groups.get(key) ?? {
      key,
      books: [],
    };
    group.books.push({
      id: b.id,
      title: b.title,
      authorId: b.authorId,
      userId: b.userId,
      slug: b.slug,
      coverImageUrl: b.coverImageUrl,
      description: b.description,
      publishedAt: b.publishedAt,
      status: b.status,
      createdAt: b.createdAt,
      updatedAt: b.updatedAt,
      placementsCount: b._count.placements,
      ratingsCount: b._count.ratings,
      statusesCount: b._count.statuses,
      collectionBooksCount: b._count.collectionBooks,
      celebrityBooksCount: b._count.celebrityBooks,
      commentsCount: b._count.comments,
      likesCount: b._count.likes,
    });
    groups.set(key, group);
  }

  return Array.from(groups.values()).filter((g) => g.books.length > 1);
}

/** Детерминированный выбор канона (весовая система из плана Фазы 1.3). */
export function pickCanon(books: DedupeBook[]) {
  const scored = books.map((b) => {
    const score =
      b.placementsCount * 3 +
      (b.coverImageUrl ? 2 : 0) +
      (b.description ? 1 : 0) +
      (b.publishedAt ? 2 : 0) +
      b.updatedAt.getTime() * 0.01;
    return { book: b, score };
  });

  // Сортировка: score desc → published первее draft → самый старый createdAt.
  // Порядок сравнений фиксирован — результат воспроизводим.
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const statusRank = (s: string) => (s === "published" ? 1 : 0);
    if (statusRank(b.book.status) !== statusRank(a.book.status)) {
      return statusRank(b.book.status) - statusRank(a.book.status);
    }
    return a.book.createdAt.getTime() - b.book.createdAt.getTime();
  });

  const top = scored[0];
  if (!top) throw new Error("pickCanon: пустая группа книг");
  return top.book;
}

export interface MergeGroupOptions {
  /** Явный канон (ручной merge из админки). Если задан — pickCanon не вызывается,
   *  каноном становится книга с этим id (выбор администратора имеет приоритет). */
  forceCanonId?: number;
  /** Только для ручного выбора пары администратором. */
  allowDifferentEditions?: boolean;
  /** Разрешить поглощение published-книги черновиком (по умолчанию запрещено:
   *  такой дубль пропускается, чтобы не терять опубликованные страницы). */
  allowPublishedIntoDraft?: boolean;
}

export interface MergeGroupResult {
  /** ID тир-листов, в которых были перенесены placements при склейке */
  affectedTierListIds: string[];
}

export async function mergeGroup(
  group: DuplicateGroup,
  options: MergeGroupOptions = {},
): Promise<MergeGroupResult> {
  return db.$transaction((tx) => mergeGroupTx(tx, group, options), {
    isolationLevel: "Serializable",
    timeout: 30000,
  });
}

export async function mergeGroupTx(
  prisma: Prisma.TransactionClient,
  group: DuplicateGroup,
  options: MergeGroupOptions,
): Promise<MergeGroupResult> {
  const allAffectedTierListIds: string[] = [];

  const selected = options.forceCanonId
    ? (group.books.find((b) => b.id === options.forceCanonId) ??
      (() => {
        throw new MergeError(
          "canon_not_in_group",
          `Канон #${options.forceCanonId} не найден в группе склейки`,
        );
      })())
    : pickCanon(group.books);
  // Группа могла устареть между подбором кандидатов и транзакцией.
  const current = await prisma.book.findMany({
    where: { id: { in: group.books.map((b) => b.id) } },
    select: {
      id: true, mergedIntoId: true, source: true, externalId: true, userId: true, editionMatch: true,
      editorialDraft: { select: { version: true } }, editorialPublications: { take: 1, select: { version: true } },
      slug: true, status: true, title: true, authorId: true, publishedYear: true, coverImageUrl: true,
    },
  });
  if (!group.key.startsWith('editorial:') && current.some(b => b.editorialDraft || b.editorialPublications?.length)) {
    throw new MergeError('editorial_conflict', 'Сравните редакторские материалы перед объединением');
  }
  if (current.length !== group.books.length || current.some((b) => b.mergedIntoId != null)) {
    throw new MergeError("already_merged", "Книга уже поглощена или удалена");
  }
  const identities = new Set(current.flatMap((b) => {
    const edition = b.externalId ? b : b.editionMatch;
    return edition?.externalId ? [`${edition.source}:${edition.externalId}`] : [];
  }));
  if (group.key.startsWith('local:') && current.some((b) =>
    b.authorId == null || b.authorId !== selected.authorId ||
    (b.title && normalizeTitle(b.title) !== normalizeTitle(selected.title))
  )) {
    throw new MergeError('different_editions', 'Автор или название изменились после поиска дублей');
  }
  const years = new Set(current.map((b) => b.publishedYear).filter((year) => year != null));
  if (!options.allowDifferentEditions && years.size > 1) {
    throw new MergeError('different_editions', 'У книг разные годы издания');
  }
  if (!options.allowDifferentEditions && identities.size > 1) {
    throw new MergeError("different_editions", "У книг разные внешние идентификаторы");
  }
  const byId = new Map(current.map((b) => [b.id, b]));
  const canon = { ...selected, ...byId.get(selected.id)! };
  const duplicates = group.books.filter((b) => b.id !== canon.id)
    .map((b) => ({ ...b, ...byId.get(b.id)! }));

  for (const dup of duplicates) {
    // Защита от потери published-книг: черновик не может поглотить опубликованную
    // страницу (иначе URL книги умирает). При авто-дедупе такой дубль пропускаем,
    // ручной merge проверяет это раньше (mergeBooksByIds) и возвращает ошибку.
    if (!options.allowPublishedIntoDraft && dup.status === "published" && canon.status !== "published") {
      continue;
    }

    // Освобождаем slug и частичный уникальный ключ ДО переноса на канон.
    await prisma.book.update({
      where: { id: dup.id },
      data: { mergedIntoId: canon.id, status: "draft", slug: null },
    });
    if (!canon.externalId && dup.externalId && dup.source && dup.source !== "local") {
      const identity = { source: dup.source, externalId: dup.externalId };
      // Уникальность внешней пары не зависит от владельца старой записи.
      const occupied = await prisma.book.findFirst({
        where: {
          ...identity, mergedIntoId: null, legacyExternalCopy: false,
        },
        select: { id: true },
      });
      if (!occupied) {
        await prisma.book.update({ where: { id: canon.id }, data: identity });
        Object.assign(canon, identity);
      }
    }

    // 0. Slug: сохраняем URL поглощаемой книги (301-перенос).
    //    У канона нет slug → забираем slug дубля (старый URL продолжает работать);
    //    у канона slug есть → пишем историю oldSlug → 301 на актуальный URL.
    await prisma.bookSlugHistory.updateMany({ where: { bookId: dup.id }, data: { bookId: canon.id } });
    if (dup.slug && dup.slug !== canon.slug) {
      if (canon.slug) {
        await prisma.bookSlugHistory.upsert({
          where: { oldSlug: dup.slug },
          create: { oldSlug: dup.slug, bookId: canon.id },
          update: { bookId: canon.id },
        });
      } else {
        await prisma.book.update({
          where: { id: canon.id },
          data: { slug: dup.slug },
        });
        canon.slug = dup.slug;
      }
    }

    // 1. Переносим BookPlacement, оставляя одно вхождение на лист.
    const dupPlacements = await prisma.bookPlacement.findMany({
      where: { bookId: dup.id },
    });

    // Batch-загрузка существующих placements для canon (N+1 fix)
    const existingPlacements = await prisma.bookPlacement.findMany({
      where: { bookId: canon.id },
      select: { tierListId: true, coverImageUrl: true, thoughts: true },
    });
    const placementByTierList = new Map(
      existingPlacements.map((p) => [p.tierListId, p]),
    );

    for (const p of dupPlacements) {
      const existing = placementByTierList.get(p.tierListId);
      if (existing) {
        // Канон уже в листе: вхождение дубля лишнее — удаляем. Личную обложку
        // дубля сохраняем на вхождении канона, если у того её нет.
        const dupOwnCover =
          p.coverImageUrl ??
          (dup.userId != null && dup.coverImageUrl && dup.coverImageUrl !== canon.coverImageUrl
            ? dup.coverImageUrl
            : null);
        const patch: Prisma.BookPlacementUpdateInput = {};
        if (existing.coverImageUrl == null && dupOwnCover) patch.coverImageUrl = dupOwnCover;
        if (p.thoughts && p.thoughts !== existing.thoughts) {
          patch.thoughts = [existing.thoughts, p.thoughts].filter(Boolean).join("\n\n");
        }
        if (Object.keys(patch).length) {
          await prisma.bookPlacement.update({
            where: { tierListId_bookId: { tierListId: p.tierListId, bookId: canon.id } },
            data: patch,
          });
        }
        allAffectedTierListIds.push(p.tierListId);
        await prisma.bookPlacement.delete({
          where: { tierListId_bookId: { tierListId: p.tierListId, bookId: dup.id } },
        });
        continue;
      }

      allAffectedTierListIds.push(p.tierListId);

      // Личная обложка дубля (книга пользователя, userId) не должна потеряться
      // при склейке: переносим её в placement, если у вхождения своей обложки
      // нет и обложка дубля отличается от каноновой (единый каталог, 19.08).
      const updateData: Record<string, unknown> = { bookId: canon.id };
      if (
        p.coverImageUrl == null &&
        dup.userId != null &&
        dup.coverImageUrl &&
        dup.coverImageUrl !== canon.coverImageUrl
      ) {
        updateData.coverImageUrl = dup.coverImageUrl;
      }
      await prisma.bookPlacement.update({
        where: { tierListId_bookId: { tierListId: p.tierListId, bookId: dup.id } },
        data: updateData,
      });
    }

    // 2. BookRating: переносим; если пользователь оценил и канон, и дубль — оставляем новейший
    const dupRatings = await prisma.bookRating.findMany({
      where: { bookId: dup.id },
    });

    // Batch-загрузка существующих рейтингов для canon (N+1 fix)
    const existingRatings = await prisma.bookRating.findMany({
      where: { bookId: canon.id },
    });
    const existingRatingsByUserId = new Map(existingRatings.map((r) => [r.userId, r]));

    for (const r of dupRatings) {
      const existing = existingRatingsByUserId.get(r.userId);
      if (existing) {
        if (existing.createdAt < r.createdAt) {
          await prisma.bookRating.delete({ where: { id: existing.id } });
          await prisma.bookRating.update({
            where: { id: r.id },
            data: { bookId: canon.id },
          });
        } else {
          await prisma.bookRating.delete({ where: { id: r.id } });
        }
        continue;
      }
      await prisma.bookRating.update({
        where: { id: r.id },
        data: { bookId: canon.id },
      });
    }

    // 3. Без конфликта сессии перейдут по составному FK с ON UPDATE CASCADE.
    const dupStatuses = await prisma.bookStatus.findMany({
      where: { bookId: dup.id },
    });

    // Batch-загрузка существующих статусов для canon (N+1 fix)
    const existingStatuses = await prisma.bookStatus.findMany({
      where: { bookId: canon.id, userId: { in: dupStatuses.map((s) => s.userId) } },
      select: { id: true, userId: true, status: true, readingSessions: { select: { clientId: true } } },
    });
    const statusByUser = new Map(existingStatuses.map((s) => [s.userId, s]));

    for (const s of dupStatuses) {
      const existing = statusByUser.get(s.userId);
      if (existing) {
        const from = { bookId: dup.id, userId: s.userId };
        const clientIds = existing.readingSessions.map((session) => session.clientId)
          .filter((id): id is string => id !== null);
        // clientId уникален в рамках книги и читателя. При коллизии сохраняем
        // обе сессии, сбросив только ключ идемпотентности у переносимой.
        if (clientIds.length) {
          await prisma.bookReadingSession.updateMany({
            where: { ...from, clientId: { in: clientIds } }, data: { clientId: null },
          });
        }
        await prisma.bookReadingSession.updateMany({ where: from, data: { bookId: canon.id } });
        // Чтение и прочитанное приоритетнее планов. При двух статусах
        // чтения сохраняем выбор канона, вся история уже перенесена.
        if (["read", "reading"].includes(s.status) && !["read", "reading"].includes(existing.status)) {
          await prisma.bookStatus.update({
            where: { id: existing.id },
            data: { status: s.status, plannedStartAt: s.plannedStartAt, reason: s.reason },
          });
        }
        // DELETE CASCADE недопустим, пока у статуса остались сессии.
        const removed = await prisma.bookStatus.deleteMany({
          where: { id: s.id, readingSessions: { none: {} } },
        });
        if (removed.count !== 1) throw new MergeError("reading_conflict", "Не удалось перенести историю чтения");
        continue;
      }
      await prisma.bookStatus.update({
        where: { id: s.id },
        data: { bookId: canon.id },
      });
    }

    // 4. CollectionBook / CelebrityBook: переносим связи коллекций/знаменитостей
    //    (решение 12.08: реляционные таблицы; конфликты @@unique([collectionId, bookId]) пропускаем)
    const dupCollectionBooks = await prisma.collectionBook.findMany({
      where: { bookId: dup.id },
    });

    // Batch-загрузка существующих связей для canon (N+1 fix)
    const existingCollectionBooks = await prisma.collectionBook.findMany({
      where: { bookId: canon.id },
      select: { collectionId: true },
    });
    const existingCollectionIds = new Set(existingCollectionBooks.map((cb) => cb.collectionId));

    for (const cb of dupCollectionBooks) {
      if (existingCollectionIds.has(cb.collectionId)) {
        // Канон уже в коллекции — строка дубля лишняя.
        await prisma.collectionBook.delete({ where: { id: cb.id } });
        continue;
      }
      await prisma.collectionBook.update({
        where: { id: cb.id },
        data: { bookId: canon.id },
      });
    }

    const dupCelebrityBooks = await prisma.celebrityBook.findMany({
      where: { bookId: dup.id },
    });

    // Batch-загрузка существующих связей с знаменитостями для canon (N+1 fix)
    const existingCelebrityBooks = await prisma.celebrityBook.findMany({
      where: { bookId: canon.id },
      select: { celebrityId: true },
    });
    const existingCelebrityIds = new Set(existingCelebrityBooks.map((cb) => cb.celebrityId));

    for (const cb of dupCelebrityBooks) {
      if (existingCelebrityIds.has(cb.celebrityId)) {
        // Канон уже связан со знаменитостью — строка дубля лишняя.
        await prisma.celebrityBook.delete({ where: { id: cb.id } });
        continue;
      }
      await prisma.celebrityBook.update({
        where: { id: cb.id },
        data: { bookId: canon.id },
      });
    }

    // 4b. ReadingDna: переносим ссылки и снимки в читательских билетах
    //     (favoriteBookIds, kryptoniteBookId и JSON favoriteBooks/kryptoniteBook),
    //     чтобы после архивирования не оставались ссылки на дубль.
    if (typeof prisma.readingDna?.findMany === "function") {
      const affectedDnas = await prisma.readingDna.findMany({
        where: {
          OR: [
            { favoriteBookIds: { has: dup.id } },
            { kryptoniteBookId: dup.id },
          ],
        },
        select: {
          id: true,
          favoriteBookIds: true,
          kryptoniteBookId: true,
          favoriteBooks: true,
          kryptoniteBook: true,
        },
      });

      const patchDnaBookItem = (entry: unknown) => {
        if (!entry || typeof entry !== "object") return entry;
        const b = entry as Record<string, unknown>;
        if (b.bookId !== dup.id) return entry;
        return {
          ...b,
          bookId: canon.id,
          title: canon.title,
          ...(canon.coverImageUrl ? { coverImageUrl: canon.coverImageUrl } : {}),
        };
      };

      for (const dna of affectedDnas) {
        const nextFavIds = Array.isArray(dna.favoriteBookIds)
          ? Array.from(
              new Set(
                dna.favoriteBookIds.map((bid) => (bid === dup.id ? canon.id : bid)),
              ),
            )
          : [];
        const nextKryptoniteId =
          dna.kryptoniteBookId === dup.id ? canon.id : dna.kryptoniteBookId;
        const nextFavBooks = Array.isArray(dna.favoriteBooks)
          ? dna.favoriteBooks.map(patchDnaBookItem)
          : dna.favoriteBooks;
        const nextKryptoniteBook =
          dna.kryptoniteBook != null
            ? patchDnaBookItem(dna.kryptoniteBook)
            : undefined;

        await prisma.readingDna.update({
          where: { id: dna.id },
          data: {
            favoriteBookIds: nextFavIds,
            kryptoniteBookId: nextKryptoniteId,
            favoriteBooks: nextFavBooks as never,
            ...(nextKryptoniteBook !== undefined
              ? { kryptoniteBook: nextKryptoniteBook as never }
              : {}),
          },
        });
      }
    }
  }

  return { affectedTierListIds: allAffectedTierListIds };
}

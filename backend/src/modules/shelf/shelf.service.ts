import { prisma } from "../../lib/prisma.js";
import { createLogger } from "../../lib/logger.js";
import { isStaff } from "../../middleware/requireRole.js";
import { createAuthorService } from "../authors/authors.service.js";
import { resolveSharedBook } from "../books/sharedBook.service.js";
import {
  castUserReadingVote,
  isReadingVoteBucket,
} from "../books/bookReadingVotes.service.js";
import { migrateBookCoversByIds } from "../../lib/external-covers.js";

const logger = createLogger("ShelfService", { color: "cyan" });
import { NotFoundError, ValidationError } from "../../lib/errors.js";
import type { ShelfStatus, UpdateReadingSessionBody } from "./shelf.schema.js";

export interface ShelfEntry {
  source?: string;
  externalId?: string;
  bookId: number;
  status: ShelfStatus;
  plannedStartAt: Date | null;
  slug: string | null;
  reason?: string | null;
}

export type ShelfBookSource = "google_books" | "open_library" | "livelib";

/** Данные книги для find-or-create (когда bookId не число) */
export interface ShelfBookData {
  title: string;
  author?: string;
  coverImageUrl?: string;
  genre?: string;
  description?: string;
  slug?: string;
  pageCount?: number;
  externalId?: string;
  source?: ShelfBookSource;
  publishedYear?: number;
}

/**
 * Превращает ключ книги в числовой id.
 * Числовые ключи (тир-листы, поиск) — валидные id таблицы Book.
 * Строковые ключи (книги коллекций вида "curated_1_...") — null,
 * для них нужен find-or-create по данным.
 */
function resolveBookId(bookKey: string): number | null {
  const parsed = Number(bookKey);
  if (!Number.isInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

/** Экспорт для route: числовой key → Book.id, иначе null */
export { resolveBookId };

async function findOrCreateBook(
  userId: number,
  data: ShelfBookData,
): Promise<number> {
  const author = data.author?.trim();
  const authorId = author
    ? (await createAuthorService(prisma).findOrCreate(author)).id
    : null;
  const book = await prisma.$transaction((tx) =>
    resolveSharedBook(tx, userId, { ...data, authorId }),
  );
  return book.id;
}

/**
 * Получить всю полку пользователя: [{ bookId, status }]
 */
export async function getShelf(userId: number): Promise<ShelfEntry[]> {
  const rows = await prisma.bookStatus.findMany({
    where: { userId },
    select: {
      bookId: true,
      status: true,
      plannedStartAt: true,
      reason: true,
      book: {
        select: {
          slug: true,
          source: true,
          externalId: true,
          editionMatch: { select: { source: true, externalId: true } },
        },
      },
    },
    orderBy: [{ sortOrder: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
  });
  return rows.map((row) => {
    const edition = row.book.externalId ? row.book : row.book.editionMatch;
    return {
      ...(edition?.source && edition.externalId
        ? { source: edition.source, externalId: edition.externalId }
        : {}),
      bookId: row.bookId,
      status: row.status as ShelfStatus,
      plannedStartAt: row.plannedStartAt ?? null,
      reason: row.reason ?? null,
      slug: row.book.slug ?? null,
    };
  });
}

/** Снимок книги для страницы полки */
export interface ShelfBookEntry {
  bookId: number;
  status: ShelfStatus;
  plannedStartAt: Date | null;
  readingSessions: Array<{
    id: number;
    startedAt: Date | null;
    finishedAt: Date | null;
    currentPage: number | null;
    rating: number | null;
    clientId: string | null;
  }>;
  reason: string | null;
  /** Порядок во вкладке «Все книги» (null — в конец) */
  sortOrder: number | null;
  /** Порядок во вкладке своего статуса (null — в конец) */
  statusSortOrder: number | null;
  /** Явный разрыв ряда во вкладке «Все книги» */
  rowStart?: boolean;
  /** Явный разрыв ряда внутри вкладки статуса */
  statusRowStart?: boolean;
  /** Дата добавления на полку — tie-break для null-порядков */
  createdAt: Date;
  book: {
    id: number;
    title: string;
    author: string | null;
    authorSlug: string | null;
    coverImageUrl: string;
    genre: string | null;
    description: string | null;
    slug: string | null;
    pageCount: number | null;
    series: { name: string; slug: string; order: number | null } | null;
  };
}

/**
 * Полка с данными книг — для страницы «Полка».
 * Книги, созданные find-or-create из коллекций, имеют те же поля.
 */
export async function getShelfBooks(userId: number): Promise<ShelfBookEntry[]> {
  const rows = await prisma.bookStatus.findMany({
    where: { userId },
    include: {
      book: {
        select: {
          id: true,
          title: true,
          author: true,
          coverImageUrl: true,
          genre: true,
          description: true,
          slug: true,
          pageCount: true,
          seriesOrder: true,
          authorRel: { select: { slug: true } },
          series: { select: { name: true, slug: true } },
        },
      },
      readingSessions: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          startedAt: true,
          finishedAt: true,
          currentPage: true,
          rating: true,
          clientId: true,
        },
      },
    },
    orderBy: [{ sortOrder: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
  });
  return rows.map((row) => ({
    bookId: row.bookId,
    status: row.status as ShelfStatus,
    plannedStartAt: row.plannedStartAt ?? null,
    reason: row.reason ?? null,
    sortOrder: row.sortOrder ?? null,
    statusSortOrder: row.statusSortOrder ?? null,
    rowStart: row.rowStart ?? false,
    statusRowStart: row.statusRowStart ?? false,
    createdAt: row.createdAt,
    readingSessions: row.readingSessions ?? [],
    book: {
      id: row.book.id,
      title: row.book.title,
      author: row.book.author,
      authorSlug: row.book.authorRel?.slug ?? null,
      coverImageUrl: row.book.coverImageUrl,
      genre: row.book.genre,
      description: row.book.description,
      slug: row.book.slug,
      pageCount: row.book.pageCount,
      series: row.book.series
        ? {
            name: row.book.series.name,
            slug: row.book.series.slug,
            order: row.book.seriesOrder,
          }
        : null,
    },
  }));
}

function redactShelfSessionClientIds(entries: ShelfBookEntry[]): ShelfBookEntry[] {
  return entries.map((entry) => ({
    ...entry,
    readingSessions: entry.readingSessions.map((session) => ({ ...session, clientId: null })),
  }));
}

export interface PublicShelfOwner {
  id: number;
  username: string;
  avatarUrl: string | null;
  bio: string | null;
}

export type PublicShelfResult =
  | {
      isPublic: false;
      owner: PublicShelfOwner;
      /** Только для staff/владельца при закрытой полке (превью в админском виде) */
      entries?: ShelfBookEntry[];
      isStaffPreview?: boolean;
    }
  | { isPublic: true; owner: PublicShelfOwner; entries: ShelfBookEntry[] };

/** Видимость собственной полки (публичная страница /users/:username/shelf) */
export async function getShelfVisibility(
  userId: number,
): Promise<{ isPublic: boolean }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { shelfIsPublic: true },
  });
  if (!user) throw new NotFoundError("Пользователь не найден");
  return { isPublic: user.shelfIsPublic };
}

export async function setShelfVisibility(
  userId: number,
  isPublic: boolean,
): Promise<{ isPublic: boolean }> {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { shelfIsPublic: isPublic },
    select: { shelfIsPublic: true },
  });
  return { isPublic: user.shelfIsPublic };
}

/**
 * Публичная полка по username. Закрытая полка — не 404, а флаг isPublic:false
 * (страница показывает «доступ закрыт», если пришли по ссылке).
 */
export async function getPublicShelfByUsername(
  username: string,
  viewer?: { userId?: number; role?: string | null } | null,
): Promise<PublicShelfResult> {
  const user = await prisma.user.findUnique({
    where: { username },
    select: {
      id: true,
      username: true,
      avatarUrl: true,
      bio: true,
      shelfIsPublic: true,
    },
  });
  if (!user) throw new NotFoundError("Пользователь не найден");
  const owner: PublicShelfOwner = {
    id: user.id,
    username: user.username,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
  };
  if (!user.shelfIsPublic) {
    const isOwner = viewer?.userId === user.id;
    const staff = isStaff(viewer);
    if (!isOwner && !staff) {
      return { isPublic: false, owner };
    }
    if (staff && !isOwner) {
      // Аудит-след: staff открыл чужую приватную полку (как в приватных тир-листах)
      logger.info("Staff-доступ к приватной полке", {
        viewerId: viewer?.userId,
        viewerRole: viewer?.role,
        ownerId: user.id,
        username: user.username,
      });
    }
    const entries = await getShelfBooks(user.id);
    return {
      isPublic: false,
      owner,
      entries: redactShelfSessionClientIds(entries),
      isStaffPreview: staff && !isOwner,
    };
  }
  const entries = await getShelfBooks(user.id);
  return { isPublic: true, owner, entries: redactShelfSessionClientIds(entries) };
}

/**
 * Установить/переключить статус книги (upsert).
 * Принимает ключ книги как строку: числовой ключ использует существующую
 * запись Book, строковый (книги коллекций) — находит/создаёт книгу по данным.
 * Один статус на книгу (unique [bookId, userId]).
 */
export async function setShelfStatus(
  userId: number,
  bookKey: string,
  status: ShelfStatus,
  bookData?: ShelfBookData,
  reason?: string,
): Promise<ShelfEntry> {
  const existingId = resolveBookId(bookKey);
  let bookId = existingId;

  if (bookId === null) {
    if (!bookData?.title) {
      throw new NotFoundError("Книга не найдена: нет данных для создания");
    }
    bookId = await findOrCreateBook(userId, bookData);
  } else {
    const book = await prisma.book.findUnique({
      where: { id: bookId },
      select: { mergedIntoId: true },
    });
    if (!book || book.mergedIntoId != null) {
      throw new NotFoundError("Книга не найдена");
    }
  }

  const previous = await prisma.bookStatus.findUnique({
    where: { bookId_userId: { bookId, userId } },
    select: { status: true },
  });

  // Новая книга или смена статуса — книга встаёт в конец «Всех книг» и в конец
  // нового статуса; прежние разрывы рядов не переносим. Повторная установка
  // того же статуса порядок не меняет.
  const statusChanged = previous != null && previous.status !== status;
  const needsAppend = previous == null || statusChanged;
  let appendOrder:
    | { sortOrder: number; statusSortOrder: number }
    | undefined;
  if (needsAppend) {
    const [globalMax, statusMax] = await Promise.all([
      prisma.bookStatus.aggregate({
        where: { userId },
        _max: { sortOrder: true },
      }),
      prisma.bookStatus.aggregate({
        where: { userId, status },
        _max: { statusSortOrder: true },
      }),
    ]);
    appendOrder = {
      sortOrder: (globalMax?._max?.sortOrder ?? -1) + 1,
      statusSortOrder: (statusMax?._max?.statusSortOrder ?? -1) + 1,
    };
  }

  const trimmedReason = reason?.trim() ? reason.trim().slice(0, 500) : null;
  const row = await prisma.bookStatus.upsert({
    where: { bookId_userId: { bookId, userId } },
    create: {
      bookId,
      userId,
      status,
      ...(appendOrder ?? {}),
      rowStart: false,
      statusRowStart: false,
      reason: status === "anhol" ? trimmedReason : null,
    },
    update: {
      status,
      ...(statusChanged && appendOrder
        ? {
            sortOrder: appendOrder.sortOrder,
            statusSortOrder: appendOrder.statusSortOrder,
            rowStart: false,
            statusRowStart: false,
          }
        : {}),
      ...(status === "want_to_read" ? {} : { plannedStartAt: null }),
      // Причина живёт только в «Анхоле»: ушла из него — очищаем;
      // в «Анхоле» без нового текста (undefined) — сохраняем прежнюю
      ...(status === "anhol"
        ? reason !== undefined
          ? { reason: trimmedReason }
          : {}
        : { reason: null }),
    },
    select: {
      bookId: true,
      status: true,
      plannedStartAt: true,
      reason: true,
      book: { select: { slug: true } },
    },
  });

  // Накопительный голос: статус полки двигает голос пользователя (anhol — нет).
  if (isReadingVoteBucket(status)) {
    await castUserReadingVote(bookId, userId, status);
  }

  // Обложка книги с внешнего источника переводится на наш CDN после записи
  // (сетевой fetch внутри транзакции держал бы коннект).
  if (existingId === null) void migrateBookCoversByIds([bookId]);

  if (previous?.status !== status) {
    const activeSession = await prisma.bookReadingSession.findFirst({
      where: { bookId, userId, finishedAt: null },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });

    if (status === "reading" && !activeSession) {
      await prisma.bookReadingSession.create({
        data: { bookId, userId, startedAt: new Date() },
      });
    } else if (status === "read") {
      if (activeSession) {
        await prisma.bookReadingSession.update({
          where: { id: activeSession.id },
          data: { finishedAt: new Date() },
        });
      } else {
        await prisma.bookReadingSession.create({
          data: { bookId, userId, finishedAt: new Date() },
        });
      }
    }
  }

  return {
    bookId: row.bookId,
    status: row.status as ShelfStatus,
    plannedStartAt: row.plannedStartAt ?? null,
    reason: row.reason ?? null,
    slug: row.book.slug ?? null,
  };
}

export async function updateReadingSession(
  userId: number,
  bookId: number,
  sessionId: number,
  updates: UpdateReadingSessionBody,
): Promise<void> {
  const session = await prisma.bookReadingSession.findFirst({
    where: { id: sessionId, bookId, userId },
    select: { id: true },
  });
  if (!session) throw new NotFoundError("Сессия чтения не найдена");

  await validateCurrentPage(bookId, updates.currentPage);

  await prisma.bookReadingSession.update({
    where: { id: session.id },
    data: {
      ...(updates.currentPage !== undefined
        ? { currentPage: updates.currentPage }
        : {}),
      ...(updates.startedAt !== undefined
        ? { startedAt: updates.startedAt ? new Date(updates.startedAt) : null }
        : {}),
      ...(updates.finishedAt !== undefined
        ? {
            finishedAt: updates.finishedAt
              ? new Date(updates.finishedAt)
              : null,
          }
        : {}),
      ...(updates.rating !== undefined ? { rating: updates.rating } : {}),
    },
  });
}

export async function deleteReadingSession(
  userId: number,
  bookId: number,
  sessionId: number,
): Promise<void> {
  const session = await prisma.bookReadingSession.findFirst({
    where: { id: sessionId, bookId, userId },
    select: { id: true },
  });
  if (!session) throw new NotFoundError("Сессия чтения не найдена");
  await prisma.bookReadingSession.delete({ where: { id: sessionId } });
}

/** Полная очистка истории чтения книги (все сессии разом, с подтверждением на фронте) */
export async function clearReadingSessions(
  userId: number,
  bookId: number,
): Promise<void> {
  const shelfEntry = await prisma.bookStatus.findUnique({
    where: { bookId_userId: { bookId, userId } },
    select: { status: true },
  });
  if (!shelfEntry) throw new NotFoundError("Книга не найдена на полке");
  await prisma.bookReadingSession.deleteMany({ where: { bookId, userId } });
}

async function validateCurrentPage(
  bookId: number,
  currentPage: number | null | undefined,
) {
  if (currentPage === undefined || currentPage === null) return;
  const book = await prisma.book.findUnique({
    where: { id: bookId },
    select: { pageCount: true },
  });
  if (!book) throw new NotFoundError("Книга не найдена");
  if (book.pageCount !== null && currentPage > book.pageCount) {
    throw new ValidationError(
      "Текущая страница больше количества страниц книги",
    );
  }
}

export async function createReadingSession(
  userId: number,
  bookId: number,
  updates: UpdateReadingSessionBody,
) {
  const shelfEntry = await prisma.bookStatus.findUnique({
    where: { bookId_userId: { bookId, userId } },
    select: { status: true },
  });
  if (!shelfEntry) throw new NotFoundError("Книга не найдена на полке");
  if (shelfEntry.status === "want_to_read") {
    throw new ValidationError("Сначала переведите книгу в статус «Читаю»");
  }

  await validateCurrentPage(bookId, updates.currentPage);
  return prisma.bookReadingSession.create({
    data: {
      bookId,
      userId,
      startedAt: updates.startedAt ? new Date(updates.startedAt) : null,
      finishedAt: updates.finishedAt ? new Date(updates.finishedAt) : null,
      currentPage: updates.currentPage ?? null,
      rating: updates.rating ?? null,
    },
    select: {
      id: true,
      startedAt: true,
      finishedAt: true,
      currentPage: true,
      rating: true,
      clientId: true,
    },
  });
}

export async function updatePlannedStartDate(
  userId: number,
  bookId: number,
  plannedStartAt: string | null,
): Promise<void> {
  const shelfEntry = await prisma.bookStatus.findUnique({
    where: { bookId_userId: { bookId, userId } },
    select: { status: true },
  });
  if (!shelfEntry) throw new NotFoundError("Книга не найдена на полке");
  if (shelfEntry.status !== "want_to_read") {
    throw new ValidationError(
      "Желаемую дату можно задать только для книг в планах",
    );
  }

  await prisma.bookStatus.update({
    where: { bookId_userId: { bookId, userId } },
    data: { plannedStartAt: plannedStartAt ? new Date(plannedStartAt) : null },
  });
}

/**
 * Снять отметку с книги. Не ошибка, если отметки не было.
 */
export async function removeShelfStatus(
  userId: number,
  bookId: number,
): Promise<void> {
  await prisma.bookStatus.deleteMany({ where: { bookId, userId } });
}

/**
 * Снять отметки с набора книг одним запросом.
 * Принимает ключи книг строками: числовые используются как Book.id,
 * нечисловые (книги коллекций) пропускаются — статусы на них всегда
 * хранятся под числовым id, созданным при отметке.
 * Используется при создании тир-листа из секции полки (или всей полки).
 */
export async function removeShelfBooks(
  userId: number,
  bookKeys: string[],
): Promise<{ removed: number }> {
  const bookIds = bookKeys
    .map(resolveBookId)
    .filter((id): id is number => id !== null);
  if (bookIds.length === 0) return { removed: 0 };
  const result = await prisma.bookStatus.deleteMany({
    where: { userId, bookId: { in: bookIds } },
  });
  return { removed: result.count };
}

/**
 * Импорт гостевой полки в аккаунт после входа.
 * Merge: гость дополняет серверную полку, статусы гостя побеждают.
 * Числовые ключи — существующие книги вне архива; строковые ключи (книги коллекций)
 * находят/создают запись Book по переданным данным. Записи без данных
 * пропускаются (гостевая полка могла сохраниться до введения meta).
 */
export async function importShelf(
  userId: number,
  items: Array<{
    bookKey: string;
    status: ShelfStatus;
    plannedStartAt?: string | null;
    reason?: string | null;
    book?: ShelfBookData;
    readingSessions?: Array<{
      clientId?: string;
      startedAt: string | null;
      finishedAt: string | null;
      currentPage: number | null;
      rating: number | null;
    }>;
  }>,
  opts?: { skipExisting?: boolean },
): Promise<{ imported: number; skipped: number }> {
  if (items.length === 0) return { imported: 0, skipped: 0 };

  const numericIds = items
    .map(({ bookKey }) => resolveBookId(bookKey))
    .filter((id): id is number => id !== null);
  const activeBooks = numericIds.length
    ? await prisma.book.findMany({
        where: { id: { in: numericIds }, mergedIntoId: null },
        select: { id: true },
      })
    : [];
  const activeIds = new Set(activeBooks.map(({ id }) => id));

  // Существующие статусы полки — для skipExisting (LiveLib-импорт не
  // перезаписывает статусы, которые пользователь уже выставил сам)
  const existingStatuses = new Map<number, ShelfStatus>();
  if (opts?.skipExisting) {
    const rows = await prisma.bookStatus.findMany({
      where: { userId },
      select: { bookId: true, status: true },
    });
    for (const row of rows) {
      existingStatuses.set(row.bookId, row.status as ShelfStatus);
    }
  }

  let imported = 0;
  let skipped = 0;
  for (const item of items) {
    let bookId = resolveBookId(item.bookKey);

    if (bookId === null) {
      if (!item.book?.title) continue; // нет данных для создания — пропускаем
      bookId = await findOrCreateBook(userId, item.book);
    } else if (!activeIds.has(bookId)) {
      continue;
    }

    if (opts?.skipExisting && existingStatuses.has(bookId)) {
      skipped += 1;
      continue;
    }

    await prisma.bookStatus.upsert({
      where: { bookId_userId: { bookId, userId } },
      create: {
        bookId,
        userId,
        status: item.status,
        reason:
          item.status === "anhol"
            ? item.reason?.trim().slice(0, 500) || null
            : null,
        plannedStartAt:
          item.status === "want_to_read" && item.plannedStartAt
            ? new Date(item.plannedStartAt)
            : null,
      },
      update: {
        status: item.status,
        reason:
          item.status === "anhol"
            ? item.reason !== undefined
              ? item.reason?.trim().slice(0, 500) || null
              : undefined
            : null,
        plannedStartAt:
          item.status === "want_to_read"
            ? item.plannedStartAt
              ? new Date(item.plannedStartAt)
              : null
            : null,
      },
    });
    if (isReadingVoteBucket(item.status)) {
      await castUserReadingVote(bookId, userId, item.status);
    }
    for (const session of item.readingSessions ?? []) {
      if (!session.clientId) continue;
      const existingSession = await prisma.bookReadingSession.findFirst({
        where: { bookId, userId, clientId: session.clientId },
        select: { id: true },
      });
      if (existingSession) continue;

      await prisma.bookReadingSession.create({
        data: {
          bookId,
          userId,
          clientId: session.clientId,
          startedAt: session.startedAt ? new Date(session.startedAt) : null,
          finishedAt: session.finishedAt ? new Date(session.finishedAt) : null,
          currentPage: session.currentPage,
          rating: session.rating,
        },
      });
    }
    imported += 1;
  }

  return { imported, skipped };
}

/**
 * Переупорядочивание полки после drag-and-drop. Вкладки независимы:
 * - без status: порядок «Всех книг» — sortOrder, разрывы рядов — rowStart;
 * - со status: порядок вкладки статуса — statusSortOrder, разрывы —
 *   statusRowStart; остальные книги и глобальный порядок не трогаются.
 * Не попавшие в список книги дописываются в прежнем порядке, чужие id
 * игнорируются. Возвращает число книг в изменённой области.
 */
export async function reorderShelf(
  userId: number,
  bookIds: number[],
  status?: ShelfStatus,
  rowStartIds?: number[],
): Promise<number> {
  const rows = await prisma.bookStatus.findMany({
    where: status ? { userId, status } : { userId },
    select: { bookId: true },
    orderBy: status
      ? [
          { statusSortOrder: { sort: "asc", nulls: "last" } },
          { createdAt: "asc" },
        ]
      : [{ sortOrder: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
  });

  const existing = new Set(rows.map((row) => row.bookId));
  const seen = new Set<number>();
  const ordered = [
    ...bookIds.filter((id) => existing.has(id) && !seen.has(id) && seen.add(id)),
    ...rows.map((row) => row.bookId).filter((id) => !seen.has(id)),
  ];

  const rowStartSet = rowStartIds ? new Set(rowStartIds) : null;
  const orderKey = status ? "statusSortOrder" : "sortOrder";
  const flagKey = status ? "statusRowStart" : "rowStart";

  await prisma.$transaction(async (tx) => {
    for (const [index, bookId] of ordered.entries()) {
      const data = {
        [orderKey]: index,
        ...(rowStartSet ? { [flagKey]: rowStartSet.has(bookId) } : {}),
      };
      await tx.bookStatus.updateMany({ where: { userId, bookId }, data });
    }
  });
  return ordered.length;
}

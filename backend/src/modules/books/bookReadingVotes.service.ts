// backend/src/modules/books/bookReadingVotes.service.ts
// Накопительные голоса за книгу по статусам чтения.
// Голос пользователя/гостя один на книгу и перемещается между bucket'ами
// при смене статуса. Удаление с полки или из тир-листа голос не отнимает.
// Тир-лист даёт отдельный +1 в «Прочли» за уникального пользователя.
import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { normTitleForSql } from "../tier-lists/tierList.books.service.js";

export const READING_VOTE_BUCKETS = ["want_to_read", "reading", "read"] as const;
export type ReadingVoteBucket = (typeof READING_VOTE_BUCKETS)[number];

export interface ReadingStatusCounts {
  wantToRead: number;
  reading: number;
  read: number;
}

const BUCKET_TO_COUNT_KEY: Record<ReadingVoteBucket, keyof ReadingStatusCounts> = {
  want_to_read: "wantToRead",
  reading: "reading",
  read: "read",
};

export function isReadingVoteBucket(value: string): value is ReadingVoteBucket {
  return (READING_VOTE_BUCKETS as readonly string[]).includes(value);
}

export function statusUserSourceKey(userId: number): string {
  return `status:user:${userId}`;
}

export function statusGuestSourceKey(guestToken: string): string {
  return `status:guest:${guestToken}`;
}

export function tierListUserSourceKey(userId: number): string {
  return `tierlist:user:${userId}`;
}

/** Текущие суммы голосов по книге. */
export async function getReadingStatusCounts(
  bookId: number,
): Promise<ReadingStatusCounts> {
  const counts: ReadingStatusCounts = { wantToRead: 0, reading: 0, read: 0 };
  const rows = (await prisma.bookReadingVote.groupBy({
    by: ["bucket"] as Prisma.BookReadingVoteScalarFieldEnum[],
    where: { bookId },
    _count: { _all: true },
  })) as unknown as Array<{ bucket: string; _count: { _all: number } }>;

  for (const row of rows) {
    if (isReadingVoteBucket(row.bucket)) {
      counts[BUCKET_TO_COUNT_KEY[row.bucket]] = row._count._all;
    }
  }
  return counts;
}

/**
 * Идемпотентная синхронизация накопительных голосов книги:
 * - досчитывает статусы полки (status:user:<id>) и обновляет bucket при смене статуса;
 * - досчитывает тир-листы (tierlist:user:<id>) как +1 в «Прочли»;
 * - никогда не удаляет существующие голоса и не трогает anhol.
 */
export async function syncBookReadingVotes(
  bookId: number,
  book: { title: string; author: string | null },
): Promise<void> {
  await prisma.$executeRaw`
    INSERT INTO "book_reading_votes"
      ("book_id", "source_key", "bucket", "user_id", "created_at", "updated_at")
    SELECT
      bs."bookId",
      'status:user:' || bs."userId"::text,
      bs.status,
      bs."userId",
      NOW(),
      NOW()
    FROM "book_statuses" bs
    WHERE bs."bookId" = ${bookId}
      AND bs.status IN ('want_to_read', 'reading', 'read')
    ON CONFLICT ("book_id", "source_key") DO UPDATE
    SET "bucket" = EXCLUDED."bucket",
        "updated_at" = NOW()
    WHERE "book_reading_votes"."bucket" <> EXCLUDED."bucket"
  `;

  const titleNorm = normTitleForSql(book.title);
  const authorNorm = book.author ? normTitleForSql(book.author) : null;

  // Тир-листы матчатся по нормализованным названию и автору (как в bookPage.service)
  await prisma.$executeRaw`
    INSERT INTO "book_reading_votes"
      ("book_id", "source_key", "bucket", "user_id", "created_at", "updated_at")
    SELECT
      ${bookId},
      'tierlist:user:' || t."userId",
      'read',
      t."userId",
      NOW(),
      NOW()
    FROM (
      SELECT DISTINCT tl."userId"
      FROM "tier_lists" tl
      JOIN "BookPlacement" bp ON bp."tierListId" = tl.id
      JOIN "Book" b ON b.id = bp."bookId"
      WHERE lower(trim(regexp_replace(translate(b.title, 'Ёё', 'Ее'), '\s+', ' ', 'g'))) = ${titleNorm}
        AND (
          ${authorNorm}::text IS NULL
          OR (
            b.author IS NOT NULL
            AND lower(trim(regexp_replace(translate(b.author, 'Ёё', 'Ее'), '\s+', ' ', 'g'))) = ${authorNorm}
          )
        )
    ) t
    ON CONFLICT ("book_id", "source_key") DO NOTHING
  `;
}

/** Установить/переместить голос пользователя за книгу. */
export async function castUserReadingVote(
  bookId: number,
  userId: number,
  status: ReadingVoteBucket,
): Promise<void> {
  const sourceKey = statusUserSourceKey(userId);
  await prisma.bookReadingVote.upsert({
    where: { bookId_sourceKey: { bookId, sourceKey } },
    create: {
      bookId,
      sourceKey,
      bucket: status,
      userId,
      guestToken: null,
    },
    update: { bucket: status },
  });
}

/** Установить/переместить голос гостя и вернуть обновлённые счётчики. */
export async function castGuestReadingVote(
  bookId: number,
  guestToken: string,
  status: ReadingVoteBucket,
): Promise<ReadingStatusCounts> {
  const sourceKey = statusGuestSourceKey(guestToken);
  await prisma.bookReadingVote.upsert({
    where: { bookId_sourceKey: { bookId, sourceKey } },
    create: {
      bookId,
      sourceKey,
      bucket: status,
      userId: null,
      guestToken,
    },
    update: { bucket: status, guestToken },
  });
  return getReadingStatusCounts(bookId);
}

/**
 * Перенос гостевых голосов в аккаунт после входа.
 * Если у аккаунта уже есть голос за книгу — гостевой остаётся отдельным
 * (ничего не вычитаем).
 */
export async function claimGuestReadingVotes(
  userId: number,
  guestToken: string,
): Promise<{ moved: number }> {
  const guestKey = statusGuestSourceKey(guestToken);
  const userKey = statusUserSourceKey(userId);

  const guestVotes = await prisma.bookReadingVote.findMany({
    where: { sourceKey: guestKey, guestToken },
    select: { id: true, bookId: true },
  });
  if (guestVotes.length === 0) return { moved: 0 };

  const bookIds = guestVotes.map((vote) => vote.bookId);
  const existing = await prisma.bookReadingVote.findMany({
    where: {
      sourceKey: userKey,
      userId,
      bookId: { in: bookIds },
    },
    select: { bookId: true },
  });
  const occupied = new Set(existing.map((row) => row.bookId));
  const toMove = guestVotes.filter((vote) => !occupied.has(vote.bookId));
  if (toMove.length === 0) return { moved: 0 };

  await prisma.bookReadingVote.updateMany({
    where: { id: { in: toMove.map((vote) => vote.id) } },
    data: {
      sourceKey: userKey,
      userId,
      guestToken: null,
    },
  });
  return { moved: toMove.length };
}

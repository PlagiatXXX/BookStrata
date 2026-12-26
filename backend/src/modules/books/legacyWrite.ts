import type { Prisma } from '@prisma/client';
import { ConflictError } from '../../lib/errors.js';

/** Один порядок блокировок с prepareWrite. После ожидания нужен новый снимок READ COMMITTED. */
export async function canWriteLegacyBook(tx: Prisma.TransactionClient, id: number) {
  await tx.$queryRaw`SELECT id FROM "Book" WHERE id = ${id} FOR UPDATE`;
  const protectedRows = await tx.$queryRaw<{ id: number }[]>`
    SELECT book_id AS id FROM book_editorial_drafts WHERE book_id = ${id}
    UNION ALL SELECT book_id AS id FROM book_editorial_publications WHERE book_id = ${id}
    UNION ALL SELECT id FROM "Book" WHERE id = ${id} AND "mergedIntoId" IS NOT NULL LIMIT 1`;
  return !protectedRows?.length;
}

export async function lockLegacyBook(tx: Prisma.TransactionClient, id: number) {
  if (!await canWriteLegacyBook(tx, id)) throw new ConflictError('Книга изменилась. Откройте актуальную версию в редакторе книг.');
}

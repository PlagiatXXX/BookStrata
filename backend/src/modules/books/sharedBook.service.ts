import type { BookSource, Prisma } from '@prisma/client';
import { sanitize } from '../../lib/sanitizer.js';
import { createBookWithSlug } from '../../lib/slug.js';
import { matchBook, normalizeTitle, type BookCandidate } from './bookMatching.service.js';

interface SharedBookInput {
  confirmMatch?: (candidate: BookCandidate) => boolean;
  title: string;
  author?: string | null;
  authorId?: number | null;
  source?: BookSource | null;
  externalId?: string | null;
  coverImageUrl?: string | null;
  description?: string | null;
  genre?: string | null;
  tags?: string[];
  pageCount?: number | null;
  publishedYear?: number | null;
}

/** Вызывать внутри транзакции. Запрос с внешним ID и ручной ввод могут
 * прийти одновременно. Сериализуем их по названию до первого чтения.
 * SELECT 1 оставляет возвращаемый PostgreSQL void за пределами Prisma. */
export async function resolveSharedBook(
  tx: Prisma.TransactionClient,
  userId: number | null,
  input: SharedBookInput,
): Promise<{ id: number; created?: boolean }> {
  const title = input.title.trim();
  const author = input.author?.trim() || null;
  const authorId = input.authorId ?? null;
  const externalId = input.source && input.source !== 'local' ? input.externalId?.trim() || null : null;
  const source = externalId ? input.source ?? null : null;
  const normalized = normalizeTitle(title);
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`book:title:${normalized}`}, 0))`;
  if (source && externalId) {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`book:id:${source}:${externalId}`}, 0))`;
    const exact = await tx.book.findFirst({
      where: { source, externalId, mergedIntoId: null },
      orderBy: [{ status: 'desc' }, { legacyExternalCopy: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    if (exact) return { id: exact.id };
    const match = await tx.bookEditionMatch.findFirst({
      where: { source, externalId, book: { mergedIntoId: null, externalId: null } },
      select: { bookId: true },
    });
    if (match) return { id: match.bookId };
  }

  if (normalized && (authorId != null || (author && normalizeTitle(author)))) {
    for (const statusFilter of ['published', 'draft'] as const) {
      const { book } = await matchBook(tx, { title, author, authorId }, { statusFilter, fuzzy: false });
      if (!book) continue;
      if (input.publishedYear != null && book.publishedYear != null && input.publishedYear !== book.publishedYear) continue;
      if (authorId != null && book.authorId != null && authorId !== book.authorId) continue;
      if (externalId && book.externalId) continue; // другой ID, точный проверили выше
      if (source && externalId && input.confirmMatch && statusFilter === 'published') {
        const linked = await tx.bookEditionMatch.findUnique({ where: { bookId: book.id } });
        if (linked && (linked.source !== source || linked.externalId !== externalId)) continue;
      }
      if (input.confirmMatch && !input.confirmMatch(book)) break;
      if (source && externalId && statusFilter === 'published') {
        const match = await tx.bookEditionMatch.upsert({
          where: { bookId: book.id },
          create: { bookId: book.id, source, externalId },
          update: {},
        });
        if (match.source !== source || match.externalId !== externalId) continue;
      } else if (source && externalId) {
        const updated = await tx.book.updateMany({
          where: { id: book.id, status: 'draft', mergedIntoId: null, externalId: null },
          data: { source, externalId },
        });
        if (!updated.count) continue;
      }
      return { id: book.id };
    }
  }

  const { id } = await createBookWithSlug(tx, {
    title, author, authorId, source, externalId,
    status: 'draft', userId: null, createdById: userId,
    coverImageUrl: input.coverImageUrl ?? '',
    description: input.description ? sanitize(input.description) : null,
    genre: input.genre ? sanitize(input.genre) : null,
    tags: input.tags ?? [],
    pageCount: input.pageCount ?? null,
    publishedYear: input.publishedYear ?? null,
  });
  return { id, created: true };
}

import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";

const BOOK_SELECT = {
  id: true,
  slug: true,
  title: true,
  author: true,
  coverImageUrl: true,
} as const;

/**
 * Получить трендовые книги:
 *  1. Сначала — книги с isTrending: true (ручная опция админа)
 *  2. Потом — добираем до limit по уникальным просмотрам за все время
 *
 * Уникальные просмотры = COUNT(DISTINCT COALESCE(userId::text, ip))
 * для событий page_view с url, содержащим /books/.
 */
const TRENDING_CACHE_TTL_MS = 5 * 60 * 1000;
let trendingCache: { at: number; limit: number; books: Awaited<ReturnType<typeof fetchTrendingBooks>> } | null = null;

export async function getTrendingBooks(limit = 8) {
  const now = Date.now();
  if (trendingCache && trendingCache.limit === limit && now - trendingCache.at < TRENDING_CACHE_TTL_MS) {
    return trendingCache.books;
  }
  const books = await fetchTrendingBooks(limit);
  trendingCache = { at: now, limit, books };
  return books;
}

/** Сбросить in-memory кэш трендов (например, после правки книги в админке). */
export function invalidateTrendingCache() {
  trendingCache = null;
}

async function fetchTrendingBooks(limit = 8) {
  // 1. Ручные книги (isTrending: true)
  const manualBooks = await prisma.book.findMany({
    where: {
      status: "published",
      isTrending: true,
      coverImageUrl: { not: "" },
    },
    orderBy: { updatedAt: "desc" },
    take: limit,
    select: BOOK_SELECT,
  });

  const remaining = limit - manualBooks.length;
  if (remaining <= 0) return manualBooks.slice(0, limit);

  // 2. Книги по уникальным просмотрам (исключая уже выбранные)
  const manualIds = manualBooks.map((b) => b.id);

  // Подсчёт уникальных просмотров по slug.
  // Slug извлекаем из url один раз на событие (substring), джойн с Book —
  // по равенству slug. Старый вариант с position(slug IN url) делал
  // подстроковый поиск по каждой паре «событие × книга» и деградировал
  // по мере роста analytics_events (одиночный запрос — секунды).
  const viewRows = await prisma.$queryRaw<
    Array<{ slug: string; unique_views: bigint }>
  >`
    WITH extracted AS (
      SELECT
        substring(ae.url from '/books/([^/?#]+)') AS slug,
        COUNT(DISTINCT COALESCE(ae."userId"::text, ae.ip)) AS unique_views
      FROM "analytics_events" ae
      WHERE ae.event = 'page_view'
        AND ae.url LIKE '%/books/%'
      GROUP BY slug
    )
    SELECT e.slug, e.unique_views
    FROM extracted e
    JOIN "Book" b ON b.slug = e.slug
    WHERE b.status = 'published'
      AND b.cover_image_url != ''
      ${manualIds.length > 0 ? Prisma.sql`AND b.id NOT IN (${Prisma.join(manualIds)})` : Prisma.empty}
    ORDER BY e.unique_views DESC
    LIMIT ${remaining}
  `;

  if (viewRows.length === 0) return manualBooks;

  // Загружаем полные данные книг по slug
  const slugs = viewRows.map((r) => r.slug);
  const booksBySlug = new Map(
    (
      await prisma.book.findMany({
        where: { slug: { in: slugs } },
        select: BOOK_SELECT,
      })
    ).map((b) => [b.slug, b]),
  );

  // Сохраняем порядок из SQL (по убыванию просмотров)
  const viewBooks = viewRows
    .map((r) => booksBySlug.get(r.slug))
    .filter((b): b is NonNullable<typeof b> => b !== undefined);

  return [...manualBooks, ...viewBooks];
}

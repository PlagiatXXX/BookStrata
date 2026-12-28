// backend/src/modules/admin-books/admin-books.service.ts
// Админка каталога книг (Фаза 7, seobook.md): листинг с фильтрами,
// правка полей + slug с историей (BookSlugHistory → 301), публикация
// только через publishBook() (инвариант полноты), ручной merge дублей,
// обогащение из Google Books, топ по просмотрам, модерация комментариев.
import { Prisma } from "@prisma/client";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import {
  sanitizeExternalRatingSources,
  type ExternalRatingSource,
} from "../books/externalRating.js";
import { excludedUserFilter } from "../analytics/analytics.service.js";
import {
  publishBookTx,
  unpublishBook,
  PUBLISH_REQUIRED_FIELDS,
  IncompleteBookError,
  type PublishRequiredField,
} from "../books/bookPublish.service.js";
import { searchBooks } from "../books/books.service.js";
import { invalidateTrendingCache } from "../books/trending.service.js";
import {
  readingGuideSchema,
  type ReadingGuide,
} from "../books/readingGuide.schema.js";
import {
  contextChainSchema,
  dropEmptyContextItems,
  type ContextChainItemInput,
} from "../books/contextChain.schema.js";
import {
  bookInsightsSchema,
  hasBookInsightsData,
  type BookInsights,
} from "../books/bookInsights.schema.js";
import {
  readingProfileSchema,
  type ReadingProfile,
} from "../books/readingProfile.schema.js";
import {
  mergeGroup,
  normalizeTitle,
  type DedupeBook,
} from "../books/bookDedupe.service.js";
import { createAuthorService } from "../authors/authors.service.js";
import { createBookWithSlug } from "../../lib/slug.js";
import { deleteIfOrphaned } from "../../lib/storage/file-cleanup.js";
import { generateBookOgFromUrl } from "../../lib/og-image.js";
import { ValidationError } from "../../lib/errors.js";
import { lockLegacyBook } from '../books/legacyWrite.js';
import { validateRemoteImageDimensions } from "../../lib/validators.js";
import {
  getBookCharactersView,
  replaceBookCharacters,
  transferCharactersIfCanonEmpty,
  type BookCharacterView,
} from "../characters/characters.service.js";
import type { BookCharacterInput } from "../characters/characters.schema.js";

const authorService = createAuthorService(prisma);

export const SERIES_ROLE_VALUES = [
  "main",
  "sequel",
  "prequel",
  "spin_off",
  "standalone",
  "side_story",
] as const;
export type SeriesRoleValue = (typeof SERIES_ROLE_VALUES)[number];

export function isSeriesRoleValue(value: unknown): value is SeriesRoleValue {
  return (
    typeof value === "string" &&
    (SERIES_ROLE_VALUES as readonly string[]).includes(value)
  );
}

const MAX_COMMENT_LENGTH = 2000;

export interface BookListParams {
  q?: string;
  status?: string;
  genre?: string;
  duplicatesOnly?: boolean;
  /** Происхождение книги: "tier-list" — есть вхождения в тир-листы пользователей,
   *  "catalog" — тир-листов нет (каталог/коллекции/знаменитости). */
  origin?: "tier-list" | "catalog";
  /** Фильтр по автору (для выбора книг в админ-редакторе контента автора) */
  authorId?: number;
  /** Фильтр по роли книги в цикле */
  seriesRole?: SeriesRoleValue;
  /** Фильтр по заключению ревью рубрики: "none" — ревью не проводилось */
  review?: ContextReviewConclusion | "none";
  sort?: string;
  offset?: number;
  limit?: number;
}

const BOOK_LIST_SELECT = {
  id: true,
  title: true,
  author: true,
  slug: true,
  status: true,
  genre: true,
  tags: true,
  coverImageUrl: true,
  animatedCoverUrl: true,
  rating: true,
  likesCount: true,
  isTrending: true,
  ageRating: true,
  publishedAt: true,
  updatedAt: true,
  mergedIntoId: true,
  source: true,
  externalId: true,
  userId: true,
  contextReviewConclusion: true,
  contextReviewedAt: true,
  _count: { select: { comments: true, placements: true, statuses: true } },
} satisfies Prisma.BookSelect;

/** Строка результата $queryRaw в searchBooksByRelevance. */
interface BookSearchRow {
  id: number;
  title: string;
  author: string | null;
  slug: string | null;
  status: string;
  genre: string | null;
  tags: string[];
  cover_image_url: string;
  rating: number | null;
  likesCount: number;
  publishedAt: Date | null;
  updated_at: Date;
  mergedIntoId: number | null;
  source: string | null;
  externalId: string | null;
  user_id: number | null;
  comments: number;
  placements: number;
  statuses: number;
}

/** Сворачивает группы AnalyticsEvent в map slug → просмотры.
 *  url бывает полным href (https://bookstrata.ru/books/x) и путём (/books/x). */
function collectViewsBySlug(
  groups: Array<{ url: string | null; _count: { url: number } }>,
) {
  const viewsBySlug = new Map<string, number>();
  for (const g of groups) {
    const slug = g.url?.split("/books/")[1]?.split("/")[0];
    if (slug && /^[a-z0-9-]+$/.test(slug)) {
      viewsBySlug.set(slug, (viewsBySlug.get(slug) ?? 0) + g._count.url);
    }
  }
  return viewsBySlug;
}

/** Блок лонгрида «Погружение в контекст»: { icon, title, text } */
type ChainBlock = { icon?: unknown; title?: unknown; text?: unknown };

/** Валидный блок contextChain с цитатой (иконка «Цитата», непустой текст) */
function isQuoteBlock(value: unknown): value is { text: string } {
  if (!value || typeof value !== "object") return false;
  const block = value as ChainBlock;
  return (
    block.icon === "format_quote" &&
    typeof block.text === "string" &&
    block.text.trim() !== ""
  );
}

/** Парные обрамляющие кавычки, которые срезаются при автозаполнении
 *  (на странице автора цитата оборачивается в «» CSS-псевдоэлементами) */
const QUOTE_PAIRS: Array<[string, string]> = [
  ["«", "»"],
  ['"', '"'],
  ["“", "”"],
  ["„", "“"],
  ["‘", "’"],
];

/** Срезает парные обрамляющие кавычки с начала и конца текста.
 *  Допускает хвост из пробелов и точек после закрывающей кавычки
 *  («Цитата». → Цитата.) — на странице автора цитата снова оборачивается
 *  в «» CSS-псевдоэлементами. Непарные кавычки не трогаются. */
function stripSurroundingQuotes(text: string): string {
  if (text.length < 2) return text;
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const [open, close] of QUOTE_PAIRS) {
    if (text[0] !== open) continue;
    const match = text.match(
      new RegExp(`^${escape(open)}([\\s\\S]+)${escape(close)}[…\\s.]*$`),
    );
    if (match) {
      // Хвост после кавычек: если там была точка/многоточие — оставляем
      // первый пунктуационный символ, пробелы отбрасываем
      const tail = match[0].slice(match[0].lastIndexOf(close) + 1);
      const punctuation = tail.match(/[.…]/)?.[0] ?? "";
      return (match[1] + punctuation).trim();
    }
  }
  return text;
}

/** Первая цитата из блоков лонгрида (icon=format_quote) | null.
 *  Нужна для автозаполнения «Избранных книг» админки авторов.
 *  Битые элементы JSON пропускаются, листинг не падает. */
export function extractPullQuote(contextChain: unknown): string | null {
  if (!Array.isArray(contextChain)) return null;
  for (const block of contextChain) {
    if (isQuoteBlock(block)) return stripSurroundingQuotes(block.text.trim());
  }
  return null;
}

/** Полный срез книги для mergeGroup (counts обязательны для pickCanon). */
async function fetchDedupeBook(b: { id: number }): Promise<DedupeBook> {
  const withCounts = await prisma.book.findUniqueOrThrow({
    where: { id: b.id },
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
  });
  return {
    id: withCounts.id,
    title: withCounts.title,
    authorId: withCounts.authorId,
    userId: withCounts.userId,
    slug: withCounts.slug,
    coverImageUrl: withCounts.coverImageUrl,
    description: withCounts.description,
    publishedAt: withCounts.publishedAt,
    status: withCounts.status,
    createdAt: withCounts.createdAt,
    updatedAt: withCounts.updatedAt,
    placementsCount: withCounts._count.placements,
    ratingsCount: withCounts._count.ratings,
    statusesCount: withCounts._count.statuses,
    collectionBooksCount: withCounts._count.collectionBooks,
    celebrityBooksCount: withCounts._count.celebrityBooks,
    commentsCount: withCounts._count.comments,
    likesCount: withCounts._count.likes,
  };
}

/** Поиск по названию/автору с релевантной сортировкой: точное совпадение →
 *  начало названия → начало автора → подстрока. Без неё при LIMIT 50 книга
 *  по подстроке «тонет» в выдаче, отсортированной по updatedAt desc, и
 *  создаётся впечатление, что поиск не находит (помогает только полное имя). */
async function searchBooksByRelevance(params: BookListParams) {
  // Нормализация ё→е: «Четвёртое крыло» должно находить «Четвертое крыло»
  // (и наоборот) — Postgres LIKE не считает их одной буквой
  const q = params.q!.trim().toLowerCase().replace(/ё/g, "е");
  const limit = Math.min(params.limit ?? 50, 200);
  const offset = params.offset ?? 0;

  // Поиск с нормализацией ё→е в колонках (replace) — count считается тем же
  // raw-запросом, иначе total разойдётся с выдачей (Prisma contains не умеет replace)
  const searchWhere = Prisma.sql`
    WHERE (lower(replace(b.title, 'ё', 'е')) LIKE ${`%${q}%`}
        OR lower(replace(coalesce(b.author, ''), 'ё', 'е')) LIKE ${`%${q}%`}
        OR b.id IN (
          SELECT book_id FROM book_editorial_drafts
          WHERE replace(lower(payload->'book'->>'title'), 'ё', 'е') LIKE ${`%${q}%`}
             OR replace(lower((payload->'book'->'authors')::text), 'ё', 'е') LIKE ${`%${q}%`}
        ))
      ${params.status ? Prisma.sql`AND b.status::text = ${params.status}` : Prisma.empty}
      ${params.genre ? Prisma.sql`AND b.genre = ${params.genre}` : Prisma.empty}
      ${params.duplicatesOnly ? Prisma.sql`AND b."mergedIntoId" IS NOT NULL` : Prisma.sql`AND b."mergedIntoId" IS NULL`}
      ${params.origin === "tier-list" ? Prisma.sql`AND (b.user_id IS NOT NULL OR EXISTS (SELECT 1 FROM "BookPlacement" p2 WHERE p2."bookId" = b.id))` : Prisma.empty}
      ${params.origin === "catalog" ? Prisma.sql`AND NOT EXISTS (SELECT 1 FROM "BookPlacement" p3 WHERE p3."bookId" = b.id) AND b.user_id IS NULL` : Prisma.empty}
      ${params.authorId != null ? Prisma.sql`AND b."authorId" = ${params.authorId}` : Prisma.empty}
  `;

  const [total, rows] = await Promise.all([
    prisma
      .$queryRaw<Array<{ count: number }>>(
        Prisma.sql`
      SELECT COUNT(*)::int AS count FROM "Book" b
      ${searchWhere}
    `,
      )
      .then((r) => r[0]?.count ?? 0),
    prisma.$queryRaw<BookSearchRow[]>(Prisma.sql`
      SELECT b.id, b.title, b.author, b.slug, b.status, b.genre, b.tags,
             b.cover_image_url, b.rating, b."likesCount", b."publishedAt",
             b."updated_at", b."mergedIntoId", b.source, b."externalId",
             b.user_id,
             (SELECT COUNT(*)::int FROM "book_comments" c WHERE c."bookId" = b.id) AS comments,
             (SELECT COUNT(*)::int FROM "BookPlacement" p WHERE p."bookId" = b.id) AS placements,
             (SELECT COUNT(*)::int FROM book_statuses s WHERE s."bookId" = b.id) AS statuses
      FROM "Book" b
      ${searchWhere}
      ORDER BY CASE
          WHEN lower(replace(b.title, 'ё', 'е')) = ${q} THEN 0
          WHEN lower(replace(b.title, 'ё', 'е')) LIKE ${`${q}%`} THEN 1
          WHEN lower(replace(coalesce(b.author, ''), 'ё', 'е')) LIKE ${`${q}%`} THEN 2
          ELSE 3
        END, b.title ASC
      LIMIT ${limit} OFFSET ${offset}
    `),
  ]);

  return {
    items: rows.map((r) => ({
      id: r.id,
      title: r.title,
      author: r.author,
      slug: r.slug,
      status: r.status,
      genre: r.genre,
      tags: r.tags,
      coverImageUrl: r.cover_image_url,
      rating: r.rating,
      likesCount: r.likesCount,
      publishedAt: r.publishedAt,
      updatedAt: r.updated_at,
      mergedIntoId: r.mergedIntoId,
      source: r.source,
      externalId: r.externalId,
      userId: r.user_id,
      _count: {
        comments: r.comments,
        placements: r.placements,
        statuses: r.statuses,
      },
    })),
    total,
  };
}

/** Владелец (username) и тир-листы (названия, ≤5) для книг из тир-листов.
 *  Двумя запросами: user.findMany (по userId) и bookPlacement.findMany
 *  (только для книг с вхождениями). Для каталога (userId = null) —
 *  без запросов: ownerUsername = null, tierListNames = []. */
async function enrichWithOwnerAndTierLists(
  items: Array<{
    id: number;
    userId: number | null;
    slug: string | null;
    _count: { placements: number };
  }>,
) {
  const userIds = [
    ...new Set(
      items.map((i) => i.userId).filter((v): v is number => v != null),
    ),
  ];
  const ownerById = new Map<number, string>();
  if (userIds.length > 0) {
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, username: true },
    });
    for (const u of users) ownerById.set(u.id, u.username);
  }

  const withPlacements = items.filter((i) => i._count.placements > 0);
  const tierListNames = new Map<number, string[]>();
  if (withPlacements.length > 0) {
    const rows = await prisma.bookPlacement.findMany({
      where: { bookId: { in: withPlacements.map((i) => i.id) } },
      select: { bookId: true, tierList: { select: { title: true } } },
    });
    for (const r of rows) {
      const list = tierListNames.get(r.bookId) ?? [];
      if (list.length < 5) list.push(r.tierList.title);
      tierListNames.set(r.bookId, list);
    }
  }

  return items.map((i) => ({
    ...i,
    ownerUsername: i.userId != null ? (ownerById.get(i.userId) ?? null) : null,
    tierListNames: tierListNames.get(i.id) ?? [],
  }));
}

export async function listBooks(params: BookListParams) {
  const searchResult = params.q?.trim()
    ? await searchBooksByRelevance(params)
    : null;

  const where: Prisma.BookWhereInput = {};
  const orFilters: Prisma.BookWhereInput[] = [];
  if (params.q) {
    orFilters.push(
      { title: { contains: params.q, mode: "insensitive" } },
      { author: { contains: params.q, mode: "insensitive" } },
    );
  }
  if (params.status)
    where.status = params.status as Prisma.BookWhereInput["status"];
  if (params.genre) where.genre = params.genre;
  if (isSeriesRoleValue(params.seriesRole)) {
    where.seriesRole = params.seriesRole;
  }
  if (params.authorId != null && Number.isFinite(params.authorId))
    where.authorId = params.authorId;
  if (params.review === "none") {
    where.contextReviewConclusion = null;
  } else if (isContextReviewConclusion(params.review)) {
    where.contextReviewConclusion = params.review;
  }
  where.mergedIntoId = params.duplicatesOnly ? { not: null } : null;
  // «Из тир-листов»: личные книги (userId) + легаси-общие, у которых есть вхождения
  if (params.origin === "tier-list") {
    orFilters.push({ userId: { not: null } }, { placements: { some: {} } });
  }
  if (params.origin === "catalog") {
    where.placements = { none: {} };
    where.userId = null;
  }
  if (orFilters.length > 0) where.OR = orFilters;

  const sort = params.sort ?? "updatedAt";
  const isViewsSort = sort === "views";

  // Просмотры считаем одной агрегацией по всем /books/ и привязываем по slug
  // Важно: при сортировке по просмотрам нужен доступ ко ВСЕМ slug ДО пагинации,
  // чтобы отсортировать и взять top-N. Поэтому для views-сортировки
  // сначала считаем просмотры, потом пагинируем по отсортированному списку.
  const viewGroups = await prisma.analyticsEvent.groupBy({
    by: ["url"],
    where: {
      event: "page_view",
      url: { contains: "/books/" },
      ...excludedUserFilter,
    },
    _count: { url: true },
  });
  const viewsBySlug = collectViewsBySlug(viewGroups);

  const orderBy: Prisma.BookOrderByWithRelationInput =
    sort === "rating"
      ? { rating: "desc" }
      : sort === "likesCount"
        ? { likesCount: "desc" }
        : sort === "title"
          ? { title: "asc" }
          : { updatedAt: "desc" };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let items: any[];
  let total: number;

  if (searchResult) {
    items = searchResult.items;
    total = searchResult.total;
  } else if (isViewsSort) {
    // Сортировка по просмотрам: берём ВСЕ книги (без пагинации),
    // сортируем по views desc, потом пагинируем в памяти.
    const allBooks = await prisma.book.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      select: BOOK_LIST_SELECT,
    });
    total = allBooks.length;

    // Сортируем по просмотрам desc, при равенстве — по updatedAt desc
    allBooks.sort((a, b) => {
      const va = viewsBySlug.get(a.slug ?? "") ?? 0;
      const vb = viewsBySlug.get(b.slug ?? "") ?? 0;
      if (vb !== va) return vb - va;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    const offset = params.offset ?? 0;
    const limit = Math.min(params.limit ?? 50, 200);
    items = allBooks.slice(offset, offset + limit);
  } else {
    [items, total] = await Promise.all([
      prisma.book.findMany({
        where,
        orderBy,
        skip: params.offset ?? 0,
        take: Math.min(params.limit ?? 50, 200),
        select: BOOK_LIST_SELECT,
      }),
      prisma.book.count({ where }),
    ]);
  }

  // Запрашиваем только признак защиты и рабочее название для текущей страницы.
  // Весь документ с отчётами и служебными заметками остаётся в редакторе.
  const [enriched, editorial] = await Promise.all([
    enrichWithOwnerAndTierLists(items),
    items.length ? prisma.$queryRaw<{ id: number; title: string | null }[]>`
      SELECT b.id, d.payload->'book'->>'title' AS title
      FROM "Book" b LEFT JOIN book_editorial_drafts d ON d.book_id = b.id
      WHERE b.id IN (${Prisma.join(items.map(book => book.id))})
        AND (d.book_id IS NOT NULL OR EXISTS (
          SELECT 1 FROM book_editorial_publications p WHERE p.book_id = b.id
        ))` : [],
  ]);
  const draftTitles = new Map(editorial.map(row => [row.id, row.title]));

  // Цитаты лонгридов — для автозаполнения «Избранных книг» админки авторов
  // (запрашивается только при фильтре по authorId — селект showcase)
  let withPullQuote = enriched;
  if (params.authorId != null && Number.isFinite(params.authorId) && enriched.length > 0) {
    const chains = await prisma.book.findMany({
      where: { id: { in: enriched.map((b) => b.id) } },
      select: { id: true, contextChain: true },
    });
    const quoteById = new Map(
      chains.map((c) => [c.id, extractPullQuote(c.contextChain)]),
    );
    withPullQuote = enriched.map((b) => ({
      ...b,
      pullQuote: quoteById.get(b.id) ?? null,
    }));
  }

  return {
    items: withPullQuote.map((book) => ({
      ...book,
      editorialProtected: draftTitles.has(book.id),
      draftTitle: draftTitles.get(book.id) ?? null,
      views: viewsBySlug.get(book.slug ?? "") ?? 0,
    })),
    total,
  };
}

/** Полная книга для редактора (contextChain, история slug, персонажи). */
export async function getBookAdmin(id: number, tx?: Prisma.TransactionClient) {
  const book = await (tx ?? prisma).book.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      author: true,
      authorId: true,
      slug: true,
      status: true,
      genre: true,
      tags: true,
      description: true,
      coverImageUrl: true,
      ogImageUrl: true,
      animatedCoverUrl: true,
      publishedYear: true,
      pageCount: true,
      ageRating: true,
      isbn: true,
      rating: true,
      externalRatings: true,
      likesCount: true,
      isTrending: true,
      contextChain: true,
      contextReviewConclusion: true,
      contextReviewedAt: true,
      readingGuide: true,
      bookInsights: true,
      readingProfile: true,
      createdById: true,
      source: true,
      externalId: true,
      mergedIntoId: true,
      publishedAt: true,
      createdAt: true,
      updatedAt: true,
      seriesId: true,
      seriesOrder: true,
      seriesRole: true,
      series: { select: { id: true, name: true, slug: true } },
      slugHistory: { select: { id: true, oldSlug: true, createdAt: true } },
      authorRel: { select: { name: true } },
    },
  });
  if (!book) {
    return null;
  }
  const characters = tx ? await getBookCharactersView(id, tx) : await getBookCharactersView(id);
  return { ...book, characters };
}

/** Заменяет список персонажей книги после проверки её существования. */
export async function updateBookCharactersAdmin(
  id: number,
  items: BookCharacterInput[],
): Promise<BookCharacterView[]> {
  const book = await prisma.book.findUnique({
    where: { id },
    select: { id: true, ...editorialState },
  });
  if (!book) {
    throw new AdminBookError("Книга не найдена", "book_not_found");
  }
  requireLegacyBook(book);
  return replaceBookCharacters(id, items);
}

/** Заключения итогового ревью рубрики (этап 3) */
export const CONTEXT_REVIEW_CONCLUSIONS = [
  "ready",
  "attention_needed",
  "fix_required",
  "unverified",
] as const;

export type ContextReviewConclusion =
  (typeof CONTEXT_REVIEW_CONCLUSIONS)[number];

export function isContextReviewConclusion(
  value: unknown,
): value is ContextReviewConclusion {
  return (
    typeof value === "string" &&
    (CONTEXT_REVIEW_CONCLUSIONS as readonly string[]).includes(value)
  );
}

export interface BookUpdateInput {
  title?: string;
  author?: string | null;
  description?: string | null;
  genre?: string | null;
  tags?: string[];
  coverImageUrl?: string;
  ogImageUrl?: string | null;
  animatedCoverUrl?: string | null;
  publishedYear?: number | null;
  pageCount?: number | null;
  ageRating?: string | null;
  slug?: string;
  contextChain?: ContextChainItemInput[] | null;
  /** Заключение итогового ревью рубрики (этап 3); null снимает отметку */
  contextReviewConclusion?: ContextReviewConclusion | null;
  /** AI-паспорт «Гид по чтению» (структура см. readingGuide.schema) */
  readingGuide?: ReadingGuide | null;
  /** Смысловые блоки книги (структура см. bookInsights.schema) */
  bookInsights?: BookInsights | null;
  /** Reading DNA — профиль книги для Book Match (структура см. readingProfile.schema) */
  readingProfile?: ReadingProfile | null;
  isTrending?: boolean;
  /** Рейтинг каталога 0–10 (как в коллекциях/знаменитостях) */
  rating?: number | null;
  /** Внешние оценки площадок (спека §3.3): [{ platform, score, scale, votes }] */
  externalRatings?: ExternalRatingSource[] | null;
  /** ID цикла книг (null — отвязать от цикла) */
  seriesId?: number | null;
  /** Номер книги в цикле (допускает дробные, напр. 1.5) */
  seriesOrder?: number | null;
  /** Роль книги в цикле (main/sequel/prequel/spin_off/standalone/side_story) */
  seriesRole?: SeriesRoleValue | null;
}

export interface BookCreateInput {
  title?: string;
  coverImageUrl?: string;
}

export class AdminBookError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message);
    this.name = "AdminBookError";
  }
}

const editorialState = {
  editorialDraft: { select: { version: true } },
  editorialPublications: { select: { version: true }, take: 1 },
} as const;

function requireLegacyBook(book: { editorialDraft: unknown; editorialPublications: unknown[] }) {
  if (book.editorialDraft || book.editorialPublications?.length) {
    throw new AdminBookError('Откройте книгу в редакторе черновиков. Прямое изменение этой карточки запрещено.', 'editorial_conflict');
  }
}

/**
 * Создание новой книги из админки (draft). Минимальные обязательные поля:
 * title и coverImageUrl. Slug генерируется автоматически через createBookWithSlug.
 */
export async function createBookAdmin(data: BookCreateInput, createdById?: number) {
  const customTitle = data.title?.trim();
  const title = customTitle || "Новая книга";
  const coverImageUrl =
    data.coverImageUrl?.trim() || "/images/books/default-cover.jpg";

  const { id } = await createBookWithSlug(
    prisma,
    {
      title,
      coverImageUrl,
      createdById,
      status: "draft",
    },
    customTitle ? undefined : `draft-${Date.now().toString(36)}`,
  );

  return prisma.book.findUniqueOrThrow({ where: { id } });
}

/**
 * Правка полей книги + slug. Смена slug у published-книги пишет старый
 * slug в BookSlugHistory — старый URL отдаёт 301 (Фаза 6), а не 404.
 */
export async function updateBookAdmin(id: number, data: BookUpdateInput) {
  const book = await prisma.book.findUnique({ where: { id }, include: editorialState });
  if (!book) throw new AdminBookError("Книга не найдена", "book_not_found");
  requireLegacyBook(book);

  const updateData: Prisma.BookUpdateInput = {};

  if (data.title !== undefined) updateData.title = data.title.trim();
  if (data.description !== undefined) {
    updateData.description = data.description?.trim() || null;
  }
  if (data.genre !== undefined) updateData.genre = data.genre?.trim() || null;
  if (data.tags !== undefined) {
    // Теги — множество: повторы ломают косинусную меру сходства (§8, №23)
    updateData.tags = [
      ...new Set(data.tags.map((t) => t.trim()).filter(Boolean)),
    ];
  }
  const coverChanged =
    data.coverImageUrl !== undefined &&
    data.coverImageUrl.trim() !== book.coverImageUrl;

  if (data.coverImageUrl !== undefined) {
    // Проверяем только при смене URL — старые книги с мелкой обложкой
    // можно редактировать без замены картинки
    if (coverChanged) {
      const coverError = await validateRemoteImageDimensions(
        data.coverImageUrl,
      );
      if (coverError) throw new ValidationError(coverError);
    }
    updateData.coverImageUrl = data.coverImageUrl.trim();
  }
  if (data.ogImageUrl !== undefined) {
    updateData.ogImageUrl = data.ogImageUrl?.trim() || null;
  } else if (coverChanged) {
    // Обложку сменили по URL без отдельного upload-cover → best-effort
    // генерируем 1200×630 OG (при ошибке старый ogImageUrl сбрасываем в null).
    updateData.ogImageUrl = await generateBookOgFromUrl(
      data.coverImageUrl!.trim(),
    );
  }
  if (data.animatedCoverUrl !== undefined) {
    updateData.animatedCoverUrl = data.animatedCoverUrl?.trim() || null;
  }
  if (data.publishedYear !== undefined)
    updateData.publishedYear = data.publishedYear;
  if (data.pageCount !== undefined) {
    if (
      data.pageCount !== null &&
      (!Number.isSafeInteger(data.pageCount) || data.pageCount <= 0)
    ) {
      throw new ValidationError(
        "Количество страниц должно быть положительным целым числом",
      );
    }
    updateData.pageCount = data.pageCount;
  }
  if (data.ageRating !== undefined) {
    updateData.ageRating = data.ageRating?.trim() || null;
  }
  if (data.rating !== undefined) {
    if (data.rating !== null && (data.rating < 0 || data.rating > 10)) {
      throw new ValidationError("Рейтинг должен быть в диапазоне 0–10");
    }
    updateData.rating = data.rating;
  }

  if (data.externalRatings !== undefined) {
    if (data.externalRatings === null || data.externalRatings.length === 0) {
      // Пустой массив = «внешних оценок нет»: страница книги прячет строку
      updateData.externalRatings = [];
    } else {
      const clean = sanitizeExternalRatingSources(data.externalRatings);
      if (clean.length === 0) {
        throw new ValidationError(
          "Внешние оценки: нужна известная площадка (ЛитРес, LiveLib, MyBook, Читай-город, Goodreads, The StoryGraph), балл в пределах шкалы и число оценок больше нуля",
        );
      }
      // Поле Json?: Prisma ждёт InputJsonValue, а не доменный тип площадки.
      // Приведение, как и у contextChain/readingGuide/bookInsights ниже.
      updateData.externalRatings = clean as unknown as Prisma.InputJsonValue;
    }
  }

  if (data.author !== undefined) {
    if (data.author?.trim()) {
      const author = await authorService.findOrCreate(data.author.trim());
      updateData.authorRel = { connect: { id: author.id } };
      updateData.author = data.author.trim();
    } else {
      updateData.authorRel = { disconnect: true };
      updateData.author = null;
    }
  }
  if (data.seriesId !== undefined) {
    if (data.seriesId === null) {
      updateData.series = { disconnect: true };
    } else {
      if (!Number.isInteger(data.seriesId) || data.seriesId <= 0) {
        throw new ValidationError("Некорректный ID цикла");
      }
      const seriesExists = await prisma.series.findUnique({
        where: { id: data.seriesId },
        select: { id: true },
      });
      if (!seriesExists) {
        throw new ValidationError("Цикл не найден");
      }
      updateData.series = { connect: { id: data.seriesId } };
    }
  }
  if (data.seriesOrder !== undefined) {
    if (
      data.seriesOrder !== null &&
      (!Number.isFinite(data.seriesOrder) ||
        data.seriesOrder < 0 ||
        data.seriesOrder > 1000)
    ) {
      throw new ValidationError("Номер в цикле должен быть от 0 до 1000");
    }
    updateData.seriesOrder = data.seriesOrder;
  }
  if (data.seriesRole !== undefined) {
    if (data.seriesRole === null) {
      updateData.seriesRole = "main";
    } else if (!isSeriesRoleValue(data.seriesRole)) {
      throw new ValidationError("Некорректная роль книги в цикле");
    } else {
      updateData.seriesRole = data.seriesRole;
    }
  }
  if (data.contextChain !== undefined) {
    if (data.contextChain === null) {
      updateData.contextChain = Prisma.JsonNull;
    } else {
      // Стена валидации: лимиты §1.1, источники §2.2 и нормализация текста
      const items = dropEmptyContextItems(
        contextChainSchema.parse(data.contextChain),
      );
      updateData.contextChain =
        items.length > 0
          ? (items as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull;
    }
  }
  if (data.contextReviewConclusion !== undefined) {
    if (data.contextReviewConclusion === null) {
      updateData.contextReviewConclusion = null;
      updateData.contextReviewedAt = null;
    } else {
      if (!isContextReviewConclusion(data.contextReviewConclusion)) {
        throw new ValidationError("Некорректное заключение ревью");
      }
      updateData.contextReviewConclusion = data.contextReviewConclusion;
      updateData.contextReviewedAt = new Date();
    }
  }
  if (data.readingGuide !== undefined) {
    if (data.readingGuide === null) {
      updateData.readingGuide = Prisma.JsonNull;
    } else {
      // Стена валидации: в БД попадает только паспорт, прошедший схему
      const validated = readingGuideSchema.parse(data.readingGuide);
      updateData.readingGuide = validated as unknown as Prisma.InputJsonValue;
    }
  }
  if (data.bookInsights !== undefined) {
    if (data.bookInsights === null) {
      updateData.bookInsights = Prisma.JsonNull;
    } else {
      const validated = bookInsightsSchema.parse(data.bookInsights);
      // Пустой объект/только пустые блоки храним как null, чтобы не плодить {} в БД
      updateData.bookInsights = hasBookInsightsData(validated)
        ? (validated as unknown as Prisma.InputJsonValue)
        : Prisma.JsonNull;
    }
  }
  if (data.readingProfile !== undefined) {
    if (data.readingProfile === null) {
      updateData.readingProfile = Prisma.JsonNull;
    } else {
      const validated = readingProfileSchema.parse(data.readingProfile);
      updateData.readingProfile = validated as unknown as Prisma.InputJsonValue;
    }
  }
  if (data.isTrending !== undefined) updateData.isTrending = data.isTrending;

  // Смена slug: уникальность в Book и BookSlugHistory + история для published
  let shouldDeleteReclaimedHistorySlug: string | null = null;
  let shouldRecordOldSlug: string | null = null;

  if (data.slug !== undefined) {
    const newSlug = data.slug.trim().toLowerCase();
    if (newSlug !== book.slug) {
      if (!/^[a-z0-9-]+$/.test(newSlug)) {
        throw new AdminBookError(
          "Slug может содержать только латиницу, цифры и дефисы",
          "invalid_slug",
        );
      }
      const [existing, historyOccupant] = await Promise.all([
        prisma.book.findUnique({ where: { slug: newSlug } }),
        prisma.bookSlugHistory.findUnique({ where: { oldSlug: newSlug } }),
      ]);
      if (existing && existing.id !== id) {
        throw new AdminBookError(
          "Книга с таким slug уже существует",
          "slug_exists",
        );
      }
      if (historyOccupant) {
        if (historyOccupant.bookId !== id) {
          throw new AdminBookError(
            `Этот slug уже закреплён в истории редиректов за книгой #${historyOccupant.bookId}`,
            "slug_exists",
          );
        }
        // Возврат собственного старого slug (A -> B -> A): убираем oldSlug из истории
        shouldDeleteReclaimedHistorySlug = newSlug;
      }
      if (book.status === "published" && book.slug) {
        shouldRecordOldSlug = book.slug;
      }
      updateData.slug = newSlug;
    }
  }

  const oldCover = book.coverImageUrl;
  const oldOgCover = book.ogImageUrl;
  const oldAnimatedCover = book.animatedCoverUrl;

  const updated = await prisma.$transaction(async (tx) => {
    await lockLegacyBook(tx, id);

    if (shouldDeleteReclaimedHistorySlug) {
      await tx.bookSlugHistory.delete({
        where: { oldSlug: shouldDeleteReclaimedHistorySlug },
      });
    }
    if (shouldRecordOldSlug) {
      await tx.bookSlugHistory.upsert({
        where: { oldSlug: shouldRecordOldSlug },
        create: { oldSlug: shouldRecordOldSlug, bookId: id },
        update: { bookId: id },
      });
    }
    return tx.book.update({ where: { id }, data: updateData });
  });

  // Тренды кэшируются в памяти на 5 минут — сбрасываем при правке
  // признака isTrending, чтобы изменение применилось сразу
  if (data.isTrending !== undefined) invalidateTrendingCache();

  // Старый файл обложки (наш S3/CDN/локальный) осиротел — чистим,
  // если на него никто больше не ссылается
  if (oldCover && oldCover !== updated.coverImageUrl) {
    await deleteIfOrphaned(oldCover);
  }
  if (oldOgCover && oldOgCover !== updated.ogImageUrl) {
    await deleteIfOrphaned(oldOgCover);
  }
  const oldCleanAnimated = oldAnimatedCover?.split('#')[0]?.split('?')[0];
  const newCleanAnimated = updated.animatedCoverUrl?.split('#')[0]?.split('?')[0];

  if (oldCleanAnimated && oldCleanAnimated !== newCleanAnimated) {
    await deleteIfOrphaned(oldAnimatedCover);
  }

  return updated;
}

type MatchCandidate = {
  id: number;
  title: string;
  authorId: number | null;
  source: string | null;
  externalId: string | null;
  publishedYear?: number | null;
  editionMatch?: { source: string; externalId: string } | null;
};

/** Отсутствующий ID не должен становиться мостом между разными изданиями. */
function matchingEditions(canon: MatchCandidate, candidates: MatchCandidate[]) {
  const title = normalizeTitle(canon.title);
  const sameTitle = candidates.filter((b) => normalizeTitle(b.title) === title &&
    (!canon.publishedYear || !b.publishedYear || b.publishedYear === canon.publishedYear))
    .map((b) => b.externalId || !b.editionMatch ? b : { ...b, ...b.editionMatch });
  const identities = new Set(sameTitle.filter((b) => b.externalId).map((b) => `${b.source}:${b.externalId}`));
  return sameTitle.filter((b) => {
    if (!b.externalId) return true;
    if (!b.source || b.source === "local") return false;
    if (!canon.externalId) return identities.size === 1;
    return b.source === canon.source && b.externalId === canon.externalId;
  });
}

/**
 * Draft-дубли канона, которые надо поглотить при публикации (единый каталог, 19.08):
 * 1) (source, externalId) — любой draft, включая каталоговый (userId IS NULL):
 *    иначе шаг «userId = null» падает на books_catalog_ext_key (P2002), потому что
 *    каталоговый черновик с тем же внешним ID не виден ни этому поиску, ни
 *    findCatalogPublished (тот смотрит только published);
 * 2) (нормализованные title + authorId) — только чужие личные draft (userId не NULL):
 *    каталоговые черновики по названию не склеиваем, это делает collectDuplicateGroups.
 * Только draft, не сам канон.
 */
async function findDraftDuplicates(
  db: PrismaClient | Prisma.TransactionClient,
  canon: MatchCandidate,
): Promise<Array<{ id: number; title: string; authorId: number | null }>> {
  const found = new Map<
    number,
    { id: number; title: string; authorId: number | null }
  >();
  const add = (
    rows: Array<{ id: number; title: string; authorId: number | null }>,
  ) => {
    for (const r of rows) found.set(r.id, r);
  };

  if (canon.source && canon.externalId) {
    const byExternal = await db.book.findMany({
      where: {
        source: canon.source as never,
        externalId: canon.externalId,
        status: "draft",
        mergedIntoId: null,
        id: { not: canon.id },
      },
      select: { id: true, title: true, authorId: true },
    });
    add(byExternal);
  }

  if (canon.authorId != null) {
    const byTitle = await db.book.findMany({
      where: {
        authorId: canon.authorId,
        status: "draft",
        mergedIntoId: null,
        userId: { not: null },
        id: { not: canon.id },
      },
      select: { id: true, title: true, authorId: true, source: true, externalId: true, publishedYear: true, editionMatch: true },
    });
    add(matchingEditions(canon, byTitle));
  }

  return Array.from(found.values());
}

/** Published-книга каталога (userId null), дублирующая публикуемую: по
 *  (source, externalId) или по (authorId, нормализованное название). Нужно,
 *  чтобы публикация не создавала второй published-дубликат и не падала на
 *  partial unique books_catalog_ext_key (P2002) после уже выполненного merge. */
async function findCatalogPublished(
  db: PrismaClient | Prisma.TransactionClient,
  canon: MatchCandidate,
): Promise<{ id: number; title: string } | null> {
  if (canon.source && canon.externalId) {
    const byExternal = await db.book.findFirst({
      where: {
        source: canon.source as never,
        externalId: canon.externalId,
        status: "published",
        mergedIntoId: null,
        userId: null,
        id: { not: canon.id },
      },
      select: { id: true, title: true },
    });
    if (byExternal) return byExternal;
  }

  if (canon.authorId != null) {
    const byTitle = await db.book.findMany({
      where: {
        authorId: canon.authorId,
        status: "published",
        mergedIntoId: null,
        userId: null,
        id: { not: canon.id },
      },
      select: { id: true, title: true, authorId: true, source: true, externalId: true, publishedYear: true, editionMatch: true },
      orderBy: { id: "asc" },
    });
    return matchingEditions(canon, byTitle)[0] ?? null;
  }

  return null;
}

export interface PublishResult {
  book: Awaited<ReturnType<typeof prisma.book.findUniqueOrThrow>>;
  affectedTierListIds: string[];
}

/** Совместимость до переключения старой формы. При совпадении не записываем ничего. */
export async function publishBookById(id: number): Promise<PublishResult> {
  const allAffectedTierListIds: string[] = [];

  const book = await prisma.book.findUnique({
    where: { id },
    select: {
      ...editorialState,
      id: true,
      title: true,
      author: true,
      authorId: true,
      genre: true,
      tags: true,
      description: true,
      coverImageUrl: true,
      ogImageUrl: true,
      animatedCoverUrl: true,
      publishedYear: true,
      source: true,
      externalId: true,
      userId: true,
      mergedIntoId: true,
      slug: true,
      status: true,
    },
  });
  if (!book) throw new AdminBookError("Книга не найдена", "book_not_found");
  if (book.mergedIntoId != null) {
    throw new AdminBookError("Нельзя опубликовать поглощённую книгу", "already_merged");
  }

  requireLegacyBook(book);
  // 0. Инвариант полноты полей — сухой прогон ДО мутаций. Провал не трогает
  //    ни дубли, ни владельца: книга остаётся у пользователя.
  const missing = PUBLISH_REQUIRED_FIELDS.filter((field) => {
    const value = book[field];
    if (Array.isArray(value)) return value.length === 0;
    return !value;
  });
  if (missing.length > 0) {
    throw new IncompleteBookError(missing as PublishRequiredField[]);
  }

  const match = await findCatalogPublished(prisma, book) ?? (await findDraftDuplicates(prisma, book))[0];
  if (match) throw new AdminBookError(`Возможный дубль №${match.id}. Сравните книги в редакторе перед публикацией.`, 'editorial_conflict');

  // 3. Книга становится общей (каталоговой) + best-effort OG при отсутствии
  const generatedOg =
    !book.ogImageUrl && book.coverImageUrl
      ? await generateBookOgFromUrl(book.coverImageUrl)
      : null;
  // Условный UPDATE блокирует строку до публикации и отсеивает книги,
  // архивированные во время сопоставления или генерации OG.
  const publishedBook = await prisma.$transaction(async (tx) => {
    await lockLegacyBook(tx, id);
    const updated = await tx.book.updateMany({
      where: { id, mergedIntoId: null },
      data: {
        userId: null,
        ...(generatedOg ? { ogImageUrl: generatedOg } : {}),
      },
    });
    if (!updated.count) {
      throw new AdminBookError("Нельзя опубликовать поглощённую книгу", "already_merged");
    }
    return publishBookTx(tx, id);
  });
  return { book: publishedBook, affectedTierListIds: allAffectedTierListIds };
}

export async function unpublishBookById(id: number, editorialEnabled: boolean) {
  return unpublishBook(id, editorialEnabled);
}

/**
 * Обогащение из Google Books: поиск по title+author, заполнение полей.
 * status не трогаем — публикация отдельно, через publishBook().
 */
export async function enrichBookFromGoogle(
  id: number,
): Promise<{ updated: string[] }> {
  const book = await prisma.book.findUnique({ where: { id }, include: editorialState });
  if (!book) throw new AdminBookError("Книга не найдена", "book_not_found");
  requireLegacyBook(book);

  const query = [book.title, book.author].filter(Boolean).join(" ");
  const results = await searchBooks(query, 0);
  const best = results.find((r) => r.coverUrl || r.coverUrlLarge);
  if (!best) {
    throw new AdminBookError(
      "Ничего не найдено в Google Books",
      "google_empty",
    );
  }

  const updateData: Prisma.BookUpdateInput = {};
  const updated: string[] = [];

  if (best.title && best.title !== book.title) {
    updateData.title = best.title;
    updated.push("title");
  }
  if (best.author && best.author !== book.author) {
    const author = await authorService.findOrCreate(best.author);
    updateData.authorRel = { connect: { id: author.id } };
    updateData.author = best.author;
    updated.push("author");
  }
  const cover = best.coverUrlLarge || best.coverUrl;
  if (cover && cover !== book.coverImageUrl) {
    updateData.coverImageUrl = cover;
    updateData.ogImageUrl = await generateBookOgFromUrl(cover);
    updated.push("coverImageUrl");
  }
  if (best.publishYear && best.publishYear !== book.publishedYear) {
    updateData.publishedYear = best.publishYear;
    updated.push("publishedYear");
  }
  if (best.subjects?.length && !book.genre) {
    updateData.genre = best.subjects[0];
    updated.push("genre");
  }

  // description не перезаписываем — редакторский текст может быть лучше.
  if (Object.keys(updateData).length === 0) {
    return { updated: [] };
  }
  await prisma.$transaction(async tx => {
    await lockLegacyBook(tx, id);
    await tx.book.update({ where: { id }, data: updateData });
  });

  // Обложка заменилась на внешнюю (Google Books) — старые файлы чистим
  if (updateData.coverImageUrl !== undefined) {
    await deleteIfOrphaned(book.coverImageUrl);
    if (book.ogImageUrl && book.ogImageUrl !== updateData.ogImageUrl) {
      await deleteIfOrphaned(book.ogImageUrl);
    }
  }
  return { updated };
}

/**
 * Ручной merge дубля в канон: перенос связей (placements/ratings/statuses/
 * collectionBooks/celebrityBooks) и архивирование дубля.
 * Переиспользует mergeGroup из авто-дедупа (bookDedupe.service).
 */
export async function mergeBooksByIds(dupId: number, canonId: number) {
  if (dupId === canonId) {
    throw new AdminBookError(
      "Нельзя склеить книгу с самой собой",
      "invalid_merge",
    );
  }
  const [dup, canon] = await Promise.all([
    prisma.book.findUnique({ where: { id: dupId }, include: editorialState }),
    prisma.book.findUnique({ where: { id: canonId }, include: editorialState }),
  ]);
  if (!dup || !canon) {
    throw new AdminBookError("Книга не найдена", "book_not_found");
  }
  requireLegacyBook(dup);
  requireLegacyBook(canon);
  if (dup.mergedIntoId != null || canon.mergedIntoId != null) {
    throw new AdminBookError(
      "Книга уже поглощена другим каноном",
      "already_merged",
    );
  }

  // Защита от потери published-страницы: черновик не может поглотить
  // опубликованную книгу (иначе её URL умирает, как в баге со склейкой «Ртути»).
  if (dup.status === "published" && canon.status !== "published") {
    throw new AdminBookError(
      "Нельзя поглотить опубликованную книгу черновиком: сначала опубликуйте книгу-канон",
      "cannot_merge_published_into_draft",
    );
  }

  const [dupBook, canonBook] = await Promise.all([
    fetchDedupeBook(dup),
    fetchDedupeBook(canon),
  ]);

  // Переносим гид по чтению, если у канона своего нет.
  const dupReadingGuide =
    dup.readingGuide !== undefined
      ? (dup.readingGuide as Prisma.InputJsonValue)
      : undefined;

  await transferCharactersIfCanonEmpty(dupId, canonId);

  // Выбор канона из админки имеет приоритет: mergeGroup не перевыбирает
  // его через pickCanon (баг: склейка «Ртути» поглотила published-книгу
  // черновиком, потому что score черновика оказался выше).
  await mergeGroup(
    {
      key: `manual:${dupId}->${canonId}`,
      books: [canonBook, dupBook],
    },
    { forceCanonId: canonId, allowDifferentEditions: true },
  );

  const canonPatch: Prisma.BookUpdateInput = {};
  if (dupReadingGuide && !canon.readingGuide) {
    canonPatch.readingGuide = dupReadingGuide;
  }
  if (dup.seriesId && !canon.seriesId) {
    canonPatch.series = { connect: { id: dup.seriesId } };
    if (canon.seriesOrder == null && dup.seriesOrder != null) {
      canonPatch.seriesOrder = dup.seriesOrder;
    }
    if (canon.seriesRole === "main" && dup.seriesRole !== "main") {
      canonPatch.seriesRole = dup.seriesRole;
    }
  }
  if (Object.keys(canonPatch).length > 0) {
    await prisma.book.update({
      where: { id: canonId },
      data: canonPatch,
    });
  }

  return prisma.book.findUnique({ where: { id: canonId } });
}

/** Топ книг по просмотрам (AnalyticsEvent page_view с url /books/:slug). */
export async function topBooksByViews(limit = 10) {
  const groups = await prisma.analyticsEvent.groupBy({
    by: ["url"],
    where: {
      event: "page_view",
      // url может быть как полным href (https://bookstrata.ru/books/x),
      // так и путём (/books/x) — ищем вхождение
      url: { contains: "/books/" },
      // Просмотры исключённых пользователей (владелец и т.п.) не считаем
      ...excludedUserFilter,
    },
    _count: { url: true },
    orderBy: { _count: { url: "desc" } },
    // Берём с запасом: разные форматы url одной книги сливаются ниже
    take: 200,
  });

  const viewsBySlug = collectViewsBySlug(groups);

  const topSlugs = [...viewsBySlug.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, Math.min(limit, 50))
    .map(([slug]) => slug);

  if (topSlugs.length === 0) return [];

  const books = await prisma.book.findMany({
    where: { slug: { in: topSlugs }, mergedIntoId: null },
    select: BOOK_LIST_SELECT,
  });

  return topSlugs
    .map((slug) => {
      const book = books.find((b) => b.slug === slug);
      return book ? { book, views: viewsBySlug.get(slug) ?? 0 } : null;
    })
    .filter(
      (x): x is { book: (typeof books)[number]; views: number } => x !== null,
    );
}

// ——— Модерация комментариев ———

export async function listBookComments(params: {
  bookId?: number;
  q?: string;
  offset?: number;
  limit?: number;
}) {
  const where: Prisma.BookCommentWhereInput = {};
  if (params.bookId) where.bookId = params.bookId;
  if (params.q) where.content = { contains: params.q, mode: "insensitive" };

  const [items, total] = await Promise.all([
    prisma.bookComment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: params.offset ?? 0,
      take: Math.min(params.limit ?? 50, 200),
      select: {
        id: true,
        content: true,
        likesCount: true,
        editedAt: true,
        createdAt: true,
        parentId: true,
        book: { select: { id: true, title: true, slug: true } },
        user: { select: { id: true, username: true, avatarUrl: true } },
      },
    }),
    prisma.bookComment.count({ where }),
  ]);

  return { items, total };
}

export async function updateCommentAdmin(commentId: number, content: string) {
  const trimmed = content.trim();
  if (!trimmed || trimmed.length > MAX_COMMENT_LENGTH) {
    throw new AdminBookError(
      "Комментарий пуст или длиннее 2000 символов",
      "invalid_comment_content",
    );
  }
  return prisma.bookComment.update({
    where: { id: commentId },
    data: { content: trimmed, editedAt: new Date() },
  });
}

export async function deleteCommentAdmin(commentId: number) {
  return prisma.bookComment.delete({ where: { id: commentId } });
}

// backend/src/modules/books/bookPage.service.ts
import { prisma } from "../../lib/prisma.js";
import { GENRE_CATEGORIES, parseBookGenre } from "./genreTaxonomy.js";
import { normTitleForSql } from "../tier-lists/tierList.books.service.js";
import type { ReadingGuide } from "./readingGuide.schema.js";
import type { BookInsights } from "./bookInsights.schema.js";
import type { ReadingProfile } from "./readingProfile.schema.js";
import {
  getReadingStatusCounts,
  syncBookReadingVotes,
  type ReadingStatusCounts,
} from "./bookReadingVotes.service.js";
import { getUserDnaMood, type UserMood } from "./readingMatch.service.js";
import {
  getOtherBooksByAuthor,
  type AuthorBookCard,
} from "./authorBooks.service.js";
import {
  getSimilarBooks,
  type SimilarBookCard,
} from "./similarBooks.service.js";
import { formatBookComment, type FormattedBookComment } from "./bookComment.service.js";
import {
  getBookCharactersView,
  type BookCharacterView,
} from "../characters/characters.service.js";
import {
  summarizeExternalRatings,
  type ExternalRatingSummary,
} from "./externalRating.js";

export type BookPageComment = FormattedBookComment;

/** Публичный тир-лист с этой книгой — карточка раздела §9. */
export interface BookPageTierListCard {
  id: string;
  slug: string | null;
  title: string;
  isPublic: boolean;
  authorUsername: string;
  coverImageUrl: string | null;
  likesCount: number;
  booksCount: number;
  publishedAt: string | null;
  /** Ряд, в который поставлена именно эта книга; null — «Без ряда» */
  bookTier: { title: string; color: string } | null;
}

/** Место книги в своём тир-листе пользователя (меню «В тир-лист» на странице книги). */
export interface BookPageTierListMembership {
  tierListId: string;
  title: string;
  slug: string | null;
  isPublic: boolean;
  /** Лежит ли книга в этом списке (false — список есть, книги в нём нет) */
  isInList: boolean;
  /** Ряд, в который поставлена книга; null — «Без ряда» */
  tierId: number | null;
  tierTitle: string | null;
  tierColor: string | null;
}

export interface BookPageData {
  book: {
    id: number;
    slug: string | null;
    title: string;
    author: string | null;
    coverImageUrl: string;
    animatedCoverUrl?: string | null;
    ogImageUrl: string | null;
    description: string | null;
    genre: string | null;
    tags: string[];
    status: string;
    rating: number | null;
    likesCount: number;
    publishedYear: number | null;
    pageCount: number | null;
    ageRating: string | null;
    editorialInfo: unknown;
    authorLinks: { position: number; slug: string | null }[];
    isbn: string | null;
    seriesOrder: number | null;
    seriesRole: string;
    contextChain: unknown;
    readingGuide: ReadingGuide | null;
    bookInsights: BookInsights | null;
    readingProfile: ReadingProfile | null;
    readingStatusCounts: ReadingStatusCounts;
    /** Внешний средневзвешенный рейтинг (§3.3); null — данных нет, строка скрыта */
    externalRating: ExternalRatingSummary | null;
  };
  author: { id: number; name: string; slug: string | null } | null;
  series: { id: number; name: string; slug: string } | null;
  tierLists: BookPageTierListCard[];
  collections: {
    id: number; slug: string; title: string; type: string;
    coverImageUrl: string; booksCount: number;
  }[];
  celebrities: {
    id: number; slug: string; name: string; photoUrl: string; category: string;
    focalX: number; focalY: number;
  }[];
  /** До 12 похожих книг в порядке §8 — расширение 4→8→12 делает клиент */
  similarBooks: SimilarBookCard[];
  /** До четырёх других книг автора в порядке §7 (продолжение цикла, полка, ДНК) */
  otherBooksByAuthor: AuthorBookCard[];
  /** Всего других книг автора — для ссылки «Все книги автора →» */
  otherBooksByAuthorTotal: number;
  /** Свои тир-листы пользователя и место этой книги в них (для меню «В тир-лист») */
  myTierListMemberships: BookPageTierListMembership[];
  comments: { items: BookPageComment[]; total: number };
  characters: BookCharacterView[];
  userLike: boolean;
}

/**
 * Публичные данные страницы книги (GET /api/books/:slug).
 * Возвращает null, если книга не найдена или не опубликована → 404.
 * Возвращает { redirectTo }, если slug устарел (slugHistory) или книга
 * поглощена каноном (mergedIntoId) → роутер отдаёт 301 на актуальный URL.
 * Все связанные выборки — параллельно (Promise.all), без N+1.
 */
export async function getBookPageData(
  slug: string,
  userId?: number,
): Promise<BookPageData | { redirectTo: string } | null> {
  const book = await prisma.book.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      title: true,
      author: true,
      authorId: true,
      coverImageUrl: true,
      animatedCoverUrl: true,
      ogImageUrl: true,
      description: true,
      genre: true,
      tags: true,
      status: true,
      rating: true,
      externalRatings: true,
      likesCount: true,
      publishedYear: true,
      pageCount: true,
      ageRating: true,
      editorialInfo: true,
      authors: { orderBy: { position: 'asc' }, select: { position: true, author: { select: { slug: true } } } },
      isbn: true,
      contextChain: true,
      readingGuide: true,
      bookInsights: true,
      seriesId: true,
      seriesOrder: true,
      seriesRole: true,
      readingProfile: true,
      mergedIntoId: true,
      authorRel: { select: { id: true, name: true, slug: true } },
      series: { select: { id: true, name: true, slug: true } },
    },
  });

  // Slug из истории (смена slug у published-книги) → 301 на актуальный URL
  if (!book) {
    const history = await prisma.bookSlugHistory.findUnique({
      where: { oldSlug: slug },
      select: { bookId: true },
    });
    if (history) {
      const canon = await prisma.book.findUnique({
        where: { id: history.bookId },
        select: { slug: true, status: true },
      });
      if (canon?.slug && canon.slug !== slug && canon.status === "published") {
        return { redirectTo: `/books/${canon.slug}` };
      }
    }
    return null;
  }

  // Поглощённая книга (дедуп/склейка) → 301 на канон, если он опубликован
  if (book.mergedIntoId) {
    const canon = await prisma.book.findUnique({
      where: { id: book.mergedIntoId },
      select: { slug: true, status: true },
    });
    if (canon?.slug && canon.status === "published") {
      return { redirectTo: `/books/${canon.slug}` };
    }
    return null;
  }

  if (book.status !== "published") {
    return null;
  }

  const { id, authorId, genre, tags } = book;

  // Накопительные голоса: синхронизируем полку/тир-листы и читаем счётчики.
  // Запускаем сразу, чтобы перекрыть по времени с остальными запросами.
  const readingVotesPromise = (async () => {
    await syncBookReadingVotes(id, { title: book.title, author: book.author });
    return getReadingStatusCounts(id);
  })();

  const dnaMoodPromise: Promise<UserMood | null> = userId
    ? getUserDnaMood(userId)
    : Promise.resolve(null);

  const [
    rawTierLists,
    rawCollections,
    celebrities,
    comments,
    commentsTotal,
    characters,
    userLike,
    readingStatusCounts,
    dnaMood,
    myTierLists,
  ] = await Promise.all([
    // Тир-листы матчатся по НОРМАЛИЗОВАННЫМ (title, author), а не по bookId
    // (решение 17.08): в тир-листах книги пользовательские (draft-копии),
    // каталог с ними не склеивается — страница книги находит тир-листы,
    // где такая книга есть, по названию и автору.
    prisma.$queryRaw<
      Array<{
        id: string;
        slug: string | null;
        title: string;
        isPublic: boolean;
        likesCount: number;
        coverImageUrl: string | null;
        publishedAt: Date | null;
        authorUsername: string;
        tierTitle: string | null;
        tierColor: string | null;
        booksCount: number;
      }>
    >`
      SELECT matched.id, matched.slug, matched.title, matched."isPublic",
             matched."likesCount", matched."coverImageUrl", matched."publishedAt",
             matched."authorUsername", matched."tierTitle", matched."tierColor",
             matched."booksCount"
      FROM (
        SELECT DISTINCT ON (tl.id)
               tl.id, tl.slug, tl.title, tl.is_public AS "isPublic",
               tl.likes_count AS "likesCount",
               tl.cover_image_url AS "coverImageUrl",
               tl.published_at AS "publishedAt",
               tl.created_at AS "createdAt",
               u.username AS "authorUsername",
               t.title AS "tierTitle", t.color AS "tierColor",
               (SELECT COUNT(*)::int FROM "BookPlacement" bpc
                WHERE bpc."tierListId" = tl.id) AS "booksCount"
        FROM tier_lists tl
        JOIN "BookPlacement" bp ON bp."tierListId" = tl.id
        JOIN "Book" b ON b.id = bp."bookId"
        JOIN "User" u ON u.id = tl."userId"
        LEFT JOIN "Tier" t ON t.id = bp."tierId"
        WHERE tl.is_public = true
          AND lower(trim(regexp_replace(translate(b.title, 'Ёё', 'Ее'), '\s+', ' ', 'g'))) = ${normTitleForSql(book.title)}
          AND (${book.author ? normTitleForSql(book.author) : null}::text IS NULL
               OR (b.author IS NOT NULL AND lower(trim(regexp_replace(translate(b.author, 'Ёё', 'Ее'), '\s+', ' ', 'g'))) = ${book.author ? normTitleForSql(book.author) : null}))
        ORDER BY tl.id, (t.id IS NULL), bp.rank ASC
      ) matched
      ORDER BY COALESCE(matched."publishedAt", matched."createdAt") DESC, matched.id DESC
    `,
    prisma.collection.findMany({
      where: { catalogBooks: { some: { bookId: id } }, isPublished: true },
      select: {
        id: true, slug: true, title: true, type: true, coverImageUrl: true,
        categoryId: true, tags: true, createdAt: true,
        _count: { select: { catalogBooks: true } },
      },
    }),
    prisma.celebrity.findMany({
      where: { catalogBooks: { some: { bookId: id } }, isPublished: true },
      select: {
        id: true, slug: true, name: true, photoUrl: true, category: true,
        focalX: true, focalY: true,
      },
      orderBy: { order: "asc" },
    }),
    prisma.bookComment.findMany({
      where: { bookId: id },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        content: true,
        likesCount: true,
        editedAt: true,
        createdAt: true,
        parentId: true,
        deletedAt: true,
        user: { select: { id: true, username: true, avatarUrl: true } },
      },
    }),
    prisma.bookComment.count({ where: { bookId: id, deletedAt: null } }),
    getBookCharactersView(id),
    userId
      ? prisma.bookLike.findUnique({
          where: { bookId_userId: { bookId: id, userId } },
        })
      : Promise.resolve(null),
    readingVotesPromise,
    dnaMoodPromise,
    // Свои тир-листы пользователя и место этой книги в каждом из них.
    // Нужны для меню «В тир-лист» / «В тир-листах: N» (§2 спецификации):
    // названия списков, отметки добавлений и ряд либо «Без ряда».
    //
    // Матчим по нормализованным title+author, как и публичный запрос выше:
    // в тир-листах лежат пользовательские копии книги (draft), а не карточка
    // каталога, поэтому bp."bookId" никогда не равен id страницы.
    userId
      ? prisma.$queryRaw<
          Array<{
            tierListId: string;
            title: string;
            slug: string | null;
            isPublic: boolean;
            isInList: boolean;
            tierId: number | null;
            tierTitle: string | null;
            tierColor: string | null;
          }>
        >`
          SELECT tl.id AS "tierListId", tl.title, tl.slug, tl.is_public AS "isPublic",
                 (bp."tierListId" IS NOT NULL) AS "isInList",
                 t.id AS "tierId", t.title AS "tierTitle", t.color AS "tierColor"
          FROM tier_lists tl
          LEFT JOIN "BookPlacement" bp ON bp."tierListId" = tl.id
            AND bp."bookId" IN (
              SELECT b.id FROM "Book" b
              WHERE lower(trim(regexp_replace(translate(b.title, 'Ёё', 'Ее'), '\s+', ' ', 'g'))) = ${normTitleForSql(book.title)}
                AND (${book.author ? normTitleForSql(book.author) : null}::text IS NULL
                     OR (b.author IS NOT NULL AND lower(trim(regexp_replace(translate(b.author, 'Ёё', 'Ее'), '\s+', ' ', 'g'))) = ${book.author ? normTitleForSql(book.author) : null}))
            )
          LEFT JOIN "Tier" t ON t.id = bp."tierId"
          WHERE tl."userId" = ${userId}
          ORDER BY tl.updated_at DESC NULLS LAST, bp.rank ASC NULLS LAST
        `
      : Promise.resolve([]),
  ]);

  // Категория и одноимённый тег дают одно совпадение.
  const normalizeTopic = (value: string) => value.trim().toLowerCase().replace(/ё/g, "е");
  const genres = parseBookGenre(book.genre);
  const topics = new Set([
    ...book.tags,
    ...(book.genre?.split(",") ?? []),
    ...GENRE_CATEGORIES.filter((c) => genres.includes(c.id)).map((c) => c.label),
  ].map(normalizeTopic).filter(Boolean));
  const collections = rawCollections.map(({ tags, categoryId, createdAt, _count, ...card }) => {
    const category = GENRE_CATEGORIES.find((c) => c.id === categoryId)?.label;
    const matches = new Set([...tags, category ?? ""].map(normalizeTopic).filter((tag) => topics.has(tag)));
    return {
      card: { ...card, booksCount: _count.catalogBooks },
      score: matches.size,
      createdAt,
    };
  }).sort((a, b) => b.score - a.score || b.createdAt.getTime() - a.createdAt.getTime() || b.card.id - a.card.id)
    .map(({ card }) => card);

  const tierLists: BookPageTierListCard[] = rawTierLists.map((tl) => ({
    id: tl.id,
    slug: tl.slug,
    title: tl.title,
    isPublic: tl.isPublic,
    authorUsername: tl.authorUsername,
    coverImageUrl: tl.coverImageUrl,
    likesCount: tl.likesCount,
    booksCount: tl.booksCount,
    publishedAt: tl.publishedAt ? tl.publishedAt.toISOString() : null,
    bookTier:
      tl.tierTitle !== null
        ? { title: tl.tierTitle, color: tl.tierColor ?? "#808080" }
        : null,
  }));

  // Другие книги автора (§7): порядок считается модулем authorBooks.service —
  // продолжение цикла, приоритет полки, совместимость, равенства по рейтингу.
  const { cards: otherBooksByAuthor, total: otherBooksByAuthorTotal } =
    await getOtherBooksByAuthor({
      bookId: id,
      authorId,
      author: book.author,
      genre,
      tags,
      seriesId: book.seriesId ?? null,
      seriesOrder: book.seriesOrder ?? null,
      userId,
      dnaMood,
    });

  // Похожие книги (§8): порядок считается модулем similarBooks.service —
  // критерии с весами, приоритет непрочитанным, общие теги в карточках.
  const similarBooks = await getSimilarBooks({
    bookId: id,
    authorId,
    author: book.author,
    genre,
    tags,
    seriesId: book.seriesId ?? null,
    userId,
    dnaMood,
  });

  // Один и тот же список может вернуться несколько раз, если в нём лежит
  // несколько копий книги: оставляем строку с рядом, иначе — первую.
  const membershipByList = new Map<string, BookPageTierListMembership>();
  for (const row of myTierLists) {
    const existing = membershipByList.get(row.tierListId);
    if (existing && (existing.tierId != null || row.tierId == null)) continue;
    membershipByList.set(row.tierListId, {
      tierListId: row.tierListId,
      title: row.title,
      slug: row.slug,
      isPublic: row.isPublic,
      isInList: Boolean(row.isInList),
      tierId: row.tierId ?? null,
      tierTitle: row.tierTitle ?? null,
      tierColor: row.tierColor ?? null,
    });
  }
  const myTierListMemberships = Array.from(membershipByList.values());
  const profile = book.readingProfile;
  const analysisPublic = profile && typeof profile === 'object' && 'analysisPublic' in profile && profile.analysisPublic === true;

  return {
    book: {
      id: book.id,
      slug: book.slug,
      title: book.title,
      author: book.author,
      coverImageUrl: book.coverImageUrl,
      animatedCoverUrl: book.animatedCoverUrl,
      ogImageUrl: book.ogImageUrl,
      description: book.description,
      genre: book.genre,
      tags: book.tags,
      status: book.status,
      rating: book.rating,
      externalRating: summarizeExternalRatings(book.externalRatings),
      likesCount: book.likesCount,
      publishedYear: book.publishedYear,
      pageCount: book.pageCount,
      ageRating: book.ageRating,
      editorialInfo: book.editorialInfo ?? null,
      authorLinks: (book.authors ?? []).map(link => ({ position: link.position, slug: link.author.slug })),
      isbn: book.isbn,
      seriesOrder: book.seriesOrder,
      seriesRole: book.seriesRole,
      contextChain: book.contextChain,
      readingGuide: book.readingGuide as ReadingGuide | null,
      bookInsights: book.bookInsights as BookInsights | null,
      readingProfile: profile && typeof profile === 'object'
        ? Object.fromEntries(Object.entries(profile).filter(([key, value]) =>
          (key === 'analysis' && analysisPublic && typeof value === 'string') ||
          ['storyFocus', 'emotionalWeight', 'pace', 'darkness', 'scope', 'complexity', 'confidence', 'genreConfidence', 'source'].includes(key))) as ReadingProfile
        : null,
      readingStatusCounts,
    },
    author: book.authorRel,
    series: book.series,
    tierLists,
    collections,
    celebrities,
    similarBooks: similarBooks.cards,
    otherBooksByAuthor,
    otherBooksByAuthorTotal,
    myTierListMemberships,
    comments: { items: comments.map(formatBookComment), total: commentsTotal },
    characters,
    userLike: Boolean(userLike),
  };
}

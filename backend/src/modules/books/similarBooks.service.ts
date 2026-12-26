// backend/src/modules/books/similarBooks.service.ts
// §8 «Похожие книги»: подбор и порядок карточек на странице книги.
//
// Правила из спеки (docs/superpowers/specs/book-page-redesign.md, §8):
//   • исключаются текущая книга, книги того же автора и того же цикла;
//   • приоритет непрочитанным, дальше — сходство;
//   • критерии: теги и тематика, жанры, совместимость BookMatch;
//     с ДНК — 40/20/40, без ДНК — 2/3 и 1/3 без BookMatch;
//   • недоступный критерий перераспределяет вес пропорционально;
//   • кандидат без тегов и без жанров не участвует, книга без них скрывает раздел;
//   • равенство сходства: рейтинг сообщества → число оценок → название;
//   • под карточкой — до трёх общих тегов.
import { prisma } from "../../lib/prisma.js";
import { validateReadingProfile } from "./readingProfile.schema.js";
import { matchScore, type UserMood } from "./readingMatch.service.js";
import { scanCandidates } from "./candidateScan.js";

/** Сколько похожих книг показывает страница (§8: 4 → 8 → 12) */
export const SIMILAR_BOOKS_MAX = 12;
/**
 * Резерв под альтернативы BookMatch: клиент исключает показанные там книги,
 * поэтому сервер отдаёт 12 + 3, иначе сетка «Похожие книги» просядет (№20).
 * Число совпадает с лимитом альтернатив BookMatch (useMatchedBooks, limit 3).
 */
export const SIMILAR_BOOKS_RESERVE = 3;

export interface SimilarBookCard {
  id: number;
  slug: string | null;
  title: string;
  author: string | null;
  coverImageUrl: string | null;
  genre: string | null;
  tags: string[];
  rating: number | null;
  publishedYear: number | null;
  /** Настоящий процент BookMatch; null — ДНК нет или профиль книги пуст */
  matchScore: number | null;
  /** До трёх общих с текущей книгой тегов — объяснение подборки */
  commonTags: string[];
  /** Читатель уже отметил книгу прочитанной или брошенной */
  isRead: boolean;
}

interface CandidateRow {
  id: number;
  slug: string | null;
  title: string;
  author: string | null;
  coverImageUrl: string | null;
  genre: string | null;
  tags: string[];
  rating: number | null;
  publishedYear: number | null;
  seriesId: number | null;
  readingProfile: unknown;
}

/**
 * Косинусная мера для множеств: |A∩B| / √(|A|·|B|), от 0 до 1.
 * Обе стороны приводятся к уникальным значениям: повтор тега не должен
 * раздувать меру выше единицы (ревью 25.12, замечание №23).
 */
export function setCosine(a: string[], b: string[]): number | null {
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size === 0 || setB.size === 0) return null;
  let common = 0;
  for (const value of setA) {
    if (setB.has(value)) common += 1;
  }
  if (common === 0) return 0;
  return common / Math.sqrt(setA.size * setB.size);
}

interface WeightedCriterion {
  value: number | null;
  weight: number;
}

/**
 * Взвешенная сумма с пропорциональным перераспределением веса:
 * недоступный критерий не тянет балл вниз, его вес делят остальные.
 */
export function weightedSimilarity(criteria: WeightedCriterion[]): number | null {
  const available = criteria.filter(
    (criterion): criterion is { value: number; weight: number } =>
      criterion.value !== null && criterion.weight > 0,
  );
  if (available.length === 0) return null;
  const totalWeight = available.reduce((sum, item) => sum + item.weight, 0);
  const sum = available.reduce((acc, item) => acc + item.value * item.weight, 0);
  return sum / totalWeight;
}

/** Непрочитанные идут выше прочитанных и брошенных. */
function unreadPriority(isRead: boolean): number {
  return isRead ? 1 : 0;
}

export interface GetSimilarBooksOptions {
  bookId: number;
  authorId: number | null;
  author: string | null;
  genre: string | null;
  tags: string[];
  seriesId: number | null;
  userId?: number;
  dnaMood: UserMood | null;
  limit?: number;
}

export interface SimilarBooksResult {
  cards: SimilarBookCard[];
  /** У текущей книги нет ни тегов, ни жанров — раздел скрывается целиком */
  hidden: boolean;
}

export async function getSimilarBooks(
  options: GetSimilarBooksOptions,
): Promise<SimilarBooksResult> {
  const {
    bookId,
    authorId,
    author,
    genre,
    tags,
    seriesId,
    userId,
    dnaMood,
    limit = SIMILAR_BOOKS_MAX + SIMILAR_BOOKS_RESERVE,
  } = options;

  // Сравнивать не с чем: у самой книги нет ни тегов, ни жанра.
  if (tags.length === 0 && !genre) return { cards: [], hidden: true };

  // Исключения §8: та же книга, тот же автор, тот же цикл.
  const excluded: Array<Record<string, unknown>> = [
    ...(authorId ? [{ authorId }] : []),
    ...(author ? [{ author: { equals: author, mode: "insensitive" } }] : []),
    ...(seriesId !== null ? [{ seriesId }] : []),
  ];

  const where = {
    status: "published" as const,
    id: { not: bookId },
    ...(excluded.length > 0 ? { NOT: excluded } : {}),
    OR: [
      ...(genre ? [{ genre }] : []),
      ...(tags.length > 0 ? [{ tags: { hasSome: tags } }] : []),
    ],
  };

  // Кандидатов читаем порциями до потолка, а не «первые 60»: иначе порядок
  // записей в базе решает, кого вообще увидит алгоритм (замечание №22).
  const { rows } = await scanCandidates<CandidateRow>((args) =>
    prisma.book.findMany({
      where,
      select: {
        id: true,
        slug: true,
        title: true,
        author: true,
        coverImageUrl: true,
        genre: true,
        tags: true,
        rating: true,
        publishedYear: true,
        seriesId: true,
        readingProfile: true,
      },
      ...args,
    }) as Promise<CandidateRow[]>,
  );

  const candidates = rows.filter((row) => row.tags.length > 0 || Boolean(row.genre));
  if (candidates.length === 0) return { cards: [], hidden: false };

  const ids = candidates.map((row) => row.id);
  const [shelfRows, ratingRows] = (await Promise.all([
    userId
      ? prisma.bookStatus.findMany({
          where: { userId, bookId: { in: ids } },
          select: { bookId: true, status: true },
        })
      : Promise.resolve([]),
    prisma.bookRating.findMany({
      where: { bookId: { in: ids } },
      select: { bookId: true, ratings: true },
    }),
  ])) as [
    Array<{ bookId: number; status: string }>,
    Array<{ bookId: number; ratings: unknown }>,
  ];

  const readBooks = new Set(
    shelfRows
      .filter((row) => row.status === "read" || row.status === "anhol")
      .map((row) => row.bookId),
  );

  const communityByBook = new Map<number, { sum: number; votes: number }>();
  for (const ratingRow of ratingRows) {
    const ratings = ratingRow.ratings as Record<string, unknown> | null;
    const overall =
      ratings && typeof ratings.overall === "number" ? ratings.overall : null;
    if (overall === null) continue;
    const entry = communityByBook.get(ratingRow.bookId) ?? { sum: 0, votes: 0 };
    entry.sum += overall;
    entry.votes += 1;
    communityByBook.set(ratingRow.bookId, entry);
  }

  const scored = candidates.map((row) => {
    const commonTags = [...new Set(tags.filter((tag) => row.tags.includes(tag)))].slice(
      0,
      3,
    );

    let bookMatch: number | null = null;
    if (dnaMood && row.readingProfile != null) {
      try {
        bookMatch = matchScore(dnaMood, validateReadingProfile(row.readingProfile));
      } catch {
        bookMatch = null;
      }
    }

    const similarity = weightedSimilarity([
      { value: setCosine(tags, row.tags), weight: dnaMood ? 0.4 : 2 / 3 },
      {
        value: genre && row.genre ? (genre === row.genre ? 1 : 0) : null,
        weight: dnaMood ? 0.2 : 1 / 3,
      },
      {
        value: bookMatch === null ? null : bookMatch / 100,
        weight: dnaMood ? 0.4 : 0,
      },
    ]);

    const community = communityByBook.get(row.id);
    return {
      row,
      similarity: similarity ?? 0,
      bookMatch,
      commonTags,
      isRead: readBooks.has(row.id),
      communityAverage:
        community && community.votes > 0 ? community.sum / community.votes : 0,
      communityVotes: community?.votes ?? 0,
    };
  });

  const sorted = [...scored].sort((a, b) => {
    const unreadDiff = unreadPriority(a.isRead) - unreadPriority(b.isRead);
    if (unreadDiff !== 0) return unreadDiff;
    if (b.similarity !== a.similarity) return b.similarity - a.similarity;
    if (b.communityAverage !== a.communityAverage) {
      return b.communityAverage - a.communityAverage;
    }
    if (b.communityVotes !== a.communityVotes) {
      return b.communityVotes - a.communityVotes;
    }
    return a.row.title.localeCompare(b.row.title, "ru");
  });

  const cards: SimilarBookCard[] = sorted.slice(0, limit).map((entry) => ({
    id: entry.row.id,
    slug: entry.row.slug,
    title: entry.row.title,
    author: entry.row.author,
    coverImageUrl: entry.row.coverImageUrl,
    genre: entry.row.genre,
    tags: entry.row.tags,
    rating: entry.row.rating,
    publishedYear: entry.row.publishedYear,
    matchScore: entry.bookMatch,
    commonTags: entry.commonTags,
    isRead: entry.isRead,
  }));

  return { cards, hidden: false };
}

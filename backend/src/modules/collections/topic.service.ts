// Агрегаты хаба жанра (/topics/:slug): уникальные книги каталога из всех
// опубликованных подборок жанра + аналитика сообщества (топ по читателям,
// спорная / недооценённая / откладываемая книги, авторы жанра).
// Контракт: reference/bookstrata-topic-hub/docs/api-contract.md.
// Работает для ЛЮБОГО жанра автоматически — только по данным в БД.

import { prisma } from "../../lib/prisma.js";

export interface TopicMoodAxes {
  storyFocus: number;
  emotionalWeight: number;
  pace: number;
  darkness: number;
  scope: number;
  complexity: number;
}

export interface TopicBookStats {
  votes: number;
  overall: number | null;
  stddev: number | null;
  /** ровно 5 корзин: [9–10, 7–8, 5–6, 3–4, 0–2] */
  histogram: number[];
  readers: number;
  shelved: number;
  dropped: number;
}

export interface TopicBook {
  id: number;
  slug: string | null;
  title: string;
  author: string | null;
  authorRef: { name: string; slug: string } | null;
  series: { name: string; slug: string } | null;
  coverImageUrl: string;
  publishedYear: number | null;
  tags: string[];
  editorialRating: number | null;
  collectionsCount: number;
  mood: TopicMoodAxes | null;
  stats: TopicBookStats;
}

export interface TopicAuthor {
  name: string;
  slug: string;
  booksCount: number;
}

export interface TopicInsights {
  topBookIds: number[];
  controversialId: number | null;
  underratedId: number | null;
  mostDroppedId: number | null;
  authors: TopicAuthor[];
  totalVotes: number;
}

export const EMPTY_TOPIC_INSIGHTS: TopicInsights = {
  topBookIds: [],
  controversialId: null,
  underratedId: null,
  mostDroppedId: null,
  authors: [],
  totalVotes: 0,
};

const TOP_SIZE = 10;
const MIN_VOTES_CONTROVERSY = 5;
const MIN_STDDEV_CONTROVERSY = 2.0;
const MIN_VOTES_UNDERRATED = 3;
const UNDERRATED_MIN_SCORE = 8.0;
const MIN_DROPPED = 3;
const BAYES_WEIGHT = 3;
const AUTHORS_LIMIT = 8;

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Общая оценка — та же формула, что на странице книги
 * (backend/src/modules/ratings/ratings.service.ts → getBookRatings):
 * голоса + редакция → (editorial + Σvotes) / (n + 1); только голоса →
 * среднее; только редакция → редакция; ничего → null.
 * Ветку «среднее редакторских категорий» здесь не повторяем — такие книги
 * в топ хаба не попадают (overall = null).
 */
export function computeOverall(votes: number[], editorial: number | null): number | null {
  if (votes.length > 0 && editorial !== null) {
    const sum = votes.reduce((acc, v) => acc + v, 0);
    return round1((editorial + sum) / (votes.length + 1));
  }
  if (votes.length > 0) {
    const sum = votes.reduce((acc, v) => acc + v, 0);
    return round1(sum / votes.length);
  }
  return editorial;
}

/** Стандартное отклонение генеральной совокупности (population), round1 */
export function stddevOf(votes: number[]): number | null {
  if (votes.length < 2) return null;
  const mean = votes.reduce((acc, v) => acc + v, 0) / votes.length;
  const variance =
    votes.reduce((acc, v) => acc + (v - mean) ** 2, 0) / votes.length;
  return round1(Math.sqrt(variance));
}

/** Индекс корзины гистограммы: [9–10, 7–8, 5–6, 3–4, 0–2] */
export function bucketOf(v: number): number {
  if (v >= 9) return 0;
  if (v >= 7) return 1;
  if (v >= 5) return 2;
  if (v >= 3) return 3;
  return 4;
}

export function histogramOf(votes: number[]): number[] {
  const histogram = [0, 0, 0, 0, 0];
  for (const v of votes) {
    const idx = bucketOf(v);
    histogram[idx] = (histogram[idx] ?? 0) + 1;
  }
  return histogram;
}

const MOOD_AXES = [
  "storyFocus", "emotionalWeight", "pace", "darkness", "scope", "complexity",
] as const;

/** Mood из Book.readingProfile (все 6 осей 0–100); неполный/невалидный профиль → null */
export function readMood(profile: unknown): TopicMoodAxes | null {
  if (typeof profile !== "object" || profile === null || Array.isArray(profile)) {
    return null;
  }
  const source = profile as Record<string, unknown>;
  const clamp = (n: number) => Math.min(100, Math.max(0, n));
  const mood = {} as TopicMoodAxes;
  for (const axis of MOOD_AXES) {
    const value = source[axis];
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    mood[axis] = clamp(value);
  }
  return mood;
}

/**
 * Байесовское среднее для сортировки: prior · C + Σvotes / (C + n).
 * Книга без голосов и без оценки редакции — в конец (score = -1).
 */
function bayesScore(votes: number[], editorial: number | null, globalMean: number): number {
  if (votes.length === 0 && editorial === null) return -1;
  const prior = editorial ?? globalMean;
  const sum = votes.reduce((acc, v) => acc + v, 0);
  return (prior * BAYES_WEIGHT + sum) / (BAYES_WEIGHT + votes.length);
}

type ScoredBook = TopicBook & { score: number };

/** Выбор топа/спорной/недооценённой/откладываемой и авторов — чистый, без БД */
export function buildTopicInsights(books: ScoredBook[]): TopicInsights {
  const sorted = [...books].sort(
    (a, b) => b.score - a.score || b.stats.votes - a.stats.votes,
  );

  const topBookIds = sorted
    .filter((b) => b.stats.overall !== null)
    .slice(0, TOP_SIZE)
    .map((b) => b.id);

  let controversialId: number | null = null;
  let maxStddev = -Infinity;
  for (const b of books) {
    if (
      b.stats.votes >= MIN_VOTES_CONTROVERSY &&
      b.stats.stddev !== null &&
      b.stats.stddev >= MIN_STDDEV_CONTROVERSY &&
      b.stats.stddev > maxStddev
    ) {
      maxStddev = b.stats.stddev;
      controversialId = b.id;
    }
  }

  const excluded = new Set([...topBookIds.slice(0, 3), controversialId].filter(
    (x): x is number => x !== null,
  ));
  let underratedId: number | null = null;
  let underratedBest: { shelved: number; overall: number } | null = null;
  for (const b of books) {
    if (excluded.has(b.id)) continue;
    const overall = b.stats.overall;
    if (overall === null) continue;
    if (b.stats.votes < MIN_VOTES_UNDERRATED || overall < UNDERRATED_MIN_SCORE) continue;
    if (
      !underratedBest ||
      b.stats.shelved < underratedBest.shelved ||
      (b.stats.shelved === underratedBest.shelved && overall > underratedBest.overall)
    ) {
      underratedBest = { shelved: b.stats.shelved, overall };
      underratedId = b.id;
    }
  }

  let mostDroppedId: number | null = null;
  let maxDropped = -Infinity;
  for (const b of books) {
    if (b.stats.dropped >= MIN_DROPPED && b.stats.dropped > maxDropped) {
      maxDropped = b.stats.dropped;
      mostDroppedId = b.id;
    }
  }

  const authorMap = new Map<string, TopicAuthor>();
  for (const b of books) {
    if (!b.authorRef) continue;
    const existing = authorMap.get(b.authorRef.slug);
    if (existing) existing.booksCount += 1;
    else authorMap.set(b.authorRef.slug, { ...b.authorRef, booksCount: 1 });
  }
  const authors = [...authorMap.values()]
    .sort(
      (a, b) =>
        b.booksCount - a.booksCount || a.name.localeCompare(b.name, "ru"),
    )
    .slice(0, AUTHORS_LIMIT);

  return {
    topBookIds,
    controversialId,
    underratedId,
    mostDroppedId,
    authors,
    totalVotes: books.reduce((acc, b) => acc + b.stats.votes, 0),
  };
}

interface RawBookRow {
  id: number;
  slug: string | null;
  title: string;
  author: string | null;
  coverImageUrl: string;
  publishedYear: number | null;
  tags: string[];
  rating: number | null;
  readingProfile: unknown;
  authorRel: { name: string; slug: string | null } | null;
  series: { name: string; slug: string | null } | null;
}

export async function getTopicData(
  categoryId: string,
): Promise<{ books: TopicBook[]; insights: TopicInsights }> {
  const collections = await prisma.collection.findMany({
    where: { categoryId, isPublished: true },
    select: { id: true },
  });
  if (collections.length === 0) return { books: [], insights: EMPTY_TOPIC_INSIGHTS };

  const collectionIds = collections.map((c) => c.id);
  const links = await prisma.collectionBook.findMany({
    where: { collectionId: { in: collectionIds } },
    select: { bookId: true },
  });
  const collectionsCountByBook = new Map<number, number>();
  for (const link of links) {
    collectionsCountByBook.set(
      link.bookId,
      (collectionsCountByBook.get(link.bookId) ?? 0) + 1,
    );
  }
  const bookIds = [...collectionsCountByBook.keys()];
  if (bookIds.length === 0) return { books: [], insights: EMPTY_TOPIC_INSIGHTS };

  const [bookRows, ratingRows, statusRows] = await Promise.all([
    prisma.book.findMany({
      where: { id: { in: bookIds }, status: "published" },
      select: {
        id: true,
        slug: true,
        title: true,
        author: true,
        coverImageUrl: true,
        publishedYear: true,
        tags: true,
        rating: true,
        readingProfile: true,
        authorRel: { select: { name: true, slug: true } },
        series: { select: { name: true, slug: true } },
      },
    }) as Promise<RawBookRow[]>,
    prisma.bookRating.findMany({
      where: { bookId: { in: bookIds } },
      select: { bookId: true, ratings: true },
    }),
    prisma.bookStatus.groupBy({
      by: ["bookId", "status"],
      where: { bookId: { in: bookIds } },
      _count: { _all: true },
    }),
  ]);

  // Голоса читателей: только записи с ключом overall, конечные числа 0–10
  const votesByBook = new Map<number, number[]>();
  let votesSum = 0;
  let votesCount = 0;
  for (const row of ratingRows) {
    const ratings = row.ratings;
    if (typeof ratings !== "object" || ratings === null || Array.isArray(ratings)) {
      continue;
    }
    const overall = (ratings as Record<string, unknown>).overall;
    if (typeof overall !== "number" || !Number.isFinite(overall)) continue;
    if (overall < 0 || overall > 10) continue;
    const list = votesByBook.get(row.bookId) ?? [];
    list.push(overall);
    votesByBook.set(row.bookId, list);
    votesSum += overall;
    votesCount += 1;
  }
  const globalMean = votesCount > 0 ? votesSum / votesCount : 7;

  const statusesByBook = new Map<
    number,
    { readers: number; shelved: number; dropped: number }
  >();
  for (const row of statusRows) {
    const entry =
      statusesByBook.get(row.bookId) ?? { readers: 0, shelved: 0, dropped: 0 };
    const count = row._count._all;
    entry.shelved += count;
    if (row.status === "read") entry.readers += count;
    if (row.status === "anhol") entry.dropped += count;
    statusesByBook.set(row.bookId, entry);
  }

  const scored: ScoredBook[] = bookRows.map((row) => {
    const votes = votesByBook.get(row.id) ?? [];
    const editorial = row.rating;
    const statuses =
      statusesByBook.get(row.id) ?? { readers: 0, shelved: 0, dropped: 0 };
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      author: row.author,
      authorRef:
        row.authorRel && row.authorRel.slug
          ? { name: row.authorRel.name, slug: row.authorRel.slug }
          : null,
      series:
        row.series && row.series.slug
          ? { name: row.series.name, slug: row.series.slug }
          : null,
      coverImageUrl: row.coverImageUrl,
      publishedYear: row.publishedYear,
      tags: Array.isArray(row.tags) ? row.tags : [],
      editorialRating: editorial,
      collectionsCount: collectionsCountByBook.get(row.id) ?? 0,
      mood: readMood(row.readingProfile),
      stats: {
        votes: votes.length,
        overall: computeOverall(votes, editorial),
        stddev: stddevOf(votes),
        histogram: histogramOf(votes),
        readers: statuses.readers,
        shelved: statuses.shelved,
        dropped: statuses.dropped,
      },
      score: bayesScore(votes, editorial, globalMean),
    };
  });

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.stats.votes - a.stats.votes ||
      a.title.localeCompare(b.title, "ru"),
  );

  const insights = buildTopicInsights(scored);
  const books: TopicBook[] = scored.map(({ score: _score, ...book }) => book);
  return { books, insights };
}

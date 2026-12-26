// backend/src/modules/books/authorBooks.service.ts
// §7 «Другие книги автора»: порядок карточек на странице книги.
//
// Правила из спеки (docs/superpowers/specs/book-page-redesign.md, §7):
//   1. Текущая книга и дубликаты исключаются.
//   2. Следующая часть цикла — первой, независимо от статуса полки (бейдж
//      «Продолжение»). Процент BookMatch показывается рядом, если он есть.
//   3. Остальные места — по приоритету полки: нет в библиотеке и «Хочу
//      прочитать» → «Читаю» → прочитанные и брошенные.
//   4. Внутри группы: с ДНК — выше большая совместимость; без ДНК — ближе по
//      тегам и жанру. Равенство разрешается рейтингом сообщества, затем числом
//      оценок, затем названием по алфавиту (§8, стабильный порядок).
import { prisma } from "../../lib/prisma.js";
import { validateReadingProfile } from "./readingProfile.schema.js";
import { matchScore, type UserMood } from "./readingMatch.service.js";
import { scanCandidates } from "./candidateScan.js";

/** Статус книги на полке читателя; null — книги нет в библиотеке. */
export type AuthorBookShelfStatus = "want_to_read" | "reading" | "read" | "anhol" | null;

export interface AuthorBookCard {
  id: number;
  slug: string;
  title: string;
  author: string | null;
  coverImageUrl: string | null;
  genre: string | null;
  tags: string[];
  rating: number | null;
  publishedYear: number | null;
  /** Процент BookMatch по Книжному ДНК; null — ДНК нет или профиль книги пуст */
  matchScore: number | null;
  /** Стоит ли книга на полке читателя и с каким статусом */
  shelfStatus: AuthorBookShelfStatus;
  /** Следующая часть цикла после текущей книги */
  isSeriesContinuation: boolean;
}

export interface OtherBooksByAuthor {
  /** До четырёх карточек в порядке §7 */
  cards: AuthorBookCard[];
  /** Сколько всего других книг автора (для «Все книги автора →») */
  total: number;
}

const PRIORITY_NONE_OR_WANTED = 0;
const PRIORITY_READING = 1;
const PRIORITY_READ_OR_ANHOL = 2;

function shelfPriority(status: AuthorBookShelfStatus): number {
  if (status === "reading") return PRIORITY_READING;
  if (status === "read" || status === "anhol") return PRIORITY_READ_OR_ANHOL;
  return PRIORITY_NONE_OR_WANTED;
}

/** Нормализованные ключ «название + автор» для отсева дубликатов. */
function dedupeKey(title: string, author: string | null): string {
  const norm = (value: string) =>
    value
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/\s+/g, " ")
      .trim();
  return `${norm(title)}|${author ? norm(author) : ""}`;
}

/** Сходство без ДНК: жанр (0,5) + косинус тегов (0,5). */
function closenessWithoutDna(
  current: { genre: string | null; tags: string[] },
  candidate: { genre: string | null; tags: string[] },
): number {
  const genrePart =
    current.genre && candidate.genre && current.genre === candidate.genre ? 0.5 : 0;
  let tagsPart = 0;
  if (current.tags.length > 0 && candidate.tags.length > 0) {
    const currentTags = new Set(current.tags);
    const common = candidate.tags.filter((tag) => currentTags.has(tag)).length;
    tagsPart =
      0.5 * (common / Math.sqrt(current.tags.length * candidate.tags.length));
  }
  return genrePart + tagsPart;
}

interface CandidateRow {
  id: number;
  slug: string;
  title: string;
  author: string | null;
  coverImageUrl: string | null;
  genre: string | null;
  tags: string[];
  rating: number | null;
  publishedYear: number | null;
  seriesId: number | null;
  seriesOrder: number | null;
  readingProfile: unknown;
}

export interface GetOtherBooksOptions {
  bookId: number;
  authorId: number | null;
  author: string | null;
  genre: string | null;
  tags: string[];
  seriesId: number | null;
  seriesOrder: number | null;
  userId?: number;
  dnaMood: UserMood | null;
  limit?: number;
}

/**
 * Другие книги автора в порядке §7. Возвращает не более `limit` карточек
 * (по умолчанию 4) и общее число других книг автора.
 */
export async function getOtherBooksByAuthor(
  options: GetOtherBooksOptions,
): Promise<OtherBooksByAuthor> {
  const {
    bookId,
    authorId,
    author,
    genre,
    tags,
    seriesId,
    seriesOrder,
    userId,
    dnaMood,
    limit = 4,
  } = options;

  const authorFilter = [
    ...(authorId ? [{ authorId }] : []),
    ...(author
      ? [{ author: { equals: author, mode: "insensitive" as const } }]
      : []),
  ];
  if (authorFilter.length === 0) return { cards: [], total: 0 };

  // Обходим все книги автора, а не первые 60: продолжение цикла может
  // оказаться в любой точке выборки (ревью 25.12, замечание №19).
  const { rows } = await scanCandidates<CandidateRow>((args) =>
    prisma.book.findMany({
      where: {
        status: "published",
        id: { not: bookId },
        OR: authorFilter,
      },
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
        seriesOrder: true,
        readingProfile: true,
      },
      ...args,
    }) as Promise<CandidateRow[]>,
  );

  // 1. Дубликаты: одна и та же книга (название + автор) в каталоге встречается
  //    в нескольких карточках после импорта — оставляем первую по id.
  const seen = new Set<string>();
  const unique: CandidateRow[] = [];
  for (const row of rows) {
    const key = dedupeKey(row.title, row.author);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(row);
  }
  if (unique.length === 0) return { cards: [], total: 0 };

  // 2. Полка и рейтинг сообщества — двумя запросами на всех кандидатов.
  const ids = unique.map((row) => row.id);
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

  const shelfByBook = new Map<number, AuthorBookShelfStatus>();
  for (const shelfRow of shelfRows) {
    const status = shelfRow.status;
    shelfByBook.set(
      shelfRow.bookId,
      status === "want_to_read" ||
        status === "reading" ||
        status === "read" ||
        status === "anhol"
        ? status
        : null,
    );
  }

  const communityByBook = new Map<number, { average: number; votes: number }>();
  for (const ratingRow of ratingRows) {
    const ratings = ratingRow.ratings as Record<string, unknown> | null;
    const overall =
      ratings && typeof ratings.overall === "number" ? ratings.overall : null;
    if (overall === null) continue;
    const entry = communityByBook.get(ratingRow.bookId) ?? { average: 0, votes: 0 };
    entry.average += overall;
    entry.votes += 1;
    communityByBook.set(ratingRow.bookId, entry);
  }

  // 3. Следующая часть цикла — только точное «следующее» звено.
  const continuationId =
    seriesId !== null && seriesOrder !== null
      ? unique.find(
          (row) => row.seriesId === seriesId && row.seriesOrder === seriesOrder + 1,
        )?.id
      : undefined;

  const enriched = unique.map((row) => {
    const shelfStatus = shelfByBook.get(row.id) ?? null;
    let score: number | null = null;
    if (dnaMood && row.readingProfile != null) {
      try {
        score = matchScore(dnaMood, validateReadingProfile(row.readingProfile));
      } catch {
        score = null;
      }
    }
    const community = communityByBook.get(row.id);
    return {
      row,
      shelfStatus,
      score,
      closeness: closenessWithoutDna(
        { genre, tags },
        { genre: row.genre, tags: row.tags },
      ),
      communityAverage: community && community.votes > 0 ? community.average / community.votes : 0,
      communityVotes: community?.votes ?? 0,
      isSeriesContinuation: row.id === continuationId,
    };
  });

  // 4. Порядок: продолжение → приоритет полки → совместимость/близость →
  //    рейтинг сообщества → число оценок → название.
  const sorted = [...enriched].sort((a, b) => {
    if (a.isSeriesContinuation !== b.isSeriesContinuation) {
      return a.isSeriesContinuation ? -1 : 1;
    }
    if (a.isSeriesContinuation && b.isSeriesContinuation) return 0;

    const priorityDiff =
      shelfPriority(a.shelfStatus) - shelfPriority(b.shelfStatus);
    if (priorityDiff !== 0) return priorityDiff;

    // Обе величины приводятся к шкале 0–1: процент BookMatch делится на 100,
    // иначе 60 % несравнимы с близостью 0,6 (ревью 25.12, замечание №19).
    const aRelevance = a.score !== null ? a.score / 100 : a.closeness;
    const bRelevance = b.score !== null ? b.score / 100 : b.closeness;
    if (bRelevance !== aRelevance) return bRelevance - aRelevance;

    if (b.communityAverage !== a.communityAverage) {
      return b.communityAverage - a.communityAverage;
    }
    if (b.communityVotes !== a.communityVotes) {
      return b.communityVotes - a.communityVotes;
    }
    return a.row.title.localeCompare(b.row.title, "ru");
  });

  const cards: AuthorBookCard[] = sorted.slice(0, limit).map((entry) => ({
    id: entry.row.id,
    slug: entry.row.slug,
    title: entry.row.title,
    author: entry.row.author,
    coverImageUrl: entry.row.coverImageUrl,
    genre: entry.row.genre,
    tags: entry.row.tags,
    rating: entry.row.rating,
    publishedYear: entry.row.publishedYear,
    matchScore: entry.score,
    shelfStatus: entry.shelfStatus,
    isSeriesContinuation: entry.isSeriesContinuation,
  }));

  return { cards, total: unique.length };
}

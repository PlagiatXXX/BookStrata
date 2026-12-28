import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { isPrismaP2002 } from "../../lib/slug.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { createAuthorService, normalizeAuthorName } from "../authors/authors.service.js";
import {
  createSeriesSchema,
  updateSeriesSchema,
  slugifySeriesName,
  type CreateSeriesInput,
  type UpdateSeriesInput,
  type ListSeriesQuery,
  type PublicListSeriesQuery,
} from "./series.schema.js";

const SERIES_AUTHOR_SELECT = {
  id: true,
  name: true,
  slug: true,
} satisfies Prisma.AuthorSelect;

const SERIES_BOOK_SELECT = {
  id: true,
  slug: true,
  title: true,
  author: true,
  coverImageUrl: true,
  genre: true,
  rating: true,
  publishedYear: true,
  ageRating: true,
  seriesOrder: true,
  seriesRole: true,
  description: true,
  readingGuide: true,
  readingProfile: true,
} satisfies Prisma.BookSelect;

export interface SeriesBookDnaAxes {
  storyFocus: number;
  emotionalWeight: number;
  pace: number;
  darkness: number;
  scope: number;
  complexity: number;
}

export interface SeriesBookReadingMeta {
  pace?: string;
  difficulty?: string;
  vibe?: string;
}

type SummarySource = "dna" | "hook" | "description";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteAxis(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100;
}

function extractDnaAxes(rawProfile: unknown): SeriesBookDnaAxes | null {
  if (!isRecord(rawProfile)) return null;
  const { storyFocus, emotionalWeight, pace, darkness, scope, complexity } = rawProfile;
  if (
    !isFiniteAxis(storyFocus) ||
    !isFiniteAxis(emotionalWeight) ||
    !isFiniteAxis(pace) ||
    !isFiniteAxis(darkness)
  ) {
    return null;
  }
  return {
    storyFocus,
    emotionalWeight,
    pace,
    darkness,
    scope: isFiniteAxis(scope) ? scope : 50,
    complexity: isFiniteAxis(complexity) ? complexity : 50,
  };
}

function extractReadingMeta(rawGuide: unknown): SeriesBookReadingMeta | null {
  if (!isRecord(rawGuide)) return null;
  const pace = typeof rawGuide.reading_pace === "string" ? rawGuide.reading_pace.trim() : "";
  const difficulty = typeof rawGuide.difficulty === "string" ? rawGuide.difficulty.trim() : "";
  const vibe = typeof rawGuide.vibe === "string" ? rawGuide.vibe.trim() : "";
  if (!pace && !difficulty && !vibe) return null;
  return {
    ...(pace ? { pace } : {}),
    ...(difficulty ? { difficulty } : {}),
    ...(vibe ? { vibe } : {}),
  };
}

function truncateDescription(raw: string, maxLength = 240): string {
  const normalized = raw.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  const slice = normalized.slice(0, maxLength - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace > 100 ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[.,;:!?-]+$/, "").trimEnd()}…`;
}

const LOW_CONFIDENCE_ANALYSIS_RE =
  /мало информац|информации мало|недостаточно|оценки[^.!?]*предварительн|без полного текста|сложно судить|сложно определить|world_knowledge|annotation_only|storyFocus|emotionalWeight|genreConfidence/i;

function cleanPublicAnalysis(raw: string): string | null {
  const normalized = raw.replace(/\s+/g, " ").trim();
  if (normalized.length < 20 || LOW_CONFIDENCE_ANALYSIS_RE.test(normalized)) {
    return null;
  }

  const stripped = normalized
    .replace(
      /,?\s*(?<![а-яёa-z0-9])судя по (?:аннотац(?:ии)?|описани(?:ю|ям)|тегам|жанру)(?:\s+и\s+(?:тегам|жанру))?,?\s*/giu,
      " ",
    )
    .replace(
      /(?<![а-яёa-z0-9])по (?:аннотац(?:ии)?|описани(?:ю|ям)|жанру)(?:\s+и\s+(?:тегам|жанру))?,?\s+/giu,
      "",
    )
    .replace(/\s+/g, " ")
    .replace(/\s+([.,;!?])/g, "$1")
    .trim()
    .replace(/(^|[.!?]\s+)([а-яёa-z])/gu, (_m, prefix: string, ch: string) =>
      `${prefix}${ch.toUpperCase()}`,
    );

  return stripped.length >= 20 ? stripped : null;
}

function extractBookSummary(
  rawProfile: unknown,
  rawGuide: unknown,
  rawDescription: string | null | undefined,
): { summary: string | null; summarySource: SummarySource | null } {
  if (isRecord(rawProfile) && typeof rawProfile.analysis === "string") {
    const cleaned = cleanPublicAnalysis(rawProfile.analysis);
    if (cleaned) {
      return { summary: cleaned, summarySource: "dna" };
    }
  }

  if (isRecord(rawGuide) && typeof rawGuide.short_hook === "string") {
    const hook = rawGuide.short_hook.replace(/\s+/g, " ").trim();
    if (hook.length >= 5) {
      return { summary: hook, summarySource: "hook" };
    }
  }

  if (typeof rawDescription === "string" && rawDescription.trim().length > 0) {
    return {
      summary: truncateDescription(rawDescription),
      summarySource: "description",
    };
  }

  return { summary: null, summarySource: null };
}

type RawSeriesBook = Prisma.BookGetPayload<{ select: typeof SERIES_BOOK_SELECT }>;

function formatSeriesBook(raw: RawSeriesBook) {
  const { description, readingGuide, readingProfile, ...rest } = raw;
  const { summary, summarySource } = extractBookSummary(readingProfile, readingGuide, description);
  const dnaAxes = extractDnaAxes(readingProfile);
  const readingMeta = extractReadingMeta(readingGuide);

  return {
    ...rest,
    summary,
    summarySource,
    dnaAxes,
    readingMeta,
  };
}

async function findAvailableSlug(baseName: string, db: Prisma.TransactionClient): Promise<string> {
  const slugBase = slugifySeriesName(baseName);
  for (let attempt = 1; attempt <= 20; attempt++) {
    const candidate = attempt === 1 ? slugBase : `${slugBase}-${attempt}`;
    const existing = await db.series.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  return `${slugBase}-${Math.random().toString(36).slice(2, 7)}`;
}

async function assertAuthorExists(authorId: number | null | undefined, db: Prisma.TransactionClient = prisma) {
  if (authorId == null) return;
  const author = await db.author.findUnique({
    where: { id: authorId },
    select: { id: true },
  });
  if (!author) {
    throw new NotFoundError("Автор не найден");
  }
}

async function insertSeries(db: Prisma.TransactionClient, input: CreateSeriesInput) {
  await assertAuthorExists(input.authorId, db);
  const slug = await findAvailableSlug(input.name, db);
  return db.series.create({
    data: {
      name: input.name, slug, description: input.description?.trim() || null,
      coverImageUrl: input.coverImageUrl?.trim() || null, authorId: input.authorId ?? null,
    },
    include: {
      author: { select: SERIES_AUTHOR_SELECT },
      _count: { select: { books: true } },
    },
  });
}

// После конфликта уникальности PostgreSQL требует повторить всю транзакцию.
async function retrySeriesSlug<T>(write: () => Promise<T>) {
  for (let retry = 0; retry < 5; retry++) {
    try {
      return await write();
    } catch (error) {
      if (!isPrismaP2002(error)) throw error;
    }
  }

  throw new ConflictError("Не удалось сгенерировать уникальный slug для цикла");
}

export async function createSeries(rawInput: CreateSeriesInput) {
  const input = createSeriesSchema.parse(rawInput);
  return retrySeriesSlug(() => insertSeries(prisma, input));
}

export async function findOrCreateSeriesByName(
  name: string,
  author?: number | null | { name: string },
) {
  const byName = author != null && typeof author === 'object';
  const input = createSeriesSchema.parse({ name, authorId: byName ? null : author });
  return retrySeriesSlug(() => prisma.$transaction(async tx => {
    let authorId = input.authorId;
    if (byName) {
      // Два редактора могут создавать разные циклы ещё не заведённого автора.
      const authorKey = `author:${normalizeAuthorName(author.name)}`;
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${authorKey}, 0))`;
      const found = await createAuthorService(tx).findOrCreate(author.name, { requireUnique: true });
      authorId = found.id;
    }
    // До подтверждения автора важны все совпадения по названию, в том числе у других авторов.
    const key = `series:${input.name}`;
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(lower(${key}), 0))`;
    const seriesName = { equals: input.name, mode: 'insensitive' as const };
    const existing = await tx.series.findFirst({
      where: { name: seriesName, authorId },
      include: { author: { select: SERIES_AUTHOR_SELECT }, _count: { select: { books: true } } },
    });
    if (existing) return existing;
    if (byName && await tx.series.findFirst({ where: { name: seriesName }, select: { id: true } })) {
      throw new ConflictError('В каталоге уже есть цикл с таким названием. Повторите поиск и проверьте автора.');
    }
    return insertSeries(tx, { ...input, authorId });
  }, { isolationLevel: 'ReadCommitted' }));
}

export async function updateSeries(id: number, rawInput: UpdateSeriesInput) {
  const input = updateSeriesSchema.parse(rawInput);
  const existing = await prisma.series.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError("Цикл не найден");
  }

  if (input.authorId !== undefined) {
    await assertAuthorExists(input.authorId);
  }

  const data: Prisma.SeriesUncheckedUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.description !== undefined) {
    data.description = input.description?.trim() || null;
  }
  if (input.coverImageUrl !== undefined) {
    data.coverImageUrl = input.coverImageUrl?.trim() || null;
  }
  if (input.authorId !== undefined) {
    data.authorId = input.authorId;
  }

  // Slug намеренно не перегенерируем при редактировании названия,
  // чтобы не ломать проиндексированные URL (/series/:slug).
  return prisma.series.update({
    where: { id },
    data,
    include: {
      author: { select: SERIES_AUTHOR_SELECT },
      _count: { select: { books: true } },
    },
  });
}

export async function deleteSeries(id: number) {
  const existing = await prisma.series.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError("Цикл не найден");
  }

  const attachedBooksCount = await prisma.book.count({
    where: { seriesId: id },
  });
  if (attachedBooksCount > 0) {
    throw new ConflictError(
      `Нельзя удалить цикл: к нему привязано книг — ${attachedBooksCount}. Сначала отвяжите книги.`,
    );
  }

  await prisma.series.delete({ where: { id } });
  return { success: true };
}

export async function getSeriesBySlug(slug: string) {
  const series = await prisma.series.findUnique({
    where: { slug },
    include: {
      author: { select: SERIES_AUTHOR_SELECT },
      books: {
        where: {
          status: "published",
          userId: null,
          mergedIntoId: null,
        },
        orderBy: [
          { seriesOrder: { sort: "asc", nulls: "last" } },
          { publishedYear: { sort: "asc", nulls: "last" } },
          { id: "asc" },
        ],
        select: SERIES_BOOK_SELECT,
      },
    },
  });

  if (!series) return null;

  return {
    ...series,
    books: series.books.map(formatSeriesBook),
  };
}

export async function listSeries(params: Partial<ListSeriesQuery> = {}) {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(100, Math.max(1, params.limit ?? 20));
  const skip = (page - 1) * limit;

  const where: Prisma.SeriesWhereInput = {};
  if (params.q?.trim()) {
    where.name = { contains: params.q.trim(), mode: "insensitive" };
  }
  if (params.authorId != null) {
    where.authorId = params.authorId;
  }

  const [items, total] = await Promise.all([
    prisma.series.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ name: "asc" }],
      include: {
        author: { select: SERIES_AUTHOR_SELECT },
        _count: { select: { books: true } },
      },
    }),
    prisma.series.count({ where }),
  ]);

  return {
    items,
    total,
    page,
    limit,
  };
}

export async function listPublicSeries(params: Partial<PublicListSeriesQuery> = {}) {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(100, Math.max(1, params.limit ?? 48));
  const sort = params.sort ?? "popular";
  const qNorm = params.q?.trim().toLowerCase() ?? "";
  const genreNorm = params.genre?.trim().toLowerCase() ?? "";
  const offset = (page - 1) * limit;

  const escapeLike = (value: string) =>
    value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
  const qPattern = qNorm ? `%${escapeLike(qNorm)}%` : null;

  const filteredSeriesCte = Prisma.sql`
    filtered AS (
      SELECT
        s.id, s.name, s.slug, s.description,
        s.cover_image_url AS "coverImageUrl",
        s.author_id AS "authorId",
        s.created_at AS "createdAt", s.updated_at AS "updatedAt",
        a.id AS author_id, a.name AS author_name, a.slug AS author_slug
      FROM series s
      LEFT JOIN authors a ON a.id = s.author_id
      WHERE 1 = 1
        ${params.authorId != null ? Prisma.sql`AND s.author_id = ${params.authorId}` : Prisma.empty}
        ${qPattern ? Prisma.sql`AND (LOWER(s.name) LIKE ${qPattern} ESCAPE '\\' OR LOWER(a.name) LIKE ${qPattern} ESCAPE '\\')` : Prisma.empty}
        ${genreNorm ? Prisma.sql`AND EXISTS (
          SELECT 1 FROM "Book" gb
          WHERE gb.series_id = s.id
            AND gb.status = 'published' AND gb.user_id IS NULL AND gb."mergedIntoId" IS NULL
            AND LOWER(TRIM(gb.genre)) = ${genreNorm}
        )` : Prisma.empty}
    )`;

  const booksCte = Prisma.sql`
    ordered_books AS MATERIALIZED (
      SELECT b.series_id, b.rating, b."publishedYear"
      FROM "Book" b
      JOIN filtered f ON f.id = b.series_id
      WHERE b.status = 'published' AND b.user_id IS NULL AND b."mergedIntoId" IS NULL
      ORDER BY b.series_id ASC, b.series_order ASC NULLS LAST, b."publishedYear" ASC NULLS LAST, b.id ASC
    )`;

  const aggCte = Prisma.sql`
    agg AS (
      SELECT
        series_id,
        COUNT(*)::int AS books_count,
        AVG(rating) FILTER (WHERE rating > 0) AS avg_rating_raw,
        MIN("publishedYear") FILTER (WHERE "publishedYear" > 0) AS year_from,
        MAX("publishedYear") FILTER (WHERE "publishedYear" > 0) AS year_to
      FROM ordered_books
      GROUP BY series_id
      HAVING COUNT(*) >= 2
    )`;

  const genresCte = Prisma.sql`
    book_ordered AS (
      SELECT
        b.series_id,
        TRIM(b.genre) AS genre_trim,
        ROW_NUMBER() OVER (
          PARTITION BY b.series_id
          ORDER BY b.series_order ASC NULLS LAST, b."publishedYear" ASC NULLS LAST, b.id ASC
        ) AS rn
      FROM "Book" b
      JOIN page pg ON pg.id = b.series_id
      WHERE b.status = 'published' AND b.user_id IS NULL AND b."mergedIntoId" IS NULL
        AND b.genre IS NOT NULL AND TRIM(b.genre) <> ''
    ),
    genres_agg AS (
      SELECT series_id, ARRAY_AGG(genre_trim ORDER BY rn) AS genres_arr
      FROM (
        SELECT DISTINCT ON (series_id, genre_trim) series_id, genre_trim, rn
        FROM book_ordered
        ORDER BY series_id, genre_trim, rn
      ) d
      GROUP BY series_id
    )`;

  const orderBy =
    sort === "name"
      ? Prisma.sql`ORDER BY f.name COLLATE "ru-x-icu" ASC, f.id ASC`
      : sort === "books"
        ? Prisma.sql`ORDER BY a.books_count DESC, COALESCE(FLOOR(a.avg_rating_raw * 10 + 0.5) / 10, -1) DESC, f.name COLLATE "ru-x-icu" ASC, f.id ASC`
        : Prisma.sql`ORDER BY COALESCE(FLOOR(a.avg_rating_raw * 10 + 0.5) / 10, -1) DESC, a.books_count DESC, f.name COLLATE "ru-x-icu" ASC, f.id ASC`;

  const pageCte = Prisma.sql`
    page AS (
      SELECT f.id, COUNT(*) OVER ()::int AS total_filtered
      FROM filtered f
      JOIN agg a ON a.series_id = f.id
      ${orderBy}
      LIMIT ${limit} OFFSET ${offset}
    )`;

  interface PublicSeriesRow {
    id: number;
    name: string;
    slug: string;
    description: string | null;
    coverImageUrl: string | null;
    authorId: number | null;
    author_id: number | null;
    author_name: string | null;
    author_slug: string | null;
    booksCount: number;
    avgRating: string | null;
    yearFrom: number | null;
    yearTo: number | null;
    genresArr: string[] | null;
    previewCovers: string[] | null;
    createdAt: Date;
    updatedAt: Date;
    totalFiltered?: number;
  }

  const genrePromise = prisma.$queryRaw<{ genre: string; cnt: number }[]>(Prisma.sql`
    WITH catalog_books AS (
      SELECT b.series_id, b.genre, COUNT(*) OVER (PARTITION BY b.series_id) AS books_count
      FROM "Book" b
      ${params.authorId != null ? Prisma.sql`JOIN series gs ON gs.id = b.series_id` : Prisma.empty}
      WHERE b.status = 'published' AND b.user_id IS NULL AND b."mergedIntoId" IS NULL
        ${params.authorId != null ? Prisma.sql`AND gs.author_id = ${params.authorId}` : Prisma.empty}
    )
    SELECT TRIM(genre) AS genre, COUNT(DISTINCT series_id)::int AS cnt
    FROM catalog_books
    WHERE books_count >= 2 AND genre IS NOT NULL AND TRIM(genre) <> ''
    GROUP BY TRIM(genre)
  `);

  const pagePromise = prisma.$queryRaw<PublicSeriesRow[]>(Prisma.sql`
    WITH ${filteredSeriesCte}, ${booksCte}, ${aggCte}, ${pageCte}, ${genresCte}
    SELECT
      f.id, f.name, f.slug, f.description, f."coverImageUrl", f."authorId",
      f.author_id, f.author_name, f.author_slug,
      a.books_count AS "booksCount",
      FLOOR(a.avg_rating_raw * 10 + 0.5) / 10 AS "avgRating",
      a.year_from AS "yearFrom", a.year_to AS "yearTo",
      COALESCE(g.genres_arr, ARRAY[]::text[]) AS "genresArr",
      pv.preview_covers AS "previewCovers",
      f."createdAt", f."updatedAt",
      pg.total_filtered AS "totalFiltered"
    FROM page pg
    JOIN filtered f ON f.id = pg.id
    JOIN agg a ON a.series_id = f.id
    LEFT JOIN genres_agg g ON g.series_id = f.id
    LEFT JOIN LATERAL (
      SELECT ARRAY_AGG(cover_image_url ORDER BY rn) AS preview_covers
      FROM (
        SELECT cover_image_url, rn
        FROM (
          SELECT DISTINCT ON (pb.cover_image_url) pb.cover_image_url,
            ROW_NUMBER() OVER (
              ORDER BY pb.series_order ASC NULLS LAST, pb."publishedYear" ASC NULLS LAST, pb.id ASC
            ) AS rn
          FROM "Book" pb
          WHERE pb.series_id = f.id
            AND pb.status = 'published' AND pb.user_id IS NULL AND pb."mergedIntoId" IS NULL
            AND pb.cover_image_url <> ''
          ORDER BY pb.cover_image_url, pb.series_order ASC NULLS LAST, pb."publishedYear" ASC NULLS LAST, pb.id ASC
        ) distinct_covers
        ORDER BY rn
        LIMIT 3
      ) top_covers
    ) pv ON TRUE
    ${orderBy}
  `);

  const [pageRows, genreRows] = await Promise.all([pagePromise, genrePromise]);

  let total: number;
  if (pageRows.length > 0) {
    total = Number(pageRows[0]?.totalFiltered ?? 0);
  } else {
    const countRows = await prisma.$queryRaw<{ total: number }[]>(Prisma.sql`
      WITH ${filteredSeriesCte}, ${booksCte}, ${aggCte}
      SELECT COUNT(*)::int AS total
      FROM filtered f
      JOIN agg a ON a.series_id = f.id
    `);
    total = countRows[0]?.total ?? 0;
  }

  const availableGenres = genreRows
    .map((r) => ({ genre: r.genre, cnt: Number(r.cnt) }))
    .sort((a, b) => b.cnt - a.cnt || a.genre.localeCompare(b.genre, "ru"))
    .map((r) => r.genre);

  const items = pageRows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    coverImageUrl: row.coverImageUrl,
    authorId: row.authorId,
    author:
      row.author_id != null
        ? { id: row.author_id, name: row.author_name as string, slug: row.author_slug as string }
        : null,
    booksCount: row.booksCount,
    previewCovers: row.previewCovers ?? [],
    avgRating: row.avgRating != null ? Number(row.avgRating) : null,
    yearRange:
      row.yearFrom != null && row.yearTo != null
        ? { from: row.yearFrom, to: row.yearTo }
        : null,
    genres: row.genresArr ?? [],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));

  return { items, total, page, limit, availableGenres };
}

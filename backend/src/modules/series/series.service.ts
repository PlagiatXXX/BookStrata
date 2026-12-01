import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { isPrismaP2002 } from "../../lib/slug.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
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

async function findAvailableSlug(baseName: string): Promise<string> {
  const slugBase = slugifySeriesName(baseName);
  for (let attempt = 1; attempt <= 20; attempt++) {
    const candidate = attempt === 1 ? slugBase : `${slugBase}-${attempt}`;
    const existing = await prisma.series.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  return `${slugBase}-${Math.random().toString(36).slice(2, 7)}`;
}

async function assertAuthorExists(authorId: number | null | undefined) {
  if (authorId == null) return;
  const author = await prisma.author.findUnique({
    where: { id: authorId },
    select: { id: true },
  });
  if (!author) {
    throw new NotFoundError("Автор не найден");
  }
}

export async function createSeries(rawInput: CreateSeriesInput) {
  const input = createSeriesSchema.parse(rawInput);
  await assertAuthorExists(input.authorId);

  const normalizedDescription = input.description?.trim() || null;
  const normalizedCover = input.coverImageUrl?.trim() || null;

  for (let retry = 0; retry < 5; retry++) {
    const slug = await findAvailableSlug(input.name);
    try {
      return await prisma.series.create({
        data: {
          name: input.name,
          slug,
          description: normalizedDescription,
          coverImageUrl: normalizedCover,
          authorId: input.authorId ?? null,
        },
        include: {
          author: { select: SERIES_AUTHOR_SELECT },
          _count: { select: { books: true } },
        },
      });
    } catch (error) {
      if (isPrismaP2002(error) && retry < 4) {
        continue;
      }
      throw error;
    }
  }

  throw new ConflictError("Не удалось сгенерировать уникальный slug для цикла");
}

export async function findOrCreateSeriesByName(
  name: string,
  authorId?: number | null,
) {
  const trimmed = name.trim();
  const existing = await prisma.series.findFirst({
    where: { name: { equals: trimmed, mode: "insensitive" } },
    include: {
      author: { select: SERIES_AUTHOR_SELECT },
      _count: { select: { books: true } },
    },
  });
  if (existing) return existing;

  return createSeries({ name: trimmed, authorId: authorId ?? null });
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

const PUBLISHED_CATALOG_BOOK_WHERE = {
  status: "published" as const,
  userId: null,
  mergedIntoId: null,
};

export async function listPublicSeries(params: Partial<PublicListSeriesQuery> = {}) {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(100, Math.max(1, params.limit ?? 48));
  const sort = params.sort ?? "popular";
  const qNorm = params.q?.trim().toLowerCase() ?? "";
  const genreNorm = params.genre?.trim().toLowerCase() ?? "";

  const where: Prisma.SeriesWhereInput = {
    books: { some: PUBLISHED_CATALOG_BOOK_WHERE },
  };
  if (params.authorId != null) {
    where.authorId = params.authorId;
  }

  const records = await prisma.series.findMany({
    where,
    include: {
      author: { select: SERIES_AUTHOR_SELECT },
      books: {
        where: PUBLISHED_CATALOG_BOOK_WHERE,
        orderBy: [
          { seriesOrder: { sort: "asc", nulls: "last" } },
          { publishedYear: { sort: "asc", nulls: "last" } },
          { id: "asc" },
        ],
        select: {
          id: true,
          coverImageUrl: true,
          rating: true,
          publishedYear: true,
          genre: true,
        },
      },
    },
  });

  // Только циклы с ≥2 опубликованными каталоговыми книгами (защита от thin content)
  const indexable = records.filter((s) => s.books.length >= 2);

  const genreCounts = new Map<string, number>();
  for (const s of indexable) {
    const seen = new Set<string>();
    for (const b of s.books) {
      const g = b.genre?.trim();
      if (!g || seen.has(g)) continue;
      seen.add(g);
      genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
    }
  }
  const availableGenres = Array.from(genreCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ru"))
    .map(([g]) => g);

  const enriched = indexable.map((s) => {
    const previewCovers: string[] = [];
    for (const b of s.books) {
      if (b.coverImageUrl && !previewCovers.includes(b.coverImageUrl)) {
        previewCovers.push(b.coverImageUrl);
        if (previewCovers.length >= 3) break;
      }
    }

    const ratings = s.books
      .map((b) => b.rating)
      .filter((r): r is number => typeof r === "number" && r > 0);
    const avgRating =
      ratings.length > 0
        ? Math.round((ratings.reduce((sum, r) => sum + r, 0) / ratings.length) * 10) / 10
        : null;

    const years = s.books
      .map((b) => b.publishedYear)
      .filter((y): y is number => typeof y === "number" && y > 0);
    const yearRange =
      years.length > 0
        ? { from: Math.min(...years), to: Math.max(...years) }
        : null;

    const genres = Array.from(
      new Set(
        s.books
          .map((b) => b.genre?.trim())
          .filter((g): g is string => Boolean(g)),
      ),
    );

    return {
      id: s.id,
      name: s.name,
      slug: s.slug,
      description: s.description,
      coverImageUrl: s.coverImageUrl,
      authorId: s.authorId,
      author: s.author,
      booksCount: s.books.length,
      previewCovers,
      avgRating,
      yearRange,
      genres,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    };
  });

  const filtered = enriched.filter((item) => {
    if (qNorm) {
      const nameMatch = item.name.toLowerCase().includes(qNorm);
      const authorMatch = item.author?.name.toLowerCase().includes(qNorm) ?? false;
      if (!nameMatch && !authorMatch) return false;
    }
    if (genreNorm) {
      const hasGenre = item.genres.some((g) => g.toLowerCase() === genreNorm);
      if (!hasGenre) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (sort === "name") {
      return a.name.localeCompare(b.name, "ru");
    }
    if (sort === "books") {
      return (
        b.booksCount - a.booksCount ||
        (b.avgRating ?? -1) - (a.avgRating ?? -1) ||
        a.name.localeCompare(b.name, "ru")
      );
    }
    // popular
    return (
      (b.avgRating ?? -1) - (a.avgRating ?? -1) ||
      b.booksCount - a.booksCount ||
      a.name.localeCompare(b.name, "ru")
    );
  });

  const total = filtered.length;
  const skip = (page - 1) * limit;
  const items = filtered.slice(skip, skip + limit);

  return {
    items,
    total,
    page,
    limit,
    availableGenres,
  };
}

import { prisma } from "../../lib/prisma.js";
import { NotFoundError, ValidationError } from "../../lib/errors.js";
import { Prisma } from "@prisma/client";
import {
  createCollectionSchema,
  updateCollectionSchema,
  type CreateCollectionInput,
  type UpdateCollectionInput,
} from "./collection.schema.js";
import { createAuthorService } from "../authors/authors.service.js";
import { matchBook } from "../books/bookMatching.service.js";
import type { MatchBookInput } from "./collection.schema.js";
import { config } from "../../config/env.js";
import { safeFetchToBuffer } from "../../lib/safe-fetch.js";
import { syncCatalogCards } from "../books/bookCatalogSync.service.js";
import {
  migrateBookCovers,
  migrateUrlToCdn,
  migrateUrlsArray,
  upgradeGoogleCoverUrl,
} from "../../lib/external-covers.js";
import { validateRemoteImageDimensions } from "../../lib/validators.js";
import { deleteIfOrphaned } from "../../lib/storage/file-cleanup.js";
import {
  buildTierPreview,
  buildLightBooks,
  type TierLike,
  type BookLike,
  type FreshBookData,
} from "./tierPreview.js";

const authorService = createAuthorService(prisma);

/** Полные данные книги каталога для автозаполнения карточки подборки */
export interface CatalogBookMatch {
  id: number;
  title: string;
  author: string | null;
  coverImageUrl: string;
  publishedYear: number | null;
  genre: string | null;
  tags: string[];
  description: string | null;
  slug: string | null;
  status: string;
  rating: number | null;
}

const MATCH_BOOK_SELECT = {
  id: true,
  title: true,
  author: true,
  coverImageUrl: true,
  publishedYear: true,
  genre: true,
  tags: true,
  description: true,
  slug: true,
  status: true,
  rating: true,
} as const;

async function readCatalogBook(id: number): Promise<CatalogBookMatch | null> {
  return prisma.book.findUnique({ where: { id }, select: MATCH_BOOK_SELECT });
}

/**
 * Поиск книги в каталоге по названию+автору для автозаполнения карточки подборки.
 * Использует тот же каскад matchBook, что и синк, — поведение согласовано:
 * точное совпадение → канон, похожие → кандидаты на выбор, ничего → null.
 * В отличие от синка, авторов НЕ создаёт (только ищет по реестру).
 */
export async function matchCatalogBook(input: MatchBookInput): Promise<{
  book: CatalogBookMatch | null;
  candidates: CatalogBookMatch[];
}> {
  const authorId = input.author
    ? ((await authorService.findByName(input.author))?.id ?? null)
    : null;
  // Каталог матчит только published: пользовательские draft из тир-листов
  // не участвуют в автозаполнении карточки (решение 17.08)
  const result = await matchBook(
    prisma,
    {
      title: input.title,
      author: input.author ?? null,
      authorId,
    },
    { statusFilter: "published" },
  );

  if (result.book) {
    const book = await readCatalogBook(result.book.id);
    return { book, candidates: [] };
  }

  if (result.candidates.length > 0) {
    const candidates = (
      await Promise.all(result.candidates.map((c) => readCatalogBook(c.id)))
    ).filter((b): b is CatalogBookMatch => b !== null);
    return { book: null, candidates };
  }

  return { book: null, candidates: [] };
}

function slugify(text: string): string {
  const cyrillicToLatin: Record<string, string> = {
    а: "a",
    б: "b",
    в: "v",
    г: "g",
    д: "d",
    е: "e",
    ё: "yo",
    ж: "zh",
    з: "z",
    и: "i",
    й: "j",
    к: "k",
    л: "l",
    м: "m",
    н: "n",
    о: "o",
    п: "p",
    р: "r",
    с: "s",
    т: "t",
    у: "u",
    ф: "f",
    х: "h",
    ц: "c",
    ч: "ch",
    ш: "sh",
    щ: "shch",
    ъ: "",
    ы: "y",
    ь: "",
    э: "e",
    ю: "yu",
    я: "ya",
  };
  const randomSuffix = Math.random().toString(36).substring(2, 8);
  let slug = text
    .toLowerCase()
    .trim()
    .split("")
    .map((char) => cyrillicToLatin[char] || char)
    .join("")
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/--+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
  if (!slug) slug = `collection-${randomSuffix}`;
  // Add random suffix to ensure uniqueness
  slug = `${slug}-${randomSuffix}`;
  return slug;
}

type JsonValue = Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput;
function toJsonValue<T>(value: T | null | undefined): JsonValue {
  if (value == null) return Prisma.JsonNull;
  return value as Prisma.InputJsonValue;
}

export async function validateCreateInput(input: unknown) {
  return createCollectionSchema.parse(input);
}

export async function validateUpdateInput(input: unknown) {
  return updateCollectionSchema.parse(input);
}

export const COLLECTION_SUMMARY_SELECT = {
  id: true,
  slug: true,
  title: true,
  type: true,
  categoryId: true,
  excerpt: true,
  coverImageUrl: true,
  bookCovers: true,
  tags: true,
  isPublished: true,
  order: true,
  accentColor: true,
  theme: true,
  isFeatured: true,
  editorialNote: true,
  tierOrder: true,
  tiers: true,
  books: true,
  createdAt: true,
  updatedAt: true,
} as const;

/**
 * Первые 3 обложки книг сверху тир-листа подборки — для витринного веера в списках.
 * Заданные вручную bookCovers не перезаписываем. Если tiers нет (литературная подборка) —
 * берём первые книги с обложками из books по порядку.
 */
function topTierBookCovers(
  c: {
    bookCovers?: unknown;
    tiers?: unknown;
    tierOrder?: unknown;
    books?: unknown;
  },
  freshBooks?: Map<string, FreshBookData>,
): string[] {
  if (Array.isArray(c.bookCovers) && c.bookCovers.length > 0) {
    return c.bookCovers.filter(
      (u): u is string => typeof u === "string" && u.length > 0,
    );
  }

  const books =
    c.books && typeof c.books === "object" && !Array.isArray(c.books)
      ? (c.books as Record<string, { coverImageUrl?: unknown }>)
      : {};
  const tiers =
    c.tiers && typeof c.tiers === "object" && !Array.isArray(c.tiers)
      ? (c.tiers as Record<string, { bookIds?: unknown }>)
      : {};
  const tierOrder =
    Array.isArray(c.tierOrder) && c.tierOrder.length > 0
      ? (c.tierOrder as string[])
      : Object.keys(tiers);

  const out: string[] = [];
  const seen = new Set<string>();
  const pushCover = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const url = freshBooks?.get(id)?.coverImageUrl || books[id]?.coverImageUrl;
    if (typeof url === "string" && url.length > 0 && out.length < 3)
      out.push(url);
  };

  for (const tierId of tierOrder) {
    const bookIds = tiers[tierId]?.bookIds;
    if (!Array.isArray(bookIds)) continue;
    for (const id of bookIds) {
      if (typeof id === "string") pushCover(id);
      if (out.length >= 3) return out;
    }
  }
  for (const id of Object.keys(books)) {
    pushCover(id);
    if (out.length >= 3) break;
  }
  return out;
}

export async function getCollections(options?: {
  type?: string;
  categoryId?: string;
  isPublished?: boolean;
  isFeatured?: boolean;
  tag?: string;
  page?: number;
  pageSize?: number;
  summary?: boolean;
  withTierPreview?: boolean;
}) {
  const page = options?.page || 1;
  const pageSize = options?.pageSize || 50;
  const skip = (page - 1) * pageSize;

  const where: Prisma.CollectionWhereInput = {};
  if (options?.type) where.type = options.type;
  if (options?.categoryId) where.categoryId = options.categoryId;
  if (options?.isPublished !== undefined)
    where.isPublished = options.isPublished;
  if (options?.isFeatured !== undefined) where.isFeatured = options.isFeatured;
  if (options?.tag) where.tags = { has: options.tag };

  const [rawCollections, total] = await Promise.all([
    options?.summary
      ? prisma.collection.findMany({
          where,
          orderBy: { order: "asc" },
          skip,
          take: pageSize,
          select: COLLECTION_SUMMARY_SELECT,
        })
      : prisma.collection.findMany({
          where,
          orderBy: { order: "asc" },
          skip,
          take: pageSize,
        }),
    prisma.collection.count({ where }),
  ]);

  // Свежие данные книг из каталога для превью: снимок books в Collection
  // устаревает (обложки image-cache, которых уже нет в бакете → 403 на /rankings).
  // Только для withTierPreview — витринные списки без превью не утяжеляем.
  const freshByCollection = new Map<number, Map<string, FreshBookData>>();
  if (options?.summary && options.withTierPreview) {
    // Снимок книги в коллекции: ключ — id (число), curated_…/sf10 (не число)
    // или slug; slug в снимке может отсутствовать. Матчим с каталогом
    // последовательно: id → slug → название+автор (нормализованные).
    const normalizeTitle = (s: string) =>
      s
        .toLowerCase()
        .replace(/ё/g, "е")
        .replace(/[«»"'.,:;!?—–\-()]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    const ids = new Set<number>();
    const slugs = new Set<string>();
    const titles = new Set<string>();
    const authors = new Set<string>();
    for (const c of rawCollections) {
      const books =
        c.books && typeof c.books === "object" && !Array.isArray(c.books)
          ? (c.books as Record<string, BookLike>)
          : {};
      for (const [key, book] of Object.entries(books)) {
        if (/^\d+$/.test(key)) ids.add(Number(key));
        if (book?.slug) slugs.add(book.slug);
        if (book?.title) titles.add(book.title);
        if (book?.author) authors.add(book.author);
      }
    }
    const or: Prisma.BookWhereInput[] = [];
    if (ids.size > 0) or.push({ id: { in: [...ids] } });
    if (slugs.size > 0) or.push({ slug: { in: [...slugs] } });
    if (titles.size > 0) or.push({ title: { in: [...titles] } });
    if (authors.size > 0) or.push({ author: { in: [...authors] } });
    if (or.length > 0) {
      const rows =
        (await prisma.book.findMany({
          where: { OR: or },
          select: {
            id: true,
            slug: true,
            title: true,
            author: true,
            coverImageUrl: true,
            userId: true,
          },
        })) ?? [];
      // Каталожные книги (userId null) предпочтительнее личных копий
      const preferred = [...rows].sort((a, b) => {
        const rank = (r: (typeof rows)[number]) => (r.userId == null ? 0 : 1);
        return rank(a) - rank(b) || a.id - b.id;
      });
      const byId = new Map(preferred.map((r) => [r.id, r]));
      const bySlug = new Map<string, (typeof rows)[number]>();
      const byTitleAuthor = new Map<string, (typeof rows)[number]>();
      const byTitle = new Map<string, (typeof rows)[number][]>();
      const byAuthor = new Map<string, (typeof rows)[number][]>();
      for (const r of preferred) {
        if (r.slug && !bySlug.has(r.slug)) bySlug.set(r.slug, r);
        const nt = normalizeTitle(r.title);
        const keyTA = `${nt}|${normalizeTitle(r.author ?? "")}`;
        if (!byTitleAuthor.has(keyTA)) byTitleAuthor.set(keyTA, r);
        const list = byTitle.get(nt) ?? [];
        list.push(r);
        byTitle.set(nt, list);
        const authorList = byAuthor.get(normalizeTitle(r.author ?? "")) ?? [];
        authorList.push(r);
        byAuthor.set(normalizeTitle(r.author ?? ""), authorList);
      }

      // Нечёткое сравнение названий (Dice по символьным биграммам):
      // снимок «Нейромансер» vs каталог «Нейромант» — тот же автор, сходство высокое
      const titleSimilarity = (a: string, b: string): number => {
        const bigrams = (s: string) => {
          const set = new Map<string, number>();
          for (let i = 0; i + 1 < s.length; i++) {
            const gram = s.slice(i, i + 2);
            set.set(gram, (set.get(gram) ?? 0) + 1);
          }
          return set;
        };
        const A = bigrams(a);
        const B = bigrams(b);
        let common = 0;
        for (const [gram, count] of A) {
          common += Math.min(count, B.get(gram) ?? 0);
        }
        const total = a.length - 1 + (b.length - 1);
        return total > 0 ? (2 * common) / total : 0;
      };

      const fuzzyByAuthor = (
        title: string | null | undefined,
        author: string | null | undefined,
      ) => {
        if (!title || !author) return undefined;
        const candidates = byAuthor.get(normalizeTitle(author)) ?? [];
        if (candidates.length === 0) return undefined;
        const nt = normalizeTitle(title);
        let best: (typeof rows)[number] | undefined;
        let bestScore = 0;
        let secondScore = 0;
        for (const row of candidates) {
          const score = titleSimilarity(nt, normalizeTitle(row.title));
          if (score > bestScore) {
            secondScore = bestScore;
            bestScore = score;
            best = row;
          } else if (score > secondScore) {
            secondScore = score;
          }
        }
        return best && bestScore >= 0.75 && bestScore > secondScore
          ? best
          : undefined;
      };
      for (const c of rawCollections) {
        const books =
          c.books && typeof c.books === "object" && !Array.isArray(c.books)
            ? (c.books as Record<string, BookLike>)
            : {};
        const fresh = new Map<string, FreshBookData>();
        for (const [key, book] of Object.entries(books)) {
          const titleMatches = book?.title
            ? (byTitle.get(normalizeTitle(book.title)) ?? [])
            : [];
          const row =
            (/^\d+$/.test(key) ? byId.get(Number(key)) : undefined) ??
            (book?.slug ? bySlug.get(book.slug) : undefined) ??
            (book?.title
              ? byTitleAuthor.get(
                  `${normalizeTitle(book.title)}|${normalizeTitle(book.author ?? "")}`,
                )
              : undefined) ??
            fuzzyByAuthor(book?.title, book?.author) ??
            (titleMatches.length === 1 ? titleMatches[0] : undefined);
          if (row) {
            fresh.set(key, {
              coverImageUrl: row.coverImageUrl,
              slug: row.slug,
              title: row.title,
              author: row.author,
            });
          }
        }
        freshByCollection.set(c.id, fresh);
      }
    }
  }

  const data = options?.summary
    ? rawCollections.map((c) => {
        let lightBooks = c.books;
        if (c.books && typeof c.books === "object") {
          lightBooks = options.withTierPreview
            ? (buildLightBooks(
                c.books as Record<string, BookLike> | null,
              ) as typeof c.books)
            : Object.keys(c.books).reduce<Record<string, { id: string }>>(
                (acc, key) => {
                  acc[key] = { id: key };
                  return acc;
                },
                {},
              );
        }
        const summary = {
          ...c,
          books: lightBooks,
          // Витрина (лендинг, списки): если свои обложки не заданы — первые 3 сверху тир-листа
          bookCovers: topTierBookCovers(c, freshByCollection.get(c.id)),
          ...(options.withTierPreview
            ? {
                topTiers: buildTierPreview(
                  c.tiers as Record<string, TierLike> | null,
                  c.tierOrder as string[] | null,
                  c.books as Record<string, BookLike> | null,
                  { freshBooks: freshByCollection.get(c.id) },
                ),
              }
            : {}),
        } as Record<string, unknown>;
        // tiers нужен только для вычисления обложек — в лёгкую проекцию он не попадает
        delete summary.tiers;
        return summary as typeof c;
      })
    : rawCollections;

  return {
    data,
    meta: {
      totalItems: total,
      itemCount: data.length,
      itemsPerPage: pageSize,
      totalPages: Math.ceil(total / pageSize),
      currentPage: page,
    },
  };
}

export async function getCollectionBySlug(slug: string) {
  return prisma.collection.findUnique({ where: { slug } });
}

export async function getCollectionById(id: number) {
  return prisma.collection.findUnique({ where: { id } });
}

/**
 * Зарегистрировать всех авторов из книг коллекции в реестре авторов.
 * Вызывается при создании/обновлении коллекции.
 */
async function registerAuthorsFromCollectionBooks(
  books: Record<string, { author?: string | null }>,
) {
  const authors = new Set<string>();
  for (const book of Object.values(books)) {
    if (book.author?.trim()) {
      authors.add(book.author.trim());
    }
  }
  await authorService.findOrCreateMany(Array.from(authors));
}

export async function createCollection(input: CreateCollectionInput) {
  const slug = slugify(input.title);

  // Регистрируем авторов из книг коллекции в реестре
  if (input.books) {
    await registerAuthorsFromCollectionBooks(input.books);
  }

  // Обложка должна быть не меньше минимума (иначе мылится на сайте)
  if (input.coverImageUrl) {
    const coverError = await validateRemoteImageDimensions(input.coverImageUrl);
    if (coverError) throw new ValidationError(coverError);
  }

  // Внешние обложки переводим на свой CDN (WebP через image-proxy),
  // чтобы не зависеть от чужих CDN (Amazon, LiveLib, Google и т.д.)
  const [coverImageUrl, bookCovers, books] = await Promise.all([
    input.coverImageUrl
      ? migrateUrlToCdn(input.coverImageUrl)
      : Promise.resolve(""),
    input.bookCovers?.length
      ? migrateUrlsArray(input.bookCovers)
      : Promise.resolve([]),
    input.books ? migrateBookCovers(input.books) : Promise.resolve(undefined),
  ]);

  const created = await prisma.collection.create({
    data: {
      slug,
      title: input.title,
      type: input.type,
      content: input.content || null,
      excerpt: input.excerpt || null,
      categoryId: input.categoryId || null,
      coverImageUrl,
      bookCovers,
      tags: input.tags || [],
      isPublished: input.isPublished ?? false,
      isFeatured: input.isFeatured ?? false,
      order: input.order ?? 0,
      accentColor: input.accentColor || null,
      theme: input.theme || null,
      editorialNote: input.editorialNote || null,
      tiers: toJsonValue(input.tiers),
      tierOrder: input.tierOrder || [],
      books: toJsonValue(books),
      unrankedBookIds: input.unrankedBookIds || [],
    },
  });

  // Рантайм-синхронизация карточек с каталогом (Фаза 2.2, seobook.md)
  if (input.books) {
    await syncCatalogCards("collection", created.id, input.books);
  }

  return created;
}

export async function updateCollection(
  id: number,
  input: UpdateCollectionInput,
) {
  const data: Prisma.CollectionUpdateInput = {};
  let oldCover: string | undefined;

  // Внешние обложки переводим на свой CDN (WebP через image-proxy)
  if (input.coverImageUrl !== undefined) {
    // Проверяем только при смене URL — старые записи с мелкой обложкой
    // можно редактировать без замены картинки
    const current = await prisma.collection.findUnique({
      where: { id },
      select: { coverImageUrl: true },
    });
    oldCover = current?.coverImageUrl ?? undefined;
    if (input.coverImageUrl.trim() !== (current?.coverImageUrl ?? "")) {
      const coverError = await validateRemoteImageDimensions(
        input.coverImageUrl || "",
      );
      if (coverError) throw new ValidationError(coverError);
    }
    data.coverImageUrl = await migrateUrlToCdn(input.coverImageUrl || "");
  }
  if (input.bookCovers !== undefined) {
    data.bookCovers = await migrateUrlsArray(input.bookCovers);
  }
  if (input.books !== undefined) {
    const books = await migrateBookCovers(input.books);
    data.books = toJsonValue(books);
    // Регистрируем авторов из книг коллекции в реестре
    await registerAuthorsFromCollectionBooks(books);
  }

  if (input.title !== undefined) data.title = input.title;
  if (input.type !== undefined) data.type = input.type;
  if (input.content !== undefined) data.content = input.content || null;
  if (input.excerpt !== undefined) data.excerpt = input.excerpt || null;
  if (input.categoryId !== undefined)
    data.categoryId = input.categoryId || null;
  if (input.tags !== undefined) data.tags = input.tags;
  if (input.isPublished !== undefined) data.isPublished = input.isPublished;
  if (input.isFeatured !== undefined) data.isFeatured = input.isFeatured;
  if (input.order !== undefined) data.order = input.order;
  if (input.accentColor !== undefined)
    data.accentColor = input.accentColor || null;
  if (input.theme !== undefined) data.theme = input.theme || null;
  if (input.editorialNote !== undefined)
    data.editorialNote = input.editorialNote || null;
  if (input.tiers !== undefined) data.tiers = toJsonValue(input.tiers);
  if (input.tierOrder !== undefined) data.tierOrder = input.tierOrder;
  if (input.unrankedBookIds !== undefined)
    data.unrankedBookIds = input.unrankedBookIds;

  const updated = await prisma.collection.update({
    where: { id },
    data,
  });

  // Старая обложка осиротела (если она была нашей) — чистим
  if (data.coverImageUrl !== undefined) {
    await deleteIfOrphaned(oldCover);
  }

  // Рантайм-синхронизация карточек с каталогом (Фаза 2.2, seobook.md)
  if (input.books !== undefined) {
    await syncCatalogCards("collection", id, input.books);
  }

  return updated;
}

export async function getCollectionBySlugAdmin(slug: string) {
  return prisma.collection.findUnique({ where: { slug } });
}

/**
 * Получить список категорий с количеством опубликованных коллекций.
 */
export async function getCategoryStats(): Promise<
  { categoryId: string; count: number }[]
> {
  const result = await prisma.collection.groupBy({
    by: ["categoryId"],
    where: {
      isPublished: true,
      categoryId: { not: null },
    },
    _count: { categoryId: true },
    orderBy: { _count: { categoryId: "desc" } },
  });
  return result
    .filter((r) => r.categoryId)
    .map((r) => ({
      categoryId: r.categoryId!,
      count: r._count.categoryId,
    }));
}

/**
 * Получить все уникальные теги из опубликованных коллекций.
 */
export async function getAllTags(): Promise<string[]> {
  const collections = await prisma.collection.findMany({
    where: { isPublished: true },
    select: { tags: true },
  });
  const tagSet = new Set<string>();
  for (const c of collections) {
    for (const tag of c.tags) {
      if (tag.trim()) tagSet.add(tag.trim().toLowerCase());
    }
  }
  return Array.from(tagSet).sort();
}

export async function deleteCollection(id: number) {
  const collection = await prisma.collection.findUnique({
    where: { id },
    select: { coverImageUrl: true },
  });
  await prisma.collection.delete({ where: { id } });
  // Обложка удалённой коллекции осиротела (если она была нашей) — чистим
  await deleteIfOrphaned(collection?.coverImageUrl);
}

interface ParsedBook {
  title: string;
  author: string;
  coverImageUrl: string;
}

/** Максимальное время на один запрос к Open Library */
const OPENLIB_TIMEOUT = 3_000;
/** Максимальное время на один запрос к Google Books */
const GOOGLE_TIMEOUT = 4_000;

async function fetchBookCover(
  title: string,
  author: string,
  overallRemaining?: number,
): Promise<string> {
  // Общий сигнал — если передан remaining, ограничиваем им все вложенные запросы
  const overallSignal = overallRemaining
    ? AbortSignal.timeout(overallRemaining)
    : undefined;

  // === Попытка 1: Open Library (быстро, часто находит англоязычные книги) ===
  try {
    const query = encodeURIComponent(`${title} ${author}`.trim());
    const resp = await fetch(
      `https://openlibrary.org/search.json?q=${query}&limit=5`,
      { signal: overallSignal ?? AbortSignal.timeout(OPENLIB_TIMEOUT) },
    );
    if (resp.ok) {
      const data = (await resp.json()) as {
        docs?: Array<{ cover_i?: number }>;
      };
      if (data.docs?.length) {
        const withCover = data.docs.find((d) => d.cover_i);
        if (withCover?.cover_i) {
          return `https://covers.openlibrary.org/b/id/${withCover.cover_i}-M.jpg`;
        }
      }
    }
  } catch {
    // fallback
  }

  // === Попытка 2: Google Books API ===
  const gbKey = config.GOOGLE_BOOKS_API_KEY;
  if (!gbKey) return "";

  const pickCover = (
    items: Array<{ volumeInfo?: { imageLinks?: Record<string, string> } }>,
  ): string => {
    for (const item of items) {
      const links = item.volumeInfo?.imageLinks;
      if (!links) continue;
      const url = links.large || links.medium || links.thumbnail;
      if (url) {
        const httpsUrl = url
          .replace("http:", "https:")
          .replace("&edge=curl", "");
        // Миниатюра Google (zoom=1) — 128px; просим максимальный рендер
        return upgradeGoogleCoverUrl(httpsUrl) ?? httpsUrl;
      }
    }
    return "";
  };

  const googleFetch = async (q: string): Promise<string> => {
    try {
      const resp = await fetch(
        `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&key=${gbKey}&maxResults=5`,
        { signal: overallSignal ?? AbortSignal.timeout(GOOGLE_TIMEOUT) },
      );
      if (!resp.ok) return "";
      const d = (await resp.json()) as {
        items?: Array<{ volumeInfo?: { imageLinks?: Record<string, string> } }>;
      };
      return d.items?.length ? pickCover(d.items) : "";
    } catch {
      return "";
    }
  };

  // 2a: точный поиск title + author
  const authorPart = author ? ` inauthor:${author}` : "";
  let cover = await googleFetch(`intitle:${title}${authorPart}`);
  if (cover) return cover;

  // 2b: широкий поиск — только title
  cover = await googleFetch(`intitle:${title}`);
  if (cover) return cover;

  // 2c: совсем широкий — title + author без префиксов
  if (author) {
    cover = await googleFetch(`${title} ${author}`);
  }

  return cover;
}

export async function fetchCoversForBooks(
  books: { title: string; author: string }[],
): Promise<ParsedBook[]> {
  const OVERALL_TIMEOUT = 120_000; // 2 минуты на весь запрос
  const deadline = Date.now() + OVERALL_TIMEOUT;

  const results: ParsedBook[] = [];
  const concurrency = 5;
  for (let i = 0; i < books.length; i += concurrency) {
    // Если общий таймаут истёк — возвращаем что нашли
    if (Date.now() >= deadline) break;

    const batch = books.slice(i, i + concurrency);
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;

    const covers = await Promise.allSettled(
      batch.map((b) => fetchBookCover(b.title, b.author, remaining)),
    );
    covers.forEach((result, j) => {
      const book = batch[j]!;
      results.push({
        title: book.title,
        author: book.author,
        coverImageUrl: result.status === "fulfilled" ? result.value : "",
      });
    });
  }
  return results;
}

const NOISE_WORDS = new Set([
  "подписка",
  "войти",
  "регистрация",
  "реклама",
  "контакты",
  "новости",
  "главная",
  "меню",
  "поиск",
  "назад",
  "вперёд",
  "страница",
  "сайт",
  "перейти",
  "читать далее",
  "подробнее",
  "загрузка",
  "комментарий",
  "лайвлиб",
  "сотрудничество",
  "поддержка",
  "livelib",
  "bookstrata",
  "оцените",
  "поделиться",
  "сохранить",
  "отзывы",
  "рецензии",
  "цитаты",
  "избранное",
  "прочитано",
  "хочет прочитать",
  "читает",
  "добавить",
  "редактировать",
  "удалить",
  "пожаловаться",
  "закрыть",
  "отмена",
  "продолжить",
  "сообщить",
  "настройки",
  "помощь",
  "правила",
  "конфиденциальность",
  "пользовательское соглашение",
  "cookies",
  "подпишитесь",
  "истории",
  "лайфхаки",
  "авторы",
  "издательства",
  "персонажи",
  "премии",
  "блоги",
  "рекомендации",
  "бесплатные книги",
  "рейтинги",
  "жанры",
  "лента",
  "мероприятия",
  "игры",
  "конкурсы",
  "книгообмен",
  "раздачи",
  "книжный вызов",
  // Wikipedia & wiki noise
  "править",
  "править код",
  "править вики-текст",
  "примечания",
  "ссылки",
  "литература",
  "источники",
  "смотреть также",
  "см. также",
  "сноски",
  "содержание",
  "оглавление",
  "навигация",
  "инструменты",
  "действия",
  "ещё",
  "поиск в википедии",
  "википедия",
  "статья",
  "обсуждение",
  "вклад",
  "создать учётную запись",
  "войти в систему",
]);

const NAV_PATTERNS = [
  /^(что почитать|рейтинг|топ|лучшие|список|рекомендации|подборк|новинки|обзор)/iu,
  /(перейти|читать|купить|скачать) (на сайт|в магазин|бесплатно|полностью)/iu,
  /^\d+ книг/iu,
  /загрузк|комментари|отзыв|рецензи/i,
  /^(введение|заключение|примечание|ссылки|источники|содержание|оглавление)/iu,
  /^(см\.? также|смотри также|приложение|сноски|литература)/iu,
  /^\d+\.\s*↑/, // Wikipedia reference links
  /^править(\s+код|\s+вики-текст)?$/i,
  /^(статья|обсуждение|чтение|просмотр|вклад|действия|ещё|навигация|инструменты)/iu,
  /списки:книги/i,
];

interface ScoredCandidate {
  text: string;
  score: number;
  /** Если true — не пытаться искать пару "название — автор" */
  noPair?: boolean;
  pairedAuthor?: string;
}

function isNoise(text: string): boolean {
  const lower = text.toLowerCase().trim();
  if (lower.length < 4 || lower.length > 300) return true;
  if (NOISE_WORDS.has(lower)) return true;
  for (const pat of NAV_PATTERNS) if (pat.test(lower)) return true;
  // Если строка не содержит букв — шум
  if (!/[a-zа-яё]/iu.test(lower)) return true;
  return false;
}

export async function parseBooksFromUrl(url: string): Promise<ParsedBook[]> {
  const cheerio = await import("cheerio");

  // SSRF-гвард: DNS-resolve против private IP (localhost/metadata),
  // запрет редиректов, лимит тела — единый safeFetch (бэкенд может
  // ходить в свою же внутреннюю сеть, если URL придёт от компрометированного админа)
  const { buffer: htmlBuffer } = await safeFetchToBuffer(url, {
    allowHttp: true,
    timeoutMs: 15_000,
    maxBytes: 5 * 1024 * 1024, // HTML-странице достаточно 5MB
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml",
    },
  }).catch((fetchError: unknown) => {
    throw new Error(
      `Не удалось загрузить страницу: ${fetchError instanceof Error ? fetchError.message : "таймаут или сетевой сбой"}`,
    );
  });

  const html = htmlBuffer.toString("utf-8");

  // Проверяем, что HTML похож на человеческую страницу
  if (html.length < 500) {
    console.error(`[ParseURL] HTML too short: ${html.length} bytes for ${url}`);
    throw new Error(
      "Страница пустая или защищена от парсинга (Cloudflare, JS-рендеринг). Попробуйте другой источник.",
    );
  }

  let $: ReturnType<typeof cheerio.load>;
  try {
    $ = cheerio.load(html);
  } catch {
    throw new Error("Не удалось обработать HTML страницы");
  }

  // Удаляем заведомый мусор
  $(
    "script, style, nav, header, footer, aside, iframe, noscript, svg, form, button, input, select, textarea",
  ).remove();
  $(
    ':not(html):not(body)[class*="menu"], :not(html):not(body).sidebar, :not(html):not(body)[class*="sidebar"], :not(html):not(body)[class*="footer"], :not(html):not(body)[class*="comment"], :not(html):not(body)[class*="banner"], :not(html):not(body)[class*="advert"], :not(html):not(body)[class*="header__"], :not(html):not(body)[class*="site-header"], :not(html):not(body)[class*="page-header"], :not(html):not(body)[class*="main-header"]',
  ).remove();

  const candidates: ScoredCandidate[] = [];

  // === Стратегия 1: контентная область — все ссылки ===
  const $content = $(
    "#mw-content-text, .mw-parser-output, #bodyContent, main, article, .content, .post-content, .entry-content",
  ).first();
  if ($content.length > 0) {
    $content.find("a[href]").each((_, el) => {
      const $a = $(el);
      const href = $a.attr("href") || "";
      const text = $a.text().trim();
      if (href.startsWith("#") || href.startsWith("javascript:")) return;
      if (text.length < 4 || text.length > 120) return;
      if (isNoise(text)) return;
      if (/^\d+$/.test(text)) return;
      candidates.push({ text, score: 1 });
    });
  }

  // === Стратегия 2: OL/LI с ссылками ===
  $("ol li, ul li").each((_, el) => {
    const $li = $(el);
    const links = $li.find("a");
    if (links.length === 0 && $li.find("img").length === 0) return;
    const text = $li.text().trim();
    if (isNoise(text)) return;
    const score = links.length * 3 + ($li.find("img").length > 0 ? 2 : 0);
    candidates.push({ text, score });
  });

  // === Стратегия 3: параграфы с " — " ===
  $("p").each((_, el) => {
    const text = $(el).text().trim();
    if (isNoise(text)) return;
    if (/[—–-]/.test(text) && text.length < 200) {
      candidates.push({ text, score: 2 });
    }
  });

  // === Стратегия 4: ссылки на книги с картинками (<img alt="Название" inside <a href="/book/show/...">) ===
  // Goodreads, Livelib и другие сайты с карточками книг
  $('a[href*="/book/show/"], a[href*="/book/"], a[href*="book"]').each(
    (_, el) => {
      const $a = $(el);
      const $img = $a.find("img[alt]").first();
      const altText = $img.attr("alt")?.trim();
      if (!altText || altText.length < 3 || altText.length > 150) return;
      if (isNoise(altText)) return;
      if (/^\d+$/.test(altText)) return;
      // Пропускаем, если текст ссылки уже есть (не дублировать со стратегией 1)
      const linkText = $a.text().trim();
      if (linkText.length >= 4 && linkText === altText) return;
      // Высокий скор — картинка + ссылка на книгу = почти наверняка книга
      candidates.push({ text: altText, score: 5, noPair: true });
    },
  );

  // === Стратегия 5: карточки товаров (Читай-город и др.) ===
  // Структура: <div class="article-product-card ..."> с автором и названием в дочерних элементах
  // Селектор: класс содержит "article-product-card" НО не содержит "__" (только внешние контейнеры)
  $('div[class*="article-product-card"]')
    .filter((_, el) => {
      const cls = $(el).attr("class") || "";
      return !cls.includes("__");
    })
    .each((_, el) => {
      const $card = $(el);
      const $titleEl = $card
        .find(
          '.article-product-card__title, [class*="product-card"] [class*="title"]',
        )
        .first();
      const $authorEl = $card
        .find(
          '.article-product-card__author, [class*="product-card"] [class*="author"]',
        )
        .first();
      const $img = $card.find("img[alt]").first();

      const title = $titleEl.text().trim() || $img.attr("alt")?.trim() || "";
      const author = $authorEl.text().trim() || "";

      if (!title || title.length < 3 || title.length > 150) return;
      if (isNoise(title)) return;
      if (/^\d+$/.test(title)) return;

      candidates.push({
        text: title,
        score: 5,
        noPair: true,
        pairedAuthor: author,
      });
    });

  // === Делим на пары (название → автор) ===
  const pairs: { title: string; author: string }[] = [];
  const noPairItems: { title: string; author: string }[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const cur = candidates[i]!;
    // noPair идут напрямую в результат (с автором, если известен)
    if (cur.noPair) {
      noPairItems.push({ title: cur.text, author: cur.pairedAuthor || "" });
      continue;
    }
    const next = candidates[i + 1];
    // Текущая строка похожа на автора (ФИО)?
    const curIsAuthor =
      /^[A-ZА-Я][a-zа-яё]+\s+[A-ZА-Я][a-zа-яё]+/.test(cur.text) &&
      cur.text.length < 50;

    if (
      next &&
      !next.noPair &&
      curIsAuthor &&
      cur.text.length > 3 &&
      !/[—–-]/.test(cur.text)
    ) {
      // cur — автор, next — название книги
      pairs.push({ title: next.text, author: cur.text });
      i++;
    } else if (
      next &&
      !next.noPair &&
      /^[A-ZА-Я][a-zа-яё]+\s+[A-ZА-Я][a-zа-яё]+/.test(next.text) &&
      next.text.length < 50 &&
      cur.text.length > 3 &&
      !/[—–-]/.test(cur.text) &&
      !curIsAuthor
    ) {
      // cur — название, next — автор
      pairs.push({ title: cur.text, author: next.text });
      i++;
    }
  }

  // Если у нас есть надёжные книги из карточек (noPair) — используем их как основной источник
  // Иначе — пары или одиночные
  const useImgCards = noPairItems.length >= 3;
  const regularItems = useImgCards
    ? []
    : pairs.length >= 3
      ? pairs
      : candidates
          .filter((c) => !c.noPair)
          .map((c) => ({ title: c.text, author: "" }));
  const rawItems = useImgCards
    ? noPairItems
    : [...regularItems, ...noPairItems];

  // === Финальная обработка ===
  const seen = new Set<string>();
  const books: ParsedBook[] = [];

  for (const item of rawItems) {
    if (books.length >= 100) break;

    let title = item.title;
    let author = item.author;

    // Если автор не найден — пробуем вытащить из "Название — Автор"
    if (!author) {
      const m = title.match(/^[«"“]?(.+?)[»"”]?\s*[—–\-—‑]\s*(.+)$/);
      if (m?.[1] && m[2]) {
        const maybeAuthor = m[2].trim();
        if (maybeAuthor.length < 50 && !/\d/.test(maybeAuthor)) {
          title = m[1].trim();
          author = maybeAuthor;
        }
      }
    }

    // Обратный порядок: "Автор. Название"
    if (!author) {
      const m = title.match(
        /^([A-ZА-Я][a-zа-яё]+\s+[A-ZА-Я][a-zа-яё]+)\.\s+(.+)$/,
      );
      if (m?.[1] && m[2]) {
        author = m[1].trim();
        title = m[2].trim();
      }
    }

    // Финальная чистка
    title = title
      .replace(/\s+/g, " ")
      .replace(/["«»„“”“\u00AB\u00BB]/g, "")
      .trim();
    title = title.replace(/^\d+[.)]\s*/, "").trim();
    // Убираем ценники: "379 ₽ 462 ₽-18%" → ""
    title = title
      .replace(/\d+\s*[₽$€]\s*(\d+\s*[₽$€])?(\s*[-+]\d+%)?/g, "")
      .trim();
    // Убираем тип обложки: "Мягкая обложка", "Твердый переплет"
    title = title
      .replace(/\b(Мягкая|Твердый|Твёрдый)\s+обложк[аи]\b/gi, "")
      .trim();
    // Убираем "(илл. ...)", "(ил. ...)" и "[англ.]" и "(#N)"
    title = title.replace(/\([^)]*илл?[^)]*\)/gi, "").trim();
    title = title.replace(/\[[^\]]*\]/g, "").trim();
    title = title.replace(/\(#\d+\)/g, "").trim();
    // Убираем "комплект из N книг", "в подарочном оформлении"
    title = title.replace(/\(?комплект\s+из\s+\d+[^)]*\)?/gi, "").trim();
    title = title.replace(/\(?в\s+подарочном\s+оформлении\)?/gi, "").trim();
    // Убираем "подарочная трилогия", "подарочное издание", "формат клатчбук" и т.п.
    title = title
      .replace(
        /\([^)]*(?:подарочн|формат|эксклюзивн|мини|клатчбук|ночное|подарочное\s+оформление|подарочная)[^)]*\)/gi,
        "",
      )
      .trim();
    title = title
      .replace(
        /\(?подарочн[а-я]+\s+(?:издание|трилоги[ию]|оформление)\)?/gi,
        "",
      )
      .trim();
    // Убираем "Том N", "Вып. N"
    title = title.replace(/\b[Тт]ом\s+\d+/g, "").trim();
    title = title.replace(/\b[Вв]ып\.?\s*\d+/g, "").trim();
    // Убираем переплёт/обложку в конце строки
    title = title
      .replace(/(Мягкая|Твердый|Твёрдый)\s+(обложк[аи]|переплет[а-я]*)$/gi, "")
      .trim();
    title = title
      .replace(
        /\s+(Мягкая|Твердый|Твёрдый)\s+(обложк[аи]|переплет[а-я]*)$/gi,
        "",
      )
      .trim();
    // Убираем лишние пробелы
    title = title.replace(/\s{2,}/g, " ").trim();
    author = author.replace(/\s+/g, " ").trim();

    const key = `${title}|${author}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    if (title.length >= 2 && !isNoise(title)) {
      books.push({ title, author, coverImageUrl: "" });
    }
  }

  return books;
}

export async function togglePublish(id: number) {
  const collection = await prisma.collection.findUnique({ where: { id } });
  if (!collection) throw new NotFoundError("Collection not found");

  return prisma.collection.update({
    where: { id },
    data: { isPublished: !collection.isPublished },
  });
}

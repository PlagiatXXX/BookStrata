// backend/src/modules/authors/authors.service.ts
import { ConflictError, ValidationError } from "../../lib/errors.js";
import { createLogger } from "../../lib/logger.js";
import { slugify } from "../../utils/slugify.js";
import type { Prisma } from "@prisma/client";
import type { AuthorBookDto, AuthorPageData } from "./authors.schema.js";

const logger = createLogger("Authors", { color: "cyan" });

export interface AuthorResult {
  id: number;
  name: string;
  slug: string | null;
  bookCount: number;
  /** Фото из админки (карточки на /authors); null — если не заполнено */
  heroImageUrl: string | null;
}

/** Минимум оценок книги для попадания в топ/худшие на странице автора */
export const MIN_RATINGS = 5;

/** Максимум авто-фактов об адаптациях (из лонгридов книг) на странице автора */
export const MAX_ADAPTATION_FACTS = 8;

export type { AuthorBookDto, AuthorPageData };

type AuthorAdaptation = AuthorPageData["adaptations"][number];

/**
 * Нормализация имени автора для устойчивого сопоставления дублей
 * (ё→е, лишние пробелы и пробелы после точек в инициалах: «Б. К.» == «Б.К.»).
 */
export function normalizeAuthorName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/ё/g, "е")
    .replace(/\.\s+/g, ".")
    .replace(/\s+/g, " ");
}

/**
 * Эвристика: похоже ли имя на название книги, а не на автора.
 */
export function looksLikeBookTitle(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return false;
  // Кавычки-ёлочки — почти всегда книжное название
  if (/[«»]/.test(trimmed)) return true;
  // Слишком длинное — не автор (максимум ~100 символов на длинное имя)
  if (trimmed.length > 100) return true;
  // Содержит перенос строки
  if (/\n/.test(trimmed)) return true;
  return false;
}

type BookWithCount = {
  id: number; title: string; slug: string | null; coverImageUrl: string;
  publishedYear: number | null; genre: string | null; rating: number | null;
  isbn: string | null; description: string | null;
  _count: { ratings: number };
};

function toBookDto(b: BookWithCount): AuthorBookDto {
  return {
    id: b.id, title: b.title, slug: b.slug, coverImageUrl: b.coverImageUrl,
    publishedYear: b.publishedYear, genre: b.genre, rating: b.rating,
    ratingsCount: b._count.ratings, isbn: b.isbn, description: b.description,
  };
}

/** Блок лонгрида «Погружение в контекст»: { icon, title, text } */
type ContextChainBlock = { icon?: unknown; title?: unknown; text?: unknown };

/**
 * Иконки лонгрида, которые на странице автора становятся адаптациями:
 * movie → «Фильм», theater_comedy → «Театр» (блок «Кино & Театр»).
 */
const ADAPTATION_KIND_BY_ICON: Record<string, AuthorAdaptation["kind"]> = {
  movie: "film",
  theater_comedy: "theatre",
};

/** Валидный блок contextChain с фактом об адаптации */
type AdaptationFactBlock = { icon: string; title: string; text: string };

function adaptationFactKind(value: unknown): AuthorAdaptation["kind"] | null {
  if (!value || typeof value !== "object") return null;
  const block = value as ContextChainBlock;
  if (typeof block.icon !== "string") return null;
  const kind = ADAPTATION_KIND_BY_ICON[block.icon];
  if (!kind) return null;
  if (typeof block.title !== "string" || block.title.trim() === "") return null;
  if (typeof block.text !== "string" || block.text.trim() === "") return null;
  return kind;
}

/**
 * Собирает факты об адаптациях из лонгридов (contextChain) книг автора.
 * Порядок: новые книги первыми (null-год в конец), внутри книги — порядок блоков.
 * Битые элементы JSON пропускаются, страница не падает.
 */
function collectAdaptationFacts(
  books: Array<{ title: string; slug: string | null; publishedYear: number | null; contextChain: unknown }>,
): AuthorAdaptation[] {
  const ordered = [...books].sort(
    (a, b) => (b.publishedYear ?? Number.NEGATIVE_INFINITY) - (a.publishedYear ?? Number.NEGATIVE_INFINITY),
  );

  const facts: AuthorAdaptation[] = [];
  for (const book of ordered) {
    if (!Array.isArray(book.contextChain)) continue;
    for (const block of book.contextChain) {
      const kind = adaptationFactKind(block);
      if (!kind) continue;
      const { title, text } = block as AdaptationFactBlock;
      facts.push({
        kind,
        title: title.trim(),
        description: text,
        meta: book.title,
        url: book.slug ? `/books/${book.slug}` : null,
      });
      if (facts.length >= MAX_ADAPTATION_FACTS) return facts;
    }
  }
  return facts;
}


export function createAuthorService(prisma: Prisma.TransactionClient) {
  /**
   * Найти автора по точному имени (case-insensitive), затем fallback по
   * нормализованному имени (ё→е, пробелы в инициалах).
   */
  const findByName = async (name: string, options?: { requireUnique: boolean }): Promise<AuthorResult | null> => {
    const trimmed = name.trim();
    if (!trimmed) return null;

    // Для привязки из паспорта нужно исключить совпадения и в других написаниях.
    const exact = options?.requireUnique ? null : await prisma.author.findFirst({
      where: {
        name: { equals: trimmed, mode: "insensitive" },
      },
      include: {
        _count: { select: { books: true } },
      },
    });

    if (exact) {
      return {
        id: exact.id,
        name: exact.name,
        slug: exact.slug,
        bookCount: exact._count?.books ?? 0,
        heroImageUrl: exact.heroImageUrl ?? null,
      };
    }

    const normTarget = normalizeAuthorName(trimmed);
    const candidates =
      typeof prisma.author?.findMany === "function"
        ? ((await prisma.author.findMany({
            select: { id: true, name: true },
          })) ?? [])
        : [];
    const matches = candidates.filter((a) => normalizeAuthorName(a.name) === normTarget);
    if (options?.requireUnique && matches.length > 1) {
      throw new ConflictError('Найдено несколько авторов. Выберите автора в разделе «Сопоставление с каталогом».');
    }
    const [matched] = matches;
    if (!matched) return null;

    const author = await prisma.author.findUnique({
      where: { id: matched.id },
      include: { _count: { select: { books: true } } },
    });
    if (!author) return null;

    return {
      id: author.id,
      name: author.name,
      slug: author.slug,
      bookCount: author._count?.books ?? 0,
      heroImageUrl: author.heroImageUrl ?? null,
    };
  };

  /**
   * Найти или создать автора.
   * Если автор с таким именем уже существует (case-insensitive) — возвращаем его.
   * Если нет — создаём нового с транслитерированным slug.
   */
  const findOrCreate = async (name: string, options?: { requireUnique: boolean }): Promise<AuthorResult> => {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new ValidationError("Author name cannot be empty");
    }

    // Пробуем найти существующего
    const existing = await findByName(trimmed, options);
    if (existing) {
      logger.debug(`Found existing author: "${trimmed}" (id=${existing.id})`);
      return existing;
    }

    // Создаём нового
    const baseSlug = slugify(trimmed);

    // Проверяем уникальность slug
    let slug = baseSlug;
    let counter = 1;
    while (await prisma.author.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${counter}`;
      counter++;
    }

    const author = await prisma.author.create({
      data: {
        name: trimmed,
        slug,
      },
    });

    logger.info(`Created new author: "${trimmed}" (slug=${slug}, id=${author.id})`);

    return {
      id: author.id,
      name: author.name,
      slug: author.slug,
      bookCount: 0,
      heroImageUrl: author.heroImageUrl ?? null,
    };
  };

  /**
   * Найти или создать несколько авторов за один batch-запрос.
   * Для уже существующих — один findMany, для остальных — создание по одному.
   * Возвращает Map<оригинальное_имя, AuthorResult>.
   */
  const findOrCreateMany = async (names: string[]): Promise<Map<string, AuthorResult>> => {
    const uniqueNames = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
    if (uniqueNames.length === 0) return new Map();

    // Загружаем существующих авторов (без insensitive mode в in-условии)
    const existing =
      (await prisma.author.findMany({
        where: { name: { in: uniqueNames } },
        include: { _count: { select: { books: true } } },
      })) ?? [];

    // Строим lookup: normalizeAuthorName → AuthorResult (существующие)
    const existingMap = new Map<string, AuthorResult>();
    for (const author of existing) {
      existingMap.set(normalizeAuthorName(author.name), {
        id: author.id,
        name: author.name,
        slug: author.slug,
        bookCount: author._count?.books ?? 0,
        heroImageUrl: author.heroImageUrl ?? null,
      });
    }

    const result = new Map<string, AuthorResult>();

    for (const name of uniqueNames) {
      const found = existingMap.get(normalizeAuthorName(name));
      if (found) {
        result.set(name, found);
      } else {
        // Создаём по одному — обычно их 0–3
        const created = await findOrCreate(name);
        result.set(name, created);
      }
    }

    return result;
  };

  /**
   * Поиск авторов по подстроке (для автодополнения)
   */
  const search = async (query: string, limit = 10): Promise<AuthorResult[]> => {
    if (!query || query.trim().length < 1) {
      return [];
    }

    const authors = await prisma.author.findMany({
      where: {
        name: { contains: query.trim(), mode: "insensitive" },
      },
      include: {
        _count: { select: { books: true } },
      },
      orderBy: { name: "asc" },
      take: limit,
    });

    return authors
      .filter((a) => !looksLikeBookTitle(a.name))
      .map((a) => ({
        id: a.id,
        name: a.name,
        slug: a.slug,
        bookCount: a._count.books,
        heroImageUrl: a.heroImageUrl ?? null,
      }));
  };

  /**
   * Данные страницы автора /authors/:slug.
   * Возвращает null, только если автор не найден.
   * seoDescription опционален (пустая строка, если не заполнен) —
   * страница публикуется по ручному контенту, а не по SEO-полю.
   */
  const getBySlug = async (slug: string): Promise<AuthorPageData | null> => {
    const author = await prisma.author.findUnique({
      where: { slug },
      include: {
        books: {
          where: { status: "published", userId: null },
          include: { _count: { select: { ratings: true } } },
        },
        stats: { orderBy: { order: "asc" as const } },
        showcase: {
          orderBy: { order: "asc" as const },
          include: { book: { include: { _count: { select: { ratings: true } } } } },
        },
        adaptations: { orderBy: { order: "asc" as const } },
        pressQuotes: { orderBy: { order: "asc" as const } },
      },
    });

    if (!author) return null;

    const books: AuthorBookDto[] = author.books
      .map(toBookDto)
      .sort((a, b) => {
        // Хронология: null (без года) — в конец
        const ay = a.publishedYear ?? Number.POSITIVE_INFINITY;
        const by = b.publishedYear ?? Number.POSITIVE_INFINITY;
        if (ay !== by) return ay - by;
        return a.title.localeCompare(b.title, "ru");
      });

    const ratedValues = books
      .map((b) => b.rating)
      .filter((r): r is number => r !== null);
    const avgRating = ratedValues.length
      ? Math.round((ratedValues.reduce((s, r) => s + r, 0) / ratedValues.length) * 10) / 10
      : null;

    const rated = books.filter((b) => b.rating !== null && b.ratingsCount >= MIN_RATINGS);
    const topBooks = [...rated]
      .sort((a, b) => (b.rating as number) - (a.rating as number))
      .slice(0, 5);
    const bottomBooks = [...rated]
      .sort((a, b) => (a.rating as number) - (b.rating as number))
      .slice(0, 5);

    const placements = await prisma.bookPlacement.findMany({
      where: {
        book: { authorId: author.id, userId: null, status: "published" },
        tierList: { isPublic: true },
      },
      select: {
        tierListId: true,
        tierList: {
          select: {
            id: true, slug: true, title: true,
            user: { select: { id: true, username: true } },
          },
        },
      },
      distinct: ["tierListId"],
      orderBy: { tierListId: "asc" },
      take: 6,
    });
    const tierLists = placements.map((p) => ({
      id: p.tierList.id,
      slug: p.tierList.slug,
      title: p.tierList.title,
      userId: p.tierList.user.id,
      username: p.tierList.user.username,
    }));

    return {
      author: {
        id: author.id,
        name: author.name,
        // findUnique по slug → slug не null (TS не выводит)
        slug: author.slug as string,
        seoDescription: author.seoDescription ?? "",
        bookCount: books.length,
        avgRating,
        heroImageUrl: author.heroImageUrl ?? null,
        badge: author.badge ?? null,
        motto: author.motto ?? null,
        manifestoQuote: author.manifestoQuote ?? null,
        manifestoAuthor: author.manifestoAuthor ?? null,
        manifestoRole: author.manifestoRole ?? null,
        aboutText: author.aboutText ?? null,
      },
      books,
      topBooks,
      bottomBooks,
      tierLists,
      stats: (author.stats ?? []).map((s) => ({ value: s.value, label: s.label })),
      showcase: (author.showcase ?? []).map((s) => ({
        book: toBookDto(s.book),
        pullQuote: s.pullQuote,
      })),
      adaptations: [
        ...(author.adaptations ?? []).map((a) => ({
          kind: a.kind, title: a.title, meta: a.meta, description: a.description, url: a.url,
        })),
        // Авто-факты об адаптациях из лонгридов книг — после ручных
        ...collectAdaptationFacts(author.books),
      ],
      pressQuotes: (author.pressQuotes ?? []).map((q) => ({
        quote: q.quote, source: q.source, sourceRole: q.sourceRole,
      })),
    };
  };

  /**
   * Список всех авторов для страницы «Все авторы» /authors.
   * Только авторы с опубликованными каталоговыми книгами (как на странице
   * автора), мусорные записи (названия книг) отфильтровываются, по алфавиту.
   */
  const list = async (opts?: {
    sort?: "name" | "popular";
    limit?: number;
  }): Promise<AuthorResult[]> => {
    const authors = await prisma.author.findMany({
      where: {
        books: { some: { status: "published", userId: null } },
      },
      include: {
        _count: {
          select: { books: { where: { status: "published", userId: null } } },
        },
      },
      orderBy: { name: "asc" },
    });

    let result = authors
      .filter((a) => a._count.books > 0 && !looksLikeBookTitle(a.name))
      .map((a) => ({
        id: a.id,
        name: a.name,
        slug: a.slug,
        bookCount: a._count.books,
        heroImageUrl: a.heroImageUrl ?? null,
      }));

    // Авторы с фото (заполнено в админке) — первыми; каждая группа
    // сохраняет алфавитный порядок из findMany (orderBy name asc).
    const withPhoto = result.filter((a) => a.heroImageUrl);
    const withoutPhoto = result.filter((a) => !a.heroImageUrl);
    result = [...withPhoto, ...withoutPhoto];

    if (opts?.sort === "popular") {
      result = [...result].sort(
        (a, b) => b.bookCount - a.bookCount || a.name.localeCompare(b.name, "ru"),
      );
    }
    if (opts?.limit) {
      result = result.slice(0, opts.limit);
    }
    return result;
  };

  return {
    findByName,
    findOrCreate,
    findOrCreateMany,
    search,
    list,
    getBySlug,
  };
}

export type AuthorService = ReturnType<typeof createAuthorService>;

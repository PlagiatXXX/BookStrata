/**
 * Лёгкое превью тир-листа для карточек на /rankings.
 *
 * Строится из tiers / tierOrder / books, которые summary-маппинг
 * (collection.service.ts:250–269) УЖЕ выбрал из БД и сейчас отбрасывает.
 * Новых запросов к БД нет.
 *
 * Подключение — в summary-маппинге, ДО `delete summary.tiers`:
 *
 *   summary.topTiers = buildTierPreview(row.tiers, row.tierOrder, row.books, {
 *     getTierBookIds: (tier, tierId) => …та же логика, что в topTierBookCovers()…,
 *   });
 *   summary.books = buildLightBooks(row.books); // вместо { [key]: { id: key } }
 */

export interface TierPreviewBook {
  /** Ключ книги в коллекции (тот же, что в books: Record<key, Book>) */
  key: string;
  slug: string | null;
  title: string;
  author: string | null;
  coverImageUrl: string;
}

export interface TierPreview {
  id: string;
  /** Метка позиции тира в превью: «S», «A», … Реальные названия тиров
   *  («Идеи уровня „перепрошивка мышления“») в превью не отдаём — они
   *  не влезают в плашку карточки на /rankings. */
  title: string;
  color: string;
  /** Сколько всего книг в тире (для «+N» на карточке) */
  total: number;
  books: TierPreviewBook[];
}

export type TierLike = {
  id?: string;
  title?: string;
  color?: string;
  rank?: number;
  bookIds?: string[];
};

export type BookLike = {
  id?: string;
  slug?: string | null;
  title?: string;
  author?: string | null;
  coverImageUrl?: string | null;
};

/** Свежие данные книги из каталога (таблица Book) — перекрывают снимок коллекции */
export interface FreshBookData {
  coverImageUrl?: string | null;
  slug?: string | null;
  title?: string;
  author?: string | null;
}

export interface TierPreviewOptions {
  /**
   * Свежие данные книг из каталога по ключу книги в коллекции.
   * Снимок books в Collection устаревает (обложки image-cache, которых
   * уже нет в бакете → 403), поэтому каталог — источник правды,
   * снимок — только фолбэк для книг, которых в каталоге нет.
   */
  freshBooks?: Map<string, FreshBookData>;
  /** Сколько тиров показывать (по умолчанию 2: S и A) */
  maxTiers?: number;
  /** Сколько обложек отдавать на тир (по умолчанию 8: обычная карточка показывает 5, широкая сезонная — 8) */
  maxBooksPerTier?: number;
  /**
   * Как получить ключи книг тира в порядке отображения.
   * ВАЖНО: подставьте ту же логику, что уже используется в topTierBookCovers().
   * По умолчанию берётся tier.bookIds.
   */
  getTierBookIds?: (tier: TierLike, tierId: string) => string[];
}

const defaultGetTierBookIds = (tier: TierLike): string[] =>
  Array.isArray(tier.bookIds) ? tier.bookIds : [];

/** Позиционные метки тиров в превью (по индексу в порядке показа) */
const PREVIEW_TIER_LABELS = ["S", "A", "B", "C", "D", "E", "F"];

export function buildTierPreview(
  tiers: Record<string, TierLike> | null | undefined,
  tierOrder: string[] | null | undefined,
  books: Record<string, BookLike> | null | undefined,
  options: TierPreviewOptions = {},
): TierPreview[] {
  if (!tiers || !books) return [];

  const maxTiers = options.maxTiers ?? 2;
  const maxBooks = options.maxBooksPerTier ?? 8;
  const getIds = options.getTierBookIds ?? defaultGetTierBookIds;

  const order =
    tierOrder && tierOrder.length > 0
      ? tierOrder
      : Object.entries(tiers)
          .sort(([, a], [, b]) => (a.rank ?? 0) - (b.rank ?? 0))
          .map(([id]) => id);

  const result: TierPreview[] = [];

  for (const tierId of order) {
    if (result.length >= maxTiers) break;
    const tier = tiers[tierId];
    if (!tier) continue;

    const keys = getIds(tier, tierId).filter((key) => Boolean(books[key]));
    // Обложка: свежая из каталога приоритетнее снимка (снимок может вести
    // на отсутствующий в бакете image-cache объект → 403)
    const mergedCover = (key: string) =>
      options.freshBooks?.get(key)?.coverImageUrl || books[key]?.coverImageUrl || "";
    const withCovers = keys.filter((key) => Boolean(mergedCover(key)));
    // Пустые тиры и тиры без обложек пропускаем — показываем следующий
    if (withCovers.length === 0) continue;

    result.push({
      id: tierId,
      // Только позиционные метки S/A/B… — реальные названия тиров длинные
      // и вылазят за плашку карточки. Цвет берём у родного тира.
      title: PREVIEW_TIER_LABELS[order.indexOf(tierId)] ?? tier.title ?? "",
      color: tier.color ?? "#64748b",
      total: keys.length,
      books: withCovers.slice(0, maxBooks).map((key) => {
        const book = books[key]!;
        const fresh = options.freshBooks?.get(key);
        return {
          key,
          slug: fresh?.slug ?? book.slug ?? null,
          title: fresh?.title ?? book.title ?? "",
          author: fresh?.author ?? book.author ?? null,
          coverImageUrl: mergedCover(key),
        };
      }),
    });
  }

  return result;
}

/**
 * Лёгкая проекция books для summary: ключ + slug.
 * Slug нужен фронту, чтобы считать «на полке N из M» через slugShelf
 * (у авторизованных строковый ключ curated_… после find-or-create
 * заменяется числовым id, и сопоставление остаётся только по slug).
 */
export function buildLightBooks(
  books: Record<string, BookLike> | null | undefined,
): Record<string, { id: string; slug: string | null }> {
  const light: Record<string, { id: string; slug: string | null }> = {};
  if (!books) return light;
  for (const [key, book] of Object.entries(books)) {
    light[key] = { id: key, slug: book?.slug ?? null };
  }
  return light;
}

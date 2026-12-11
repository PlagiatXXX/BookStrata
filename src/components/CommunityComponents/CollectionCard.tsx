import { memo, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ArrowRight } from 'lucide-react';
import type { CollectionItem } from '@/types/collection';
import { proxyImageUrl } from '@/utils/imageProxy';
import { pluralize } from '@/lib/plural';
import { RetryableImage } from '@/ui/RetryableImage';

interface CollectionCardProps {
  collection: CollectionItem;
  className?: string;
  /** Первый экран: приоритетная загрузка (fetchpriority="high", loading="eager") */
  priority?: boolean;
}

const FALLBACK = '/images/placeholder.svg';

const DEFAULT_ACCENT = 'var(--accent-main)';

/** Responsive srcSet для обложек коллекций (экономит ~470 KiB) */
function buildCollectionSrcSet(coverImage: string): string {
  return [
    `${proxyImageUrl(coverImage, 400)} 400w`,
    `${proxyImageUrl(coverImage, 730)} 730w`,
    `${proxyImageUrl(coverImage)} 1200w`,
  ].join(', ');
}

export const CollectionCard = memo(({ collection, className = '', priority = false }: CollectionCardProps) => {
  // Приоритет: coverImageUrl коллекции → первая обложка книги → null
  const coverImage = collection.coverImageUrl || collection.bookCovers?.[0] || null;
  const accentColor = collection.accentColor || DEFAULT_ACCENT;

  // Реальное количество книг в коллекции
  const booksCount = useMemo(
    () => Object.keys(collection.books || {}).length,
    [collection.books],
  );

  const initial = useMemo(
    () => collection.title.charAt(0).toUpperCase(),
    [collection.title],
  );

  const srcSet = useMemo(
    () => coverImage ? buildCollectionSrcSet(coverImage) : '',
    [coverImage],
  );

  return (
    <Link
      to={`/collections/${collection.slug}`}
      className={`group relative block overflow-hidden rounded-sm transition-all duration-300 cursor-pointer min-h-50 ${className}`}
      aria-label={`Подборка: ${collection.title}`}
    >
      {/* ===== Фон: обложка или градиент ===== */}
      {coverImage ? (
        <div className="absolute inset-0">
          <RetryableImage
            alt={collection.title}
            className="h-full w-full object-cover transition-all duration-500 group-hover:scale-[1.03]"
            src={proxyImageUrl(coverImage, 730)}
            srcSet={srcSet}
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, calc(100vw - 32px)"
            fallbackSrc={FALLBACK}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : undefined}
          />
        </div>
      ) : (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{ background: `linear-gradient(135deg, ${accentColor}, ${accentColor}88)` }}
        >
          <span className="text-[6rem] font-black text-white/20 select-none font-display">
            {initial}
          </span>
        </div>
      )}

      {/* ===== Затемнение снизу для читаемости текста ===== */}
      {coverImage && (
        <div className="absolute inset-0 bg-linear-to-t from-black/60 via-black/10 to-transparent pointer-events-none z-1" />
      )}

      {/* ===== Название + мета — всегда видимо, внизу слева ===== */}
      <div className="absolute bottom-3 left-3 right-3 z-10 pointer-events-none">
        {/* Акцентная полоска — всегда видна */}
        <div
          className="w-8 h-0.5 rounded-full mb-1.5 shrink-0"
          style={{ background: accentColor }}
        />

        <h3 className="font-display text-base sm:text-lg font-bold text-white leading-tight drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
          {collection.title}
        </h3>

        {/* Описание + счётчик — всегда видно на мобильных,
            на десктопе прячется при hover (когда панель заезжает) */}
        <div className="flex items-center gap-2 mt-1 group-hover:opacity-0 transition-opacity duration-200">
          {collection.excerpt && (
            <p className="text-xs text-white/80 leading-snug line-clamp-1">
              {collection.excerpt}
            </p>
          )}
          {booksCount > 0 && (
            <div className="flex items-center gap-1 text-[11px] text-white/60 shrink-0">
              <BookOpen size={11} />
              <span>
                {booksCount}{' '}
                {pluralize(booksCount, ['книга', 'книги', 'книг'])}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ===== Боковая панель — выезжает слева при наведении ===== */}
      <div className="absolute inset-y-0 left-0 z-20 w-3/4 max-w-55
                      -translate-x-full group-hover:translate-x-0
                      transition-all duration-300 ease-out pointer-events-none">
        {/* Затемнённый фон панели */}
        <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" />

        {/* Контент панели */}
        <div className="relative h-full p-3 flex flex-col justify-center gap-2 pointer-events-auto">
          {/* Акцентная полоска сверху */}
          <div
            className="w-8 h-0.5 rounded-full shrink-0"
            style={{ background: accentColor }}
          />

          {/* Описание: реальный текст — один раз, в нижнем блоке выше.
              Здесь только декоративная CSS-копия (aria-hidden), иначе
              excerpt дублируется в DOM и в HTML пререндера. */}
          {collection.excerpt ? (
            <p
              aria-hidden="true"
              data-excerpt={collection.excerpt}
              className="text-sm text-(--ink-1) leading-snug line-clamp-6 before:content-[attr(data-excerpt)]"
            />
          ) : (
            <p
              aria-hidden="true"
              data-excerpt="Подборка книг от редакции BookStrata"
              className="text-sm text-(--ink-2) italic leading-snug before:content-[attr(data-excerpt)]"
            />
          )}

          {/* Нижняя часть: счётчик + кнопка */}
          <div className="flex items-center justify-between gap-2 mt-auto pt-1.5">
            {booksCount > 0 && (
              <div className="flex items-center gap-1.5 text-[11px] text-(--ink-2)/70">
                <BookOpen size={11} />
                <span
                  aria-hidden="true"
                  data-count={`${booksCount} ${pluralize(booksCount, ['книга', 'книги', 'книг'])}`}
                  className="before:content-[attr(data-count)]"
                />
              </div>
            )}

            {/* Вся карточка — ссылка, поэтому CTA декоративный (button внутри a запрещён) */}
            <span
              className="ml-auto inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.12em]
                         text-(--accent-main) hover:text-(--ink-0)
                         transition-colors duration-150"
            >
              Смотреть
              <ArrowRight size={11} />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
});

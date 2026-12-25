import { useEffect, useState, type RefObject } from "react";
import { Link } from "react-router-dom";
import type { BookCard, BookPageData } from "@/lib/bookApi";
import { useVisibleSimilarBooks } from "@/features/book-match/hooks/useVisibleSimilarBooks";
import { rememberBookReturnScroll } from "@/utils/bookNavigation";
import { Icon } from "@/components/Icon";
import { ComicButton, ComicSectionTitle } from "../ui/ComicPrimitives";
import { ShelfStatusControl } from "@/components/ShelfStatusControl/ShelfStatusControl";
import type { ShelfBookData, ShelfStatus } from "@/lib/shelfApi";

interface ComicRelatedBlocksProps {
  data: BookPageData;
  onOpenTierListDropdown: () => void;
}

export function ComicRelatedBlocks({
  data,
  onOpenTierListDropdown,
}: ComicRelatedBlocksProps) {
  const {
    author,
    series,
    otherBooksByAuthor,
    similarBooks,
    tierLists,
    collections,
    celebrities,
    otherBooksByAuthorTotal,
  } = data;

  // §8: 4 → 8 → 12; показанные альтернативы BookMatch исключаются
  const similar = useVisibleSimilarBooks(similarBooks);

  return (
    <>
      {/* 1. Другие книги автора */}
      {otherBooksByAuthor.length > 0 && (
        <section id="author-books" className="scroll-mt-24 py-8 md:py-10">
          <div className="bpc-wrap">
            <ComicSectionTitle
              title="Другие книги автора"
              sub={
                series
                  ? `Цикл «${series.name}» и другие книги автора`
                  : undefined
              }
            />
            {/* §7: ссылка на библиографию — когда карточек больше, чем помещается */}
            {author?.slug &&
              (otherBooksByAuthorTotal ?? otherBooksByAuthor.length) >
                otherBooksByAuthor.length && (
                <Link
                  to={`/authors/${author.slug}`}
                  data-analytics="cta.book.author_all"
                  className="bpc-font-comic inline-block -mt-2 mb-3 text-xs text-(--bpc-yellow) hover:underline"
                >
                  Все книги автора →
                </Link>
              )}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-6 pt-3">
              {otherBooksByAuthor.map((b) => (
                <ComicBookCardLink
                  key={b.id}
                  book={b}
                  badges={{
                    continuation: b.isSeriesContinuation,
                    matchScore: b.matchScore ?? null,
                  }}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 2. Похожие книги */}
      {similar.visible.length > 0 && (
        <section id="similar" className="scroll-mt-24 py-8 md:py-10">
          <div className="bpc-wrap">
            <ComicSectionTitle
              kicker="Похожее"
              title="Похожие книги"
              sub="Книги каталога с близким настроением и жанром"
            />
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-6 pt-3">
              {similar.visible.map((b) => (
                <ComicBookCardLink key={b.id} book={b} />
              ))}
            </div>
            {(similar.hasMore || similar.canCollapse) && (
              <div className="mt-6 flex justify-center gap-3">
                {similar.hasMore && (
                  <button
                    type="button"
                    onClick={similar.showMore}
                    data-analytics="cta.book.similar_more"
                    className="bpc-btn bpc-font-comic bpc-btn--mini"
                  >
                    Показать ещё 4 книги
                  </button>
                )}
                {similar.canCollapse && (
                  <button
                    type="button"
                    onClick={similar.collapse}
                    className="bpc-font-comic text-xs text-(--bpc-muted) hover:text-white"
                  >
                    Свернуть
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      )}
      {/* 3. Встречается в тир-листах */}
      {tierLists.length > 0 && (
        <section id="tier-lists" className="scroll-mt-24 py-8 md:py-10">
          <div className="bpc-wrap">
            <ComicSectionTitle title="Встречается в тир-листах" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 pt-2">
              {tierLists.map((tl) => (
                <Link
                  key={tl.id}
                  to={`/tier-lists/${tl.slug || tl.id}`}
                  className="bpc-panel bpc-panel--violet bpc-panel-hover !bg-[rgba(97,21,63,0.48)] !p-4 sm:!p-5 flex items-center gap-4 no-underline group"
                >
                  <span
                    aria-hidden="true"
                    className="w-11 h-11 shrink-0 grid place-items-center bg-(--bpc-ink) border-2 border-(--bpc-yellow) text-(--bpc-yellow) -rotate-3 transition-transform group-hover:rotate-0"
                  >
                    <Icon name="format_list_numbered" className="text-xl" />
                  </span>
                  <div className="min-w-0">
                    <strong className="block text-sm font-bold text-white group-hover:text-(--bpc-yellow) transition-colors line-clamp-2 leading-snug">
                      {tl.title}
                    </strong>
                    <span className="block text-xs text-(--bpc-muted) mt-1 truncate">
                      {tl.authorUsername}
                    </span>
                  </div>
                </Link>
              ))}

              <button
                type="button"
                onClick={onOpenTierListDropdown}
                className="bpc-panel bpc-panel--violet bpc-panel-hover !bg-[rgba(97,21,63,0.48)] !p-4 sm:!p-5 flex items-center gap-4 text-left group"
              >
                <span
                  aria-hidden="true"
                  className="w-11 h-11 shrink-0 grid place-items-center bg-(--bpc-ink) border-2 border-(--bpc-yellow) text-(--bpc-yellow) bpc-font-comic text-xl rotate-3 transition-transform group-hover:rotate-0"
                >
                  +
                </span>
                <div className="min-w-0">
                  <strong className="block text-sm font-bold text-white group-hover:text-(--bpc-yellow) transition-colors leading-snug">
                    Собрать свой тир-лист
                  </strong>
                  <span className="block text-xs text-(--bpc-muted) mt-1">
                    добавьте книгу и поделитесь
                  </span>
                </div>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 4. В подборках */}
      {collections.length > 0 && (
        <section id="collections" className="scroll-mt-24 py-8 md:py-10">
          <div className="bpc-wrap">
            <ComicSectionTitle
              kicker="Коллекции"
              kickerColor="violet"
              title="В подборках"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 pt-2">
              {collections.map((c) => (
                <Link
                  key={c.id}
                  to={`/collections/${c.slug}`}
                  className="bpc-panel bpc-panel--magenta bpc-panel-hover !bg-[rgba(60,17,69,0.55)] !p-4 sm:!p-5 flex items-center gap-4 no-underline group"
                >
                  <span
                    aria-hidden="true"
                    className="w-11 h-11 shrink-0 grid place-items-center bg-(--bpc-ink) border-2 border-(--bpc-yellow) text-(--bpc-yellow) -rotate-3 transition-transform group-hover:rotate-0"
                  >
                    <Icon name="collections_bookmark" className="text-xl" />
                  </span>
                  <div className="min-w-0">
                    <strong className="block text-sm font-bold text-white group-hover:text-(--bpc-yellow) transition-colors line-clamp-2 leading-snug">
                      {c.title}
                    </strong>
                    <span className="block text-xs text-(--bpc-muted) mt-1">
                      подборка каталога →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 5. У знаменитостей */}
      {celebrities.length > 0 && (
        <section id="celebrities" className="scroll-mt-24 py-8 md:py-10">
          <div className="bpc-wrap">
            <ComicSectionTitle
              kicker="Читают"
              kickerColor="yellow"
              title="У знаменитостей"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 pt-2">
              {celebrities.map((c) => (
                <Link
                  key={c.id}
                  to={`/celebrities/${c.slug}`}
                  className="bpc-panel bpc-panel--yellow bpc-tilt-nth bpc-panel-hover !bg-[rgba(22,10,32,0.78)] !p-4 flex items-center gap-4 no-underline group"
                >
                  <span
                    aria-hidden="true"
                    className="w-11 h-11 shrink-0 grid place-items-center bg-(--bpc-yellow) border-2 border-white text-(--bpc-grape) bpc-font-comic text-base -rotate-3 transition-transform group-hover:rotate-0 shadow-[3px_3px_0_var(--bpc-magenta)]"
                  >
                    ★
                  </span>
                  <div className="min-w-0">
                    <strong className="bpc-font-comic block text-xs sm:text-[13px] text-white group-hover:text-(--bpc-yellow) transition-colors line-clamp-1">
                      {c.name}
                    </strong>
                    <span className="block text-xs text-(--bpc-muted) mt-1">
                      полка знаменитости →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

    </>
  );
}

interface ComicCardBadges {
  /** Следующая часть цикла (§7) */
  continuation?: boolean;
  /** Процент BookMatch; null — не показываем */
  matchScore?: number | null;
}

function ComicBookCardLink({
  book,
  analytics = "cta.book.similar_click",
  badges,
}: {
  book: BookCard;
  analytics?: string;
  badges?: ComicCardBadges;
}) {
  if (!book.slug) return null;
  return (
    <Link
      to={`/books/${book.slug}`}
      data-analytics={analytics}
      data-analytics-value="B"
      onClick={rememberBookReturnScroll}
      className="bpc-book-card group no-underline flex flex-col"
    >
      <div className="relative">
        <div className="bpc-book-card-img aspect-2/3 relative !border-[3.5px] !shadow-[8px_8px_0_var(--bpc-magenta),13px_13px_0_rgba(0,0,0,0.32)]">
          {book.coverImageUrl ? (
            <img
              src={book.coverImageUrl}
              alt={`Обложка книги «${book.title}»`}
              className="w-full h-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-linear-to-br from-(--bpc-grape) via-(--bpc-violet) to-(--bpc-ink)">
              <span className="bpc-font-comic text-sm text-(--bpc-yellow) bpc-shadow-sm line-clamp-3">
                {book.title}
              </span>
              {book.author && (
                <span className="text-[11px] text-white/75 mt-2 line-clamp-1">
                  {book.author}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Стикер рейтинга в углу обложки */}
        {book.rating != null && book.rating > 0 && (
          <span className="absolute -top-2.5 -right-2 z-10 bg-(--bpc-yellow) text-(--bpc-grape) border-2 border-white px-2 py-0.5 bpc-font-comic text-[10.5px] shadow-[3px_3px_0_rgba(0,0,0,0.45)] rotate-3">
            ★ {book.rating.toFixed(1)}
          </span>
        )}

        {/* §7: продолжение цикла и процент BookMatch */}
        {badges?.continuation && (
          <span className="absolute top-2 left-2 z-10 bg-(--bpc-green) text-white border-2 border-white px-2 py-0.5 bpc-font-comic text-[9.5px] shadow-[3px_3px_0_rgba(0,0,0,0.4)] -rotate-2">
            Продолжение
          </span>
        )}
        {badges?.matchScore != null && (
          <span className="absolute top-2 right-2 z-10 bg-(--bpc-ink) text-(--bpc-yellow) border-2 border-(--bpc-yellow) px-2 py-0.5 bpc-font-comic text-[10px] shadow-[3px_3px_0_rgba(0,0,0,0.4)] rotate-2">
            {badges.matchScore}%
          </span>
        )}

        {/* Стикер года выпуска */}
        {book.publishedYear && (
          <span className="absolute bottom-2.5 -left-2 z-10 bg-(--bpc-violet) text-white border-2 border-white px-2 py-0.5 bpc-font-comic text-[9.5px] shadow-[3px_3px_0_rgba(0,0,0,0.4)] -rotate-3">
            {book.publishedYear}
          </span>
        )}
      </div>

      <h3 className="bpc-font-comic mt-3.5 text-xs sm:text-[13px] text-white group-hover:text-(--bpc-yellow) transition-colors line-clamp-2 leading-snug">
        {book.title}
      </h3>
      {book.author && (
        <p className="text-xs text-(--bpc-muted) mt-1 line-clamp-1">
          {book.author}
        </p>
      )}
      {/* §8: до трёх общих тегов — объяснение подборки */}
      {book.commonTags && book.commonTags.length > 0 && (
        <ul className="mt-1.5 flex flex-wrap gap-1" aria-label="Общие теги">
          {book.commonTags.map((tag) => (
            <li
              key={tag}
              className="bpc-font-comic border border-(--bpc-muted)/40 px-1.5 py-0.5 text-[9.5px] text-(--bpc-muted)"
            >
              {tag}
            </li>
          ))}
        </ul>
      )}
    </Link>
  );
}

interface ComicStickyCtaProps {
  heroRef: RefObject<HTMLElement | null>;
  footerRef: RefObject<HTMLDivElement | null>;
  bookTitle: string;
  shelfBookId: string;
  shelfBookData: Partial<ShelfBookData>;
  onShelfStatusChange: (status: ShelfStatus | null) => void;
  onOpenTierListDropdown: () => void;
}

/**
 * Sticky-CTA для десктопа (md+), чтобы на мобильных не конфликтовать с MobileBottomNav.
 * Появляется после прокрутки Hero и скрывается при входе Footer во вьюпорт.
 */
export function ComicStickyCta({
  heroRef,
  footerRef,
  bookTitle,
  shelfBookId,
  shelfBookData,
  onShelfStatusChange,
  onOpenTierListDropdown,
}: ComicStickyCtaProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let rafId: number | null = null;
    const update = () => {
      rafId = null;
      const heroEl = heroRef.current;
      if (!heroEl) return;
      const heroRect = heroEl.getBoundingClientRect();
      const pastHero = heroRect.bottom < 100;
      const footerEl = footerRef.current;
      const nearFooter = footerEl
        ? footerEl.getBoundingClientRect().top < window.innerHeight
        : false;
      setVisible(pastHero && !nearFooter);
    };

    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(update);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    update();

    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [heroRef, footerRef]);

  if (!visible) return null;

  return (
    <div
      className="bpc-sticky-cta hidden md:flex items-center justify-center gap-4"
      role="region"
      aria-label="Быстрые действия с книгой"
    >
      <span className="text-xs font-bold text-(--bpc-muted) max-w-[260px] truncate">
        {bookTitle}
      </span>
      <ShelfStatusControl
        variant="comic"
        bookId={shelfBookId}
        bookData={shelfBookData}
        onStatusChange={onShelfStatusChange}
        addOnly
        flyOnAdd
        buttonClassName="!py-2 !px-4 !text-xs"
      />
      <ComicButton
        variant="ghost"
        data-analytics="cta.book.add_tierlist"
        data-analytics-value="B"
        onClick={() => {
          window.scrollTo({ top: 0, behavior: "smooth" });
          onOpenTierListDropdown();
        }}
        className="!py-2 !px-4 !text-xs"
      >
        В тир-лист
      </ComicButton>
    </div>
  );
}

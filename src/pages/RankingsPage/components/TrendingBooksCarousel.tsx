import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { RetryableImage } from "@/ui/RetryableImage";
import { proxyImageUrl } from "@/utils/imageProxy";
import { rememberBookReturnScroll } from "@/utils/bookNavigation";
import type { TrendingBook } from "@/lib/bookApi";
import { QuickShelfButton } from "./QuickShelfButton";

interface TrendingBooksCarouselProps {
  books: TrendingBook[];
}

const NAV_BTN_CLASS =
  "inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[rgba(31,34,46,0.7)] text-[#e0e1f4] cursor-pointer transition-[color,border-color,box-shadow] duration-200 hover:text-[#00dbe9] hover:border-[#00dbe9] hover:shadow-[0_0_12px_rgba(0,219,233,0.4)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00dbe9]";

/**
 * Тренды недели в формате «Топ-10»: крупная цифра места за обложкой,
 * тройка лидеров — золото. Название и автор — под обложкой, а не поверх
 * (обложки уже содержат название, двойной текст убран).
 */
export function TrendingBooksCarousel({ books }: TrendingBooksCarouselProps) {
  const scrollRef = useRef<HTMLOListElement>(null);
  const [track, setTrack] = useState({ progress: 0, ratio: 1 });

  const measure = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setTrack({
      progress: maxScroll > 0 ? el.scrollLeft / maxScroll : 0,
      ratio: el.scrollWidth > 0 ? el.clientWidth / el.scrollWidth : 1,
    });
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- начальные метрики ленты читаем из DOM после монтирования
    measure();
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, books.length]);

  const scroll = (direction: "left" | "right") => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(240, el.clientWidth * 0.8);
    el.scrollBy({ left: direction === "left" ? -step : step, behavior: "smooth" });
  };

  const scrollable = track.ratio < 0.999;
  const thumbWidth = Math.max(track.ratio * 100, 12);
  const thumbLeft = track.progress * (100 - thumbWidth);

  return (
    <section aria-labelledby="rk-trending-title">
      <div className="flex items-end justify-between gap-4 mb-2">
        <h2
          id="rk-trending-title"
          className="font-display text-xl md:text-2xl font-bold text-on-surface text-glow-subtle"
        >
          Тренды недели
        </h2>
        {scrollable && (
          <div className="hidden md:flex gap-2">
            <button type="button" onClick={() => scroll("left")} aria-label="Предыдущие книги" className={NAV_BTN_CLASS}>
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <button type="button" onClick={() => scroll("right")} aria-label="Следующие книги" className={NAV_BTN_CLASS}>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <ol
        ref={scrollRef}
        onScroll={measure}
        className={`rk-trend-list flex gap-6 md:gap-8 overflow-x-auto rankings-no-scrollbar pt-8 pb-4 px-2 w-full snap-x snap-proximity ${
          scrollable ? "rk-fade-edges" : ""
        }`}
      >
        {books.map((book, i) => (
          <TrendingCard key={book.id} book={book} rank={i + 1} />
        ))}
      </ol>

      {scrollable && (
        <div className="mx-auto mt-3 h-0.5 w-40 rounded-full bg-surface-container-high relative overflow-hidden" aria-hidden="true">
          <div
            className="absolute inset-y-0 rounded-full bg-secondary-fixed-dim shadow-[0_0_8px_#00dbe9] transition-[left] duration-150"
            style={{ width: `${thumbWidth}%`, left: `${thumbLeft}%` }}
          />
        </div>
      )}
    </section>
  );
}

function TrendingCard({ book, rank }: { book: TrendingBook; rank: number }) {
  const coverRef = useRef<HTMLDivElement>(null);
  const isTop = rank <= 3;

  const cover = (
    <div ref={coverRef} className={`rk-trend-cover ${isTop ? "is-top" : ""}`}>
      <RetryableImage
        src={proxyImageUrl(book.coverImageUrl, 400)}
        alt=""
        aria-hidden="true"
        className="w-full h-full object-cover"
        loading={rank <= 6 ? "eager" : "lazy"}
        decoding="async"
      />
    </div>
  );

  const label = `${rank} место: ${book.title}${book.author ? `, ${book.author}` : ""}`;

  return (
    <li className="rk-trend-item snap-start shrink-0" data-quick-parent>
      <span className={`rk-rank ${isTop ? "is-top" : ""}`} aria-hidden="true">
        {rank}
      </span>

      <div className="relative z-[1] col-start-2 row-start-1">
        {book.slug ? (
          <Link to={`/books/${book.slug}`} onClick={rememberBookReturnScroll} aria-label={label} className="block rounded-lg">
            {cover}
          </Link>
        ) : (
          <div aria-label={label} role="img">
            {cover}
          </div>
        )}
        <QuickShelfButton
          bookKey={String(book.id)}
          bookData={{
            title: book.title,
            author: book.author ?? undefined,
            coverImageUrl: book.coverImageUrl,
            slug: book.slug ?? undefined,
          }}
          sourceRef={coverRef}
          className="absolute top-2 right-2"
        />
      </div>

      <div className="col-start-2 row-start-2 w-28 md:w-40 mt-3">
        <p className="text-sm font-semibold text-white leading-snug line-clamp-2">{book.title}</p>
        {book.author && <p className="mt-0.5 text-xs text-white/55 line-clamp-1">{book.author}</p>}
      </div>
    </li>
  );
}

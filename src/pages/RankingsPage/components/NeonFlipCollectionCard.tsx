import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, FileText, RefreshCw, RotateCw, Sparkles } from "lucide-react";
import { RetryableImage } from "@/ui/RetryableImage";
import { proxyImageUrl } from "@/utils/imageProxy";
import type { CollectionItem, CollectionTierPreview, CollectionTierPreviewBook } from "@/types/collection";
import { QuickShelfButton } from "./QuickShelfButton";
import { useQuickShelf } from "../hooks/useQuickShelf";
import {
  formatBooksCount,
  getCollectionAccent,
  isRecentlyUpdated,
  readableTextOn,
  shortCollectionTitle,
  type Seasonality,
} from "../lib/rankingsUtils";

interface NeonFlipCollectionCardProps {
  collection: CollectionItem;
  index: number;
  /** Широкая карточка сезона (2 колонки) */
  featured?: boolean;
  seasonality?: Seasonality;
  className?: string;
}

const FALLBACK = "/images/placeholder.svg";
/** Задержка «намерения»: курсор, пролетающий по сетке, не переворачивает карточки */
const FLIP_IN_DELAY = 140;
const FLIP_OUT_DELAY = 120;

type BookRef = { slug?: string | null };

export function NeonFlipCollectionCard({
  collection,
  index,
  featured = false,
  seasonality = "none",
  className = "",
}: NeonFlipCollectionCardProps) {
  const [isFlipped, setIsFlipped] = useState(false);
  const wrapRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const enterTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canHoverRef = useRef(
    typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches,
  );

  const clearTimers = useCallback(() => {
    if (enterTimer.current) clearTimeout(enterTimer.current);
    if (leaveTimer.current) clearTimeout(leaveTimer.current);
    enterTimer.current = null;
    leaveTimer.current = null;
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  // Скрываемая при перевороте сторона получает aria-hidden: если фокус остался
  // на элементе внутри неё (клик «+» на обороте → мышь ушла → карточка развернулась),
  // переводим фокус на кнопку переворота — она вне обеих сторон
  useEffect(() => {
    const active = document.activeElement;
    const wrap = wrapRef.current;
    if (!active || !wrap || active === document.body || !wrap.contains(active)) return;
    const hiddenSide = wrap.querySelector(isFlipped ? '[data-side="front"]' : '[data-side="back"]');
    if (hiddenSide?.contains(active)) toggleRef.current?.focus();
  }, [isFlipped]);

  const handleMouseEnter = useCallback(() => {
    if (!canHoverRef.current) return;
    clearTimers();
    enterTimer.current = setTimeout(() => setIsFlipped(true), FLIP_IN_DELAY);
  }, [clearTimers]);

  const handleMouseLeave = useCallback(() => {
    if (!canHoverRef.current) return;
    clearTimers();
    leaveTimer.current = setTimeout(() => setIsFlipped(false), FLIP_OUT_DELAY);
  }, [clearTimers]);

  /* ── Данные ── */
  const { getStatus } = useQuickShelf();
  const bookEntries = useMemo(
    () => Object.entries((collection.books ?? {}) as Record<string, BookRef>),
    [collection.books],
  );
  const booksCount = bookEntries.length;

  const progress = useMemo(() => {
    let onShelf = 0;
    let read = 0;
    for (const [key, book] of bookEntries) {
      const status = getStatus(key, book?.slug ?? null);
      if (!status) continue;
      onShelf += 1;
      if (status === "read") read += 1;
    }
    return { onShelf, read };
  }, [bookEntries, getStatus]);

  const tiers: CollectionTierPreview[] = collection.topTiers ?? [];
  const isArticle = collection.type === "literary";
  const accent = getCollectionAccent(collection);
  const fullTitle = collection.title;
  const title = shortCollectionTitle(fullTitle);
  const coverImage = collection.coverImageUrl || collection.bookCovers?.[0] || null;
  const recentlyUpdated = isRecentlyUpdated(collection.updatedAt);
  const coverLimit = featured ? 8 : 5;
  const href = `/collections/${collection.slug}`;
  const readPct = booksCount > 0 ? Math.round((progress.read / booksCount) * 100) : 0;
  const shelfPct = booksCount > 0 ? Math.round((progress.onShelf / booksCount) * 100) : 0;

  const wrapStyle = { "--card-accent": accent } as CSSProperties;

  return (
    <article
      ref={wrapRef}
      className={`rk-card-wrap relative h-[280px] [perspective:1200px] ${featured ? "sm:col-span-2" : ""} ${className}`}
      style={wrapStyle}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      data-flipped={isFlipped || undefined}
      data-index={index}
    >
      <div
        className={`rk-flipper absolute inset-0 [transform-style:preserve-3d] ${
          isFlipped ? "[transform:rotateX(180deg)]" : ""
        }`}
      >
        {/* ───────────── Лицевая сторона ───────────── */}
        <div
          data-side="front"
          className={`rk-card absolute inset-0 rounded-xl overflow-hidden [backface-visibility:hidden] [transform:translateZ(0)] bg-surface-container ${
            isFlipped ? "pointer-events-none" : ""
          }`}
          aria-hidden={isFlipped || undefined}
        >
          {coverImage ? (
            <RetryableImage
              src={proxyImageUrl(coverImage)}
              alt=""
              aria-hidden="true"
              className="rk-card-cover h-full w-full object-cover"
              fallbackSrc={FALLBACK}
              loading={index < 4 ? "eager" : "lazy"}
              decoding="async"
            />
          ) : (
            <div className="h-full w-full flex items-center justify-center">
              <span className="text-[6rem] font-black text-white/20 select-none">{title.charAt(0)}</span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />

          {/* Бейджи: не больше двух, чтобы не шуметь */}
          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 pointer-events-none">
            {seasonality === "in" && (
              <span className="inline-flex items-center gap-[0.3rem] rounded-full border border-[rgba(255,255,255,0.18)] bg-[rgba(10,13,26,0.72)] px-[0.55rem] py-[0.2rem] font-mono text-[10px] tracking-[0.08em] uppercase text-white backdrop-blur-[6px]" style={{ color: "var(--card-accent)", borderColor: "color-mix(in srgb, var(--card-accent) 70%, transparent)" }}>
                <Sparkles size={11} aria-hidden="true" /> Сезон
              </span>
            )}
            {seasonality !== "in" && recentlyUpdated && (
              <span className="inline-flex items-center gap-[0.3rem] rounded-full border border-[rgba(255,255,255,0.18)] bg-[rgba(10,13,26,0.72)] px-[0.55rem] py-[0.2rem] font-mono text-[10px] tracking-[0.08em] uppercase text-white backdrop-blur-[6px]">
                <RefreshCw size={11} aria-hidden="true" /> Обновлено
              </span>
            )}
            {isArticle && (
              <span className="inline-flex items-center gap-[0.3rem] rounded-full border border-[rgba(255,255,255,0.18)] bg-[rgba(10,13,26,0.72)] px-[0.55rem] py-[0.2rem] font-mono text-[10px] tracking-[0.08em] uppercase text-white backdrop-blur-[6px]">
                <FileText size={11} aria-hidden="true" /> Статья
              </span>
            )}
          </div>

          <div className="absolute bottom-4 left-4 right-4 pointer-events-none">
            <h3
              className={`font-display font-bold text-white leading-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] ${
                featured ? "text-2xl md:text-3xl max-w-xl" : "text-lg"
              }`}
            >
              {title}
            </h3>
            {featured && collection.excerpt && (
              <p className="mt-1.5 text-sm text-white/75 line-clamp-2 max-w-xl">{collection.excerpt}</p>
            )}
            {/* Мета-строка видна всегда — на телефоне это единственная информация без переворота */}
            <div className="mt-2 flex items-center gap-2 text-xs text-white/70">
              {tiers.length > 0 && (
                <span className="flex gap-0.5" aria-hidden="true">
                  {tiers.map((tier) => (
                    <i key={tier.id} className="block w-2 h-2 rounded-[2px]" style={{ backgroundColor: tier.color }} />
                  ))}
                </span>
              )}
              {booksCount > 0 && <span>{formatBooksCount(booksCount)}</span>}
              {progress.onShelf > 0 && (
                <span style={{ color: accent }}>
                  · {progress.read > 0 ? `прочитано ${progress.read}` : `на полке ${progress.onShelf}`}
                </span>
              )}
            </div>
          </div>

          {/* Ссылка поверх всей лицевой стороны */}
          <Link
            to={href}
            className="rk-card-link absolute inset-0 z-[1] rounded-xl"
            aria-label={`Подборка: ${fullTitle}`}
            tabIndex={isFlipped ? -1 : 0}
          />
        </div>

        {/* ───────────── Обратная сторона ───────────── */}
        <div
          data-side="back"
          className={`rk-card rk-card-back absolute inset-0 rounded-xl overflow-hidden [backface-visibility:hidden] [transform:rotateX(180deg)_translateZ(0)] glass-card ${
            isFlipped ? "" : "pointer-events-none"
          }`}
          aria-hidden={!isFlipped || undefined}
        >
          {/* Ссылка-подложка: клик в любое место оборота ведёт в подборку */}
          <Link
            to={href}
            className="rk-card-link absolute inset-0 z-0 rounded-xl"
            aria-label={`Открыть подборку: ${fullTitle}`}
            tabIndex={isFlipped ? 0 : -1}
          />

          <div className="relative z-[1] h-full p-5 flex flex-col pointer-events-none">
            <h3 className="font-display text-[15px] font-bold text-white leading-snug line-clamp-2">{fullTitle}</h3>

            {tiers.length > 0 ? (
              <ul className="mt-3 flex flex-col gap-2" aria-label="Верх рейтинга">
                {tiers.map((tier, rowIndex) => (
                  <TierRow
                    key={tier.id}
                    tier={tier}
                    rowIndex={rowIndex}
                    limit={coverLimit}
                    tabbable={isFlipped}
                  />
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-white/70 line-clamp-5">
                {collection.excerpt || "Подборка книг от редакции BookStrata"}
              </p>
            )}

            <div className="mt-auto pt-3">
              {progress.onShelf > 0 && booksCount > 0 && (
                <div className="mb-2" aria-label={`На полке ${progress.onShelf} из ${booksCount}, прочитано ${progress.read}`}>
                  <div className="flex justify-between text-[11px] text-white/60 mb-1 font-mono">
                    <span>
                      На полке {progress.onShelf} из {booksCount}
                    </span>
                    {progress.read > 0 && <span>прочитано {readPct}%</span>}
                  </div>
                  <div className="relative h-1 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="absolute inset-y-0 left-0 rounded-full opacity-35"
                      style={{ width: `${shelfPct}%`, backgroundColor: accent }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 rounded-full"
                      style={{ width: `${readPct}%`, backgroundColor: accent }}
                    />
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between text-sm">
                <span className="text-white/55 text-xs">
                  {booksCount > 0 ? formatBooksCount(booksCount) : isArticle ? "Статья" : ""}
                </span>
                <span className="flex items-center gap-1 font-semibold" style={{ color: accent }}>
                  {isArticle ? "Читать" : "Весь рейтинг"} <ArrowRight size={14} aria-hidden="true" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Переворот по кнопке: тач-устройства и клавиатура. На десктопе с мышью — по наведению */}
      <button
        ref={toggleRef}
        type="button"
        className="rk-flip-toggle absolute top-3 right-3 z-10"
        aria-pressed={isFlipped}
        aria-label={isFlipped ? "Показать обложку подборки" : "Показать верх рейтинга"}
        onClick={() => {
          clearTimers();
          setIsFlipped((v) => !v);
        }}
      >
        <RotateCw size={14} aria-hidden="true" />
      </button>
    </article>
  );
}

/* ───────────── Строка мини-тир-листа ───────────── */

function TierRow({
  tier,
  rowIndex,
  limit,
  tabbable,
}: {
  tier: CollectionTierPreview;
  rowIndex: number;
  limit: number;
  tabbable: boolean;
}) {
  const shown = tier.books.slice(0, limit);
  const rest = Math.max(0, tier.total - shown.length);
  const rowStyle = { "--row-delay": `${200 + rowIndex * 110}ms` } as CSSProperties;

  return (
    <li className="rk-tier-row flex items-center gap-2" style={rowStyle}>
      <span
        className="flex-none flex h-[57px] w-7 items-center justify-center rounded font-display text-[15px] font-black shadow-[inset_0_0_0_1px_rgba(255,255,255,0.15)]"
        style={{ backgroundColor: tier.color, color: readableTextOn(tier.color) }}
        aria-label={`Тир ${tier.title}`}
      >
        {tier.title}
      </span>
      <div className="flex items-center gap-1.5 min-w-0">
        {shown.map((book, i) => (
          <MiniCover key={book.key} book={book} order={i} tabbable={tabbable} />
        ))}
        {rest > 0 && <span className="pl-0.5 text-[11px] text-white/50 font-mono">+{rest}</span>}
      </div>
    </li>
  );
}

function MiniCover({
  book,
  order,
  tabbable,
}: {
  book: CollectionTierPreviewBook;
  order: number;
  tabbable: boolean;
}) {
  const coverRef = useRef<HTMLDivElement>(null);
  const style = { "--i": order } as CSSProperties;

  return (
    <div className="rk-mini-cover relative shrink-0" style={style}>
      <div ref={coverRef} className="w-[38px] h-[57px] rounded-[4px] overflow-hidden bg-white/5 ring-1 ring-white/10">
        <RetryableImage
          src={proxyImageUrl(book.coverImageUrl)}
          alt={book.title}
          className="w-full h-full object-cover"
          fallbackSrc={FALLBACK}
          loading="lazy"
          decoding="async"
        />
      </div>
      <QuickShelfButton
        size="xs"
        bookKey={book.key}
        bookData={{
          title: book.title,
          author: book.author ?? undefined,
          coverImageUrl: book.coverImageUrl,
          slug: book.slug ?? undefined,
        }}
        sourceRef={coverRef}
        tabIndex={tabbable ? 0 : -1}
        className="absolute -top-2 -right-2 pointer-events-auto"
      />
    </div>
  );
}

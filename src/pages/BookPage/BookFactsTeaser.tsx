// src/pages/BookPage/BookFactsTeaser.tsx
// Первый факт в верхней части страницы (§9.2): показывается полностью,
// под ним — ссылка «Ещё N фактов о книге ↓» к рубрике «За страницами книги».
// При единственном факте ссылки нет; внизу страницы первый факт не повторяется.
import { Icon } from "@/components/Icon";
import type { BookContextChainItem } from "@/lib/bookApi";
import { moreFactsLabel } from "./contextChain";
import { ContextSources, type SourcesVariant } from "./ContextSources";
import { FactShareButton } from "./FactShareButton";
import { factAnchor } from "./factLinks";

interface BookFactsTeaserProps {
  fact: BookContextChainItem;
  /** Сколько фактов осталось в рубрике (без первого) */
  remaining: number;
  onMoreClick: () => void;
  variant?: SourcesVariant;
  /** Номер факта на странице (первый в hero = 1) */
  factNumber?: number;
}

export function BookFactsTeaser({
  fact,
  remaining,
  onMoreClick,
  variant = "classic",
  factNumber = 1,
}: BookFactsTeaserProps) {
  const comic = variant === "comic";

  const wrapClass = comic
    ? "border-2 border-white bg-black/45 p-3 shadow-[4px_4px_0_rgba(0,0,0,0.5)]"
    : "rounded-[16px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container-low)/70 p-3";
  const kickerClass = comic
    ? "text-[10px] font-bold uppercase tracking-[0.08em] text-(--bpc-magenta)"
    : "bp-font-label text-[10px] font-bold uppercase tracking-[0.08em] text-(--bp-tertiary)";
  const titleClass = comic
    ? "mt-1 text-[16px] font-black leading-5 text-white"
    : "mt-1 bp-font-title text-[16px] font-bold leading-6 text-(--bp-on-surface)";
  const textClass = comic
    ? "mt-1 text-[13px] leading-[19px] text-white/85"
    : "mt-1 bp-font-body text-[13px] leading-[19px] text-(--bp-on-surface-variant)";
  const linkClass = comic
    ? "mt-2 inline-flex items-center gap-1 text-[12px] font-bold text-(--bpc-yellow) hover:text-white"
    : "mt-2 inline-flex items-center gap-1 bp-font-label text-[12px] font-bold text-(--bp-primary) hover:underline";

  const anchorId = factAnchor(factNumber);

  return (
    <div id={anchorId} className={`${wrapClass} scroll-mt-24`}>
      <p className={kickerClass}>Факт о книге</p>
      {fact.title && <h3 className={titleClass}>{fact.title}</h3>}
      <p className={textClass}>{fact.text}</p>
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
        <ContextSources sources={fact.sources} variant={variant} />
        <FactShareButton
          factNumber={factNumber}
          anchorId={anchorId}
          variant={variant}
        />
      </div>
      {remaining > 0 && (
        <button type="button" onClick={onMoreClick} className={linkClass}>
          {moreFactsLabel(remaining)}
          <Icon name="south" className="text-[15px]" />
        </button>
      )}
    </div>
  );
}

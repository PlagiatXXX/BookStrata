// src/pages/BookPage/BookQuoteBlock.tsx
// Цитата — отдельный визуальный блок вне лонгрида (§1.3), сразу под рубрикой
// «За страницами книги». Подпись зависит от вида цитаты, источники — по §2.1.
import { Icon } from "@/components/Icon";
import type { BookContextChainItem } from "@/lib/bookApi";
import { quoteCaption } from "./contextChain";
import { ContextSources, type SourcesVariant } from "./ContextSources";

interface BookQuoteBlockProps {
  quote: BookContextChainItem;
  bookTitle: string;
  bookAuthor?: string | null;
  variant?: SourcesVariant;
}

export function BookQuoteBlock({
  quote,
  bookTitle,
  bookAuthor,
  variant = "classic",
}: BookQuoteBlockProps) {
  const comic = variant === "comic";

  const wrapClass = comic
    ? "bpc-wrap py-6"
    : "";
  const cardClass = comic
    ? "relative border-2 border-white bg-(--bpc-grape) p-5 md:p-6 shadow-[6px_6px_0_rgba(0,0,0,0.5)]"
    : "relative rounded-[24px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container)/60 p-5 md:p-6 backdrop-blur-xl";
  const iconClass = comic
    ? "text-(--bpc-yellow) text-[28px]"
    : "text-(--bp-primary) text-[26px]";
  const textClass = comic
    ? "mt-2 text-[17px] md:text-[19px] font-black leading-[26px] text-white"
    : "mt-2 bp-font-body text-[17px] leading-[26px] italic text-(--bp-on-surface)";
  const captionClass = comic
    ? "mt-3 text-[11px] font-bold uppercase tracking-[0.06em] text-(--bpc-yellow)"
    : "mt-3 bp-font-label text-[11px] font-bold uppercase tracking-[0.06em] text-(--bp-on-surface-variant)";

  return (
    <div className={wrapClass}>
      <figure id="quote" className={`${cardClass} scroll-mt-24`}>
        <Icon
          name="format_quote"
          aria-hidden="true"
          className={iconClass}
        />
        <blockquote className={textClass}>{quote.text}</blockquote>
        <figcaption className={captionClass}>
          {quoteCaption(quote, { bookTitle, bookAuthor })}
        </figcaption>
        <ContextSources sources={quote.sources} variant={variant} />
      </figure>
    </div>
  );
}

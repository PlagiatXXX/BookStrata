// src/pages/BookPage/BookQuoteBlock.tsx
// Цитата — отдельный визуальный блок вне лонгрида (§1.3), сразу под рубрикой
// «За страницами книги». Подпись зависит от вида цитаты, источники — по §2.1.
// Иконки нет: цитату держит типографика — крупная кавычка на фоне, акцентная
// линия слева и курсив в размер основного текста страницы.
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

  const wrapClass = comic ? "bpc-wrap py-6" : "";
  const figureClass = comic
    ? "relative overflow-hidden border-2 border-white bg-(--bpc-grape) p-5 pt-8 shadow-[6px_6px_0_rgba(0,0,0,0.5)] md:p-6 md:pt-9"
    : "relative overflow-hidden rounded-[24px] border border-(--bp-outline-variant)/50 border-l-[3px] border-l-(--bp-primary) bg-(--bp-surface-container)/50 p-5 pt-7 backdrop-blur-xl md:p-6 md:pt-8";
  const markClass = comic
    ? "pointer-events-none absolute -top-6 right-4 select-none bpc-font-comic text-[110px] leading-none text-(--bpc-yellow)/25"
    : "pointer-events-none absolute -top-5 right-5 select-none bp-font-display text-[104px] leading-none text-(--bp-primary)/20";
  const textClass = comic
    ? "relative m-0 text-[17px] font-black leading-[26px] text-white md:text-[19px]"
    : "relative m-0 bp-font-display text-[19px] leading-[28px] italic text-(--bp-on-surface) md:text-[22px] md:leading-[32px]";
  const captionClass = comic
    ? "relative mt-4 text-[11px] font-bold uppercase tracking-[0.06em] text-(--bpc-yellow)"
    : "relative mt-4 bp-font-label text-[11px] font-bold uppercase tracking-[0.06em] text-(--bp-on-surface-variant)";

  return (
    <div className={wrapClass}>
      <figure id="quote" className={`${figureClass} scroll-mt-24`}>
        <span aria-hidden="true" className={markClass}>
          &ldquo;
        </span>
        <blockquote className={textClass}>{quote.text}</blockquote>
        <figcaption className={captionClass}>
          {quoteCaption(quote, { bookTitle, bookAuthor })}
        </figcaption>
        <ContextSources sources={quote.sources} variant={variant} />
      </figure>
    </div>
  );
}

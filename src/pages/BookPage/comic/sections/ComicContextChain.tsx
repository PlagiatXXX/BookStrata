import { useMemo } from "react";
import { Icon } from "@/components/Icon";
import type { BookContextChainItem } from "@/lib/bookApi";
import {
  ComicPanel,
  ComicSectionTitle,
  SpeechBubble,
} from "../ui/ComicPrimitives";

interface ComicContextChainProps {
  items: BookContextChainItem[];
}

export function ComicContextChain({ items }: ComicContextChainProps) {
  const valid = useMemo(
    () =>
      items.filter(
        (i) => i && typeof i.icon === "string" && i.icon && i.title && i.text,
      ),
    [items],
  );

  if (valid.length === 0) return null;

  const gridCols =
    valid.length === 1
      ? "grid-cols-1 max-w-2xl"
      : valid.length === 2
        ? "grid-cols-1 md:grid-cols-2"
        : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3";

  return (
    <section
      id="context"
      aria-label="Погружение в контекст"
      className="scroll-mt-24 py-8 md:py-10"
    >
      <div className="bpc-wrap">
        <ComicSectionTitle
          kicker="Лонгрид"
          title="Погружение в контекст"
          sub="Ключевые факты, цитаты и детали, которые раскрывают книгу глубже"
        />

        <div className={`grid ${gridCols} gap-6 pt-3`}>
          {valid.map((item, idx) => {
            const isQuote = item.icon === "format_quote";
            return (
              <ComicPanel
                key={`${idx}-${item.title}`}
                num={idx + 1}
                accent={isQuote ? "yellow" : idx % 2 === 0 ? "violet" : "magenta"}
                tilt="nth"
                className="flex flex-col gap-3"
              >
                <div className="flex items-center gap-3 pt-1">
                  <span
                    className={`w-10 h-10 shrink-0 grid place-items-center border-2 border-white shadow-[3px_3px_0_rgba(0,0,0,0.45)] ${
                      isQuote
                        ? "bg-(--bpc-yellow) text-(--bpc-grape)"
                        : "bg-(--bpc-grape) text-(--bpc-yellow)"
                    }`}
                  >
                    <Icon name={item.icon} className="text-xl leading-none" />
                  </span>
                  <h3 className="bpc-font-comic text-xs sm:text-[13px] text-(--bpc-yellow) leading-snug wrap-break-word">
                    {item.title}
                  </h3>
                </div>

                {isQuote ? (
                  <SpeechBubble
                    text={`«${item.text.trim().replace(/^[«"„]+|[»"“]+$/g, "")}»`}
                    className="mt-1 italic"
                  />
                ) : (
                  <p className="text-[13.5px] leading-relaxed text-(--bpc-body) wrap-break-word">
                    {item.text}
                  </p>
                )}
              </ComicPanel>
            );
          })}
        </div>
      </div>
    </section>
  );
}

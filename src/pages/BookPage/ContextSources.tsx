// src/pages/BookPage/ContextSources.tsx
// Компактная раскрываемая подпись «Источник» / «Источники (2)» под фактом
// или цитатой (§2.1). Внешние ссылки открываются в новой вкладке, без
// логотипов и коммерческих кнопок; при отсутствии источников блок не выводится.
import { useId, useState } from "react";
import { Icon } from "@/components/Icon";
import type { BookSource } from "@/lib/bookApi";
import { sourcesLabel, validSources } from "./contextChain";

export type SourcesVariant = "classic" | "comic";

interface ContextSourcesProps {
  sources?: BookSource[] | null;
  variant?: SourcesVariant;
}

export function ContextSources({
  sources,
  variant = "classic",
}: ContextSourcesProps) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const valid = validSources(sources);
  if (valid.length === 0) return null;

  const comic = variant === "comic";
  const buttonClass = comic
    ? "inline-flex items-center gap-1 border-2 border-white/70 bg-black/40 px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-(--bpc-yellow) hover:bg-(--bpc-yellow) hover:text-(--bpc-grape)"
    : "inline-flex items-center gap-1 rounded-[10px] border border-(--bp-outline-variant)/70 px-2.5 py-1 bp-font-label text-[11px] font-bold text-(--bp-on-surface-variant) transition-colors hover:border-(--bp-primary) hover:text-(--bp-primary)";
  const itemClass = comic
    ? "text-[12px] leading-4 text-white/85"
    : "bp-font-body text-[12px] leading-4 text-(--bp-on-surface-variant)";
  const linkClass = comic
    ? "inline-flex items-start gap-1 text-(--bpc-yellow) underline decoration-dotted hover:text-white"
    : "inline-flex items-start gap-1 text-(--bp-tertiary) hover:underline";

  return (
    <div className="mt-1.5">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
        className={buttonClass}
      >
        <Icon name={open ? "expand_less" : "expand_more"} className="text-[14px]" />
        {sourcesLabel(valid.length)}
      </button>

      <ul
        id={listId}
        hidden={!open}
        className={`mt-1.5 flex flex-col gap-1 ${comic ? "" : "pl-0.5"}`}
      >
        {valid.map((source, index) => (
          <li key={`${source.url}-${index}`} className={itemClass}>
            <a
              href={source.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className={linkClass}
            >
              <Icon name="open_in_new" className="mt-0.5 text-[12px]" />
              <span>
                {source.title}
                {source.place ? ` · ${source.place}` : ""}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

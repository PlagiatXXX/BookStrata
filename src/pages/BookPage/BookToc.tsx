// src/pages/BookPage/BookToc.tsx
// Оглавление страницы книги: sticky-колонка справа на компьютере,
// активный пункт подсвечен, счётчики у отзывов/героев/тир-листов.
// На смартфоне скрыто — там плавающая кнопка и панель снизу (BookTocMobile).
import { useCallback } from "react";
import type { TocItem } from "./toc/buildTocItems";
import { formatTocCount, scrollToSection } from "./toc/tocUtils";

interface BookTocProps {
  items: TocItem[];
  activeId: string | null;
  /** Ручной выбор пункта (подсветка сразу, до окончания прокрутки) */
  onSelect?: (id: string) => void;
  className?: string;
}

export function BookToc({
  items,
  activeId,
  onSelect,
  className = "",
}: BookTocProps) {
  const handleClick = useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>, id: string) => {
      event.preventDefault();
      onSelect?.(id);
      scrollToSection(id);
    },
    [onSelect],
  );

  if (items.length === 0) return null;

  return (
    <nav
      aria-label="Содержание страницы книги"
      className={`hidden xl:flex xl:flex-col xl:gap-1 ${className}`}
    >
      <p className="bp-font-label mb-1 px-3 text-[11px] font-bold uppercase tracking-[0.08em] text-(--bp-on-surface-variant)">
        Содержание
      </p>
      <div className="flex max-h-[calc(100dvh-22rem)] flex-col gap-0.5 overflow-y-auto pr-1">
        {items.map((item) => {
          const active = item.id === activeId;
          const count = formatTocCount(item);
          return (
            <a
              key={item.id}
              href={`#${item.id}`}
              aria-current={active ? "true" : undefined}
              onClick={(event) => handleClick(event, item.id)}
              className={`group flex items-baseline justify-between gap-2 rounded-r-[10px] border-l-2 py-1.5 pl-3 pr-2 text-[13px] leading-5 transition-colors ${
                active
                  ? "border-(--bp-primary) bg-(--bp-surface-container)/70 font-semibold text-(--bp-primary)"
                  : "border-transparent text-(--bp-on-surface-variant) hover:border-(--bp-outline) hover:text-(--bp-on-surface)"
              }`}
            >
              <span className="min-w-0">{item.label}</span>
              {count && (
                <span className="bp-font-mono shrink-0 text-[11px] tabular-nums text-(--bp-on-surface-variant)">
                  {count}
                </span>
              )}
              {active && (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-(--bp-primary)"
                />
              )}
            </a>
          );
        })}
      </div>
    </nav>
  );
}

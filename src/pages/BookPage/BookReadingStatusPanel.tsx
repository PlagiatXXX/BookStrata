// src/pages/BookPage/BookReadingStatusPanel.tsx
// Блок «Отметить книгу»: три кнопки-плитки (В планах / Читаю / Прочел),
// строка накопительных счётчиков и синхронизация с полкой.
// Повторное нажатие на активный статус ничего не делает — отменить голос
// нельзя, можно только сменить статус. «Анхол» не отображается в кнопках.
import type { RefObject } from "react";
import { sileo } from "sileo";
import { Icon } from "@/components/Icon";
import type { ReadingStatusCounts, ReadingVoteStatus } from "@/lib/bookApi";
import type { ShelfBookData } from "@/lib/shelfApi";
import { useBookshelf } from "@/hooks/useBookshelf";
import { shelfStatusFor } from "@/lib/shelfIdentity";
import { flyToShelf } from "@/lib/flyToShelf";

interface BookReadingStatusPanelProps {
  /** Ключ книги для полки (String(book.id)) */
  bookId: string;
  bookData: Partial<ShelfBookData>;
  counts?: ReadingStatusCounts | null;
  /** Источник полёта обложки к кнопке «Полка» */
  coverRef?: RefObject<HTMLElement | null>;
  className?: string;
}

const STATUS_OPTIONS: Array<{
  status: ReadingVoteStatus;
  label: string;
  icon: string;
  countKey: keyof ReadingStatusCounts;
  countLabel: string;
  toastTitle: string;
}> = [
  {
    status: "want_to_read",
    label: "В планах",
    icon: "bookmark",
    countKey: "wantToRead",
    countLabel: "хотят",
    toastTitle: "Книга в планах",
  },
  {
    status: "reading",
    label: "Читаю",
    icon: "auto_stories",
    countKey: "reading",
    countLabel: "читают",
    toastTitle: "Книга читается",
  },
  {
    status: "read",
    label: "Прочел",
    icon: "check_circle",
    countKey: "read",
    countLabel: "прочли",
    toastTitle: "Книга прочитана",
  },
];

const COUNT_FORMATTER = new Intl.NumberFormat("ru-RU");

function formatCount(value: number): string {
  return COUNT_FORMATTER.format(Math.max(0, value));
}

export function BookReadingStatusPanel({
  bookId,
  bookData,
  counts,
  coverRef,
  className = "",
}: BookReadingStatusPanelProps) {
  const { shelf, slugShelf, setStatus } = useBookshelf();
  const current = shelfStatusFor(shelf ?? {}, slugShelf ?? {}, bookId, bookData);
  const onShelf = current !== null && current !== "anhol";

  const handleSelect = (option: (typeof STATUS_OPTIONS)[number]) => {
    // Отменить голос нельзя: повторный клик по активному статусу — no-op.
    if (current === option.status) return;
    flyToShelf(coverRef?.current ?? null);
    setStatus(bookId, option.status, bookData, {
      pulse: true,
      source: "book_page",
    });
    sileo.success({
      title: option.toastTitle,
      description: bookData.title
        ? `«${bookData.title}» на вашей полке`
        : undefined,
      duration: 2500,
    });
  };

  return (
    <div
      className={`bp-status-card w-full rounded-xl border border-(--bp-outline-variant)/60 bg-(--bp-surface-container)/60 p-3.5 backdrop-blur-xl flex flex-col gap-3 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="bp-font-label text-[12px] font-bold uppercase tracking-[0.06em] text-(--bp-on-surface-variant)">
          Отметить книгу
        </span>
        {onShelf && (
          <span className="inline-flex items-center gap-1 bp-font-mono text-[11px] font-semibold text-(--bp-success)">
            <Icon name="check_circle" className="text-[14px]" />
            На полке
          </span>
        )}
      </div>

      <div
        className="grid grid-cols-3 gap-1.5"
        role="group"
        aria-label="Статус чтения"
      >
        {STATUS_OPTIONS.map((option) => {
          const active = current === option.status;
          return (
            <button
              key={option.status}
              type="button"
              aria-pressed={active}
              onClick={() => handleSelect(option)}
              className={`group flex min-h-[60px] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border px-1 py-2 bp-font-label text-[12px] font-bold leading-4 transition-all duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--bp-primary) ${
                active
                  ? "border-transparent bg-(--bp-primary) text-(--bp-on-primary) shadow-[0_6px_18px_-6px_rgba(244,177,131,0.6)]"
                  : "border-(--bp-outline-variant) bg-(--bp-surface-container-low)/80 text-(--bp-on-surface-variant) hover:border-(--bp-primary)/60 hover:bg-(--bp-surface-container-high) hover:text-(--bp-on-surface)"
              }`}
            >
              <Icon
                name={option.icon}
                className={`text-[20px] transition-transform duration-150 ${
                  active ? "" : "group-hover:-translate-y-0.5"
                }`}
              />
              {option.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 border-t border-(--bp-outline-variant)/60 pt-2">
        {STATUS_OPTIONS.map((option, index) => (
          <span
            key={option.status}
            className="inline-flex items-baseline gap-1 bp-font-body text-[12px] leading-4 text-(--bp-on-surface-variant)"
          >
            {index > 0 && (
              <span aria-hidden="true" className="mr-1 text-(--bp-outline)">
                ·
              </span>
            )}
            <span className="bp-font-mono text-[13px] font-bold tabular-nums text-(--bp-on-surface)">
              {formatCount(counts?.[option.countKey] ?? 0)}
            </span>
            {option.countLabel}
          </span>
        ))}
      </div>

      {!onShelf && (
        <p className="bp-font-body text-center text-[12px] leading-4 text-(--bp-on-surface-variant)/80">
          Нажмите статус — книга появится на полке
        </p>
      )}
    </div>
  );
}

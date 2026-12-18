// src/pages/BookPage/BookReadingStatusPanel.tsx
// Блок «Статус чтения»: три кнопки (В планах / Читаю / Прочел),
// накопительные счётчики голосов и синхронизация с полкой.
// Повторное нажатие на активный статус ничего не делает — отменить голос
// нельзя, можно только сменить статус. «Анхол» не отображается в кнопках.
import type { RefObject } from "react";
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
  countKey: keyof ReadingStatusCounts;
  countLabel: string;
}> = [
  {
    status: "want_to_read",
    label: "В планах",
    countKey: "wantToRead",
    countLabel: "Хотят",
  },
  { status: "reading", label: "Читаю", countKey: "reading", countLabel: "Читают" },
  { status: "read", label: "Прочел", countKey: "read", countLabel: "Прочли" },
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

  const handleSelect = (status: ReadingVoteStatus) => {
    // Отменить голос нельзя: повторный клик по активному статусу — no-op.
    if (current === status) return;
    flyToShelf(coverRef?.current ?? null);
    setStatus(bookId, status, bookData, {
      pulse: true,
      source: "book_page",
    });
  };

  return (
    <div
      className={`bp-status-card w-full rounded-xl border border-(--bp-outline-variant)/60 bg-(--bp-surface-container)/60 p-3.5 backdrop-blur-xl flex flex-col gap-3 ${className}`}
    >
      <div className="flex items-center justify-between">
        <span className="bp-font-label text-[12px] font-bold uppercase tracking-[0.06em] text-(--bp-on-surface-variant)">
          Ваш статус чтения?
        </span>
        <span className="inline-flex items-center gap-1.5 bp-font-mono text-[12px] font-semibold text-(--bp-success)">
          <span
            className="h-2 w-2 rounded-full bg-(--bp-success) animate-pulse motion-reduce:animate-none"
            aria-hidden="true"
          />
          Live
        </span>
      </div>

      <div
        className="grid grid-cols-3 gap-1 rounded-md border border-(--bp-outline-variant)/60 bg-(--bp-surface-container-low)/70 p-1"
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
              onClick={() => handleSelect(option.status)}
              className={`bp-font-label rounded-sm py-1.5 text-[12px] font-bold leading-4 transition-colors ${
                active
                  ? "bg-(--bp-primary) text-(--bp-on-primary)"
                  : "text-(--bp-on-surface-variant) hover:text-(--bp-on-surface)"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-3 gap-2 border-t border-(--bp-outline-variant)/60 pt-2 text-center">
        {STATUS_OPTIONS.map((option) => (
          <div key={option.status} className="flex flex-col">
            <span className="bp-font-mono text-[16px] font-bold leading-6 text-(--bp-on-surface) tabular-nums">
              {formatCount(counts?.[option.countKey] ?? 0)}
            </span>
            <span className="bp-font-body text-[13px] leading-4.5 text-(--bp-on-surface-variant)">
              {option.countLabel}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// src/pages/BookPage/BookReadingCounters.tsx
// Счётчики статусов чтения под обложкой: «хотят / читают / прочли».
// Управления статусом здесь нет — за него отвечает разделённая кнопка полки
// в герое (спецификация §3.2), поэтому панель с тремя кнопками удалена.
import type { ReadingStatusCounts } from "@/lib/bookApi";

interface BookReadingCountersProps {
  counts?: ReadingStatusCounts | null;
  className?: string;
}

const COUNT_ITEMS: Array<{
  countKey: keyof ReadingStatusCounts;
  label: string;
  /** Подпись для скринридеров: «12 человек хотят прочитать» */
  srLabel: string;
}> = [
  {
    countKey: "wantToRead",
    label: "хотят",
    srLabel: "хотят прочитать",
  },
  {
    countKey: "reading",
    label: "читают",
    srLabel: "читают сейчас",
  },
  {
    countKey: "read",
    label: "прочли",
    srLabel: "прочли книгу",
  },
];

const COUNT_FORMATTER = new Intl.NumberFormat("ru-RU");

function formatCount(value: number): string {
  return COUNT_FORMATTER.format(Math.max(0, value));
}

export function BookReadingCounters({
  counts,
  className = "",
}: BookReadingCountersProps) {
  return (
    <div
      className={`flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 ${className}`}
      aria-label="Отметки читателей"
    >
      {COUNT_ITEMS.map((item, index) => (
        <span
          key={item.countKey}
          className="inline-flex items-baseline gap-1 bp-font-body text-[12px] leading-4 text-(--bp-on-surface-variant)"
        >
          {index > 0 && (
            <span aria-hidden="true" className="mr-1 text-(--bp-outline)">
              ·
            </span>
          )}
          <span className="bp-font-mono text-[13px] font-bold tabular-nums text-(--bp-on-surface)">
            {formatCount(counts?.[item.countKey] ?? 0)}
          </span>
          <span aria-hidden="true">{item.label}</span>
          <span className="sr-only">{item.srLabel}</span>
        </span>
      ))}
    </div>
  );
}

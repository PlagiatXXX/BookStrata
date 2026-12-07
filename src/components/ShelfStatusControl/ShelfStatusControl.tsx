import { BookOpen, Check, Heart } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { sileo } from "sileo";
import { useBookshelf } from "@/hooks/useBookshelf";
import type { ShelfBookData, ShelfStatus } from "@/lib/shelfApi";
import "./ShelfStatusControl.css";

export type ShelfStatusChange = (status: ShelfStatus | null) => void;

interface ShelfStatusControlProps {
  bookId: string;
  /** Данные книги для find-or-create на сервере (для книг вне каталога) */
  bookData?: Partial<ShelfBookData>;
  /** Оформление: themed — модалки/обычные страницы, glass — тёмная страница книги, comic — комикс-тема */
  variant?: "themed" | "glass" | "comic";
  /** Если задан — тост показывает родитель; иначе — стандартный тост компонента */
  onStatusChange?: ShelfStatusChange;
  /**
   * Одна кнопка вместо трёх статусов (страница книги): нет на полке —
   * добавляет в «Хочу прочитать», на полке — ведёт на /shelf менять статус.
   */
  addOnly?: boolean;
  className?: string;
  buttonClassName?: string;
}

const OPTIONS: Array<{
  status: ShelfStatus;
  icon: typeof Heart;
  analyticsKey: string;
  labels: Record<NonNullable<ShelfStatusControlProps["variant"]>, { inactive: string; active: string }>;
}> = [
  {
    status: "want_to_read",
    icon: Heart,
    analyticsKey: "cta.book.want_to_read",
    labels: {
      themed: { inactive: "Хочу прочитать", active: "Хочу прочитать" },
      glass: { inactive: "Хочу прочитать", active: "Уже в плане" },
      comic: { inactive: "+ Хочу прочитать", active: "Уже в плане" },
    },
  },
  {
    status: "reading",
    icon: BookOpen,
    analyticsKey: "cta.book.start_reading",
    labels: {
      themed: { inactive: "Читаю", active: "Читаю" },
      glass: { inactive: "Начать читать", active: "Читаю на полке" },
      comic: { inactive: "Начать читать", active: "Читаю на полке" },
    },
  },
  {
    status: "read",
    icon: Check,
    analyticsKey: "cta.book.mark_read",
    labels: {
      themed: { inactive: "Прочитано", active: "Прочитано" },
      glass: { inactive: "Прочитал", active: "Прочитано" },
      comic: { inactive: "Прочитал", active: "Прочитано" },
    },
  },
];

/**
 * Единый контрол «Моя полка» для книги: три статуса, клик по активному
 * снимает отметку. Всё идёт через BookshelfContext в полку
 * (сервер — для авторизованных, localStorage — для гостя).
 */
/** Оригинальная иконка «добавить на полку»: корешки книг на полке + плюс */
function ShelfAddIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3.5" y="6" width="3.5" height="14" rx="0.8" />
      <rect x="8.5" y="9" width="3.5" height="11" rx="0.8" />
      <rect x="13.5" y="4" width="3.5" height="16" rx="0.8" />
      <path d="M3 20.5h18" />
      <path d="M19.8 2.2v4M17.8 4.2h4" />
    </svg>
  );
}

export function ShelfStatusControl({
  bookId,
  bookData,
  variant = "themed",
  onStatusChange,
  addOnly = false,
  className = "",
  buttonClassName = "",
}: ShelfStatusControlProps) {
  const { shelf, toggleStatus } = useBookshelf();
  const navigate = useNavigate();
  const current: ShelfStatus | null = shelf[bookId] ?? null;
  const analyticsValue =
    variant === "glass" ? "A" : variant === "comic" ? "B" : undefined;

  const handleClick = (status: ShelfStatus) => {
    const removing = current === status;
    toggleStatus(bookId, status, bookData);
    if (onStatusChange) {
      onStatusChange(removing ? null : status);
      return;
    }
    // Добавление подсвечивает кнопку «Полка» в шапке (shelfAdditionPulse
    // из контекста) — тост для него не нужен. Снятие по-прежнему тостом:
    if (removing) {
      const title = bookData?.title ?? "Книга";
      sileo.success({
        title: "Отметка снята",
        description: `«${title}» убрана с полки`,
        duration: 3000,
      });
    }
  };

  if (addOnly) {
    const ActiveIcon = current
      ? (OPTIONS.find((option) => option.status === current)?.icon ?? Heart)
      : null;
    const activeLabel =
      current === "want_to_read"
        ? "Уже в плане"
        : current === "reading"
          ? "Читаю на полке"
          : "Прочитано";
    const buttonClass =
      variant === "comic"
        ? `bpc-btn bpc-font-comic ${current ? "bpc-btn--primary" : "bpc-btn--ghost"} ${buttonClassName}`
        : `shelf-status-control__btn${current ? " is-active" : ""} ${buttonClassName}`;
    return (
      <div className={`shelf-status-control shelf-status-control--${variant} ${className}`}>
        <button
          type="button"
          data-status={current ?? "want_to_read"}
          aria-pressed={current !== null}
          title={current ? "Открыть мою полку" : "Добавить на полку"}
          className={buttonClass}
          onClick={() => {
            if (current) {
              navigate("/shelf");
            } else {
              handleClick("want_to_read");
            }
          }}
          data-analytics={
            current
              ? OPTIONS.find((option) => option.status === current)?.analyticsKey
              : "cta.book.want_to_read"
          }
          data-analytics-value={analyticsValue}
        >
          {current && ActiveIcon ? (
            <ActiveIcon size={14} aria-hidden="true" fill="currentColor" />
          ) : (
            <ShelfAddIcon size={16} />
          )}
          {current ? activeLabel : variant === "comic" ? "+ На полку" : "На полку"}
        </button>
      </div>
    );
  }

  return (
    <div
      className={`shelf-status-control shelf-status-control--${variant} ${className}`}
      role="group"
      aria-label="Моя полка"
    >
      {OPTIONS.map(({ status, icon: Icon, analyticsKey, labels }) => {
        const active = current === status;
        const label = active ? labels[variant].active : labels[variant].inactive;
        const buttonClass =
          variant === "comic"
            ? `bpc-btn bpc-font-comic ${
                active ? "bpc-btn--primary" : "bpc-btn--ghost"
              } ${buttonClassName}`
            : `shelf-status-control__btn${active ? " is-active" : ""} ${buttonClassName}`;
        return (
          <button
            key={status}
            type="button"
            data-status={status}
            aria-pressed={active}
            className={buttonClass}
            onClick={() => handleClick(status)}
            data-analytics={analyticsValue ? analyticsKey : undefined}
            data-analytics-value={analyticsValue}
          >
            <Icon size={14} aria-hidden="true" fill={active ? "currentColor" : "none"} />
            {label}
          </button>
        );
      })}
    </div>
  );
}

import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useState, type RefObject } from "react";
import { sileo } from "sileo";
import { useBookshelf } from "@/hooks/useBookshelf";
import { flyToShelf } from "@/lib/flyToShelf";
import type { ShelfBookData, ShelfStatus } from "@/lib/shelfApi";
import { SHELF_STATUS_ICONS } from "@/lib/shelfStatusMeta";
import { shelfStatusFor } from "@/lib/shelfIdentity";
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
  /**
   * Разделённая кнопка страницы книги (спецификация §3.2): основная часть
   * ставит «Хочу прочитать» либо открывает меню смены статуса, стрелка
   * открывает тот же список. «Анхол» в меню не показывается.
   */
  split?: boolean;
  /**
   * Полёт обложки на полку при добавлении (как на рейтингах/топиках):
   * копия обложки летит в кнопку «Полка» в шапке. Только при постановке
   * статуса, снятие отметки полёт не запускает. Без prop — прежнее поведение.
   */
  flyOnAdd?: boolean;
  /** Элемент обложки — источник полёта; без него (или если размонтирован) летит сама кнопка */
  flySourceRef?: RefObject<HTMLElement | null>;
  className?: string;
  buttonClassName?: string;
}

const OPTIONS: Array<{
  status: ShelfStatus;
  icon: LucideIcon;
  analyticsKey: string;
  labels: Record<
    NonNullable<ShelfStatusControlProps["variant"]>,
    { inactive: string; active: string }
  >;
}> = [
  {
    status: "want_to_read",
    icon: SHELF_STATUS_ICONS.want_to_read,
    analyticsKey: "cta.book.want_to_read",
    labels: {
      themed: { inactive: "Хочу прочитать", active: "Хочу прочитать" },
      glass: { inactive: "Хочу прочитать", active: "Уже в плане" },
      comic: { inactive: "+ Хочу прочитать", active: "Уже в плане" },
    },
  },
  {
    status: "reading",
    icon: SHELF_STATUS_ICONS.reading,
    analyticsKey: "cta.book.start_reading",
    labels: {
      themed: { inactive: "Читаю", active: "Читаю" },
      glass: { inactive: "Начать читать", active: "Читаю на полке" },
      comic: { inactive: "Начать читать", active: "Читаю на полке" },
    },
  },
  {
    status: "anhol",
    icon: SHELF_STATUS_ICONS.anhol,
    analyticsKey: "cta.book.anhol",
    labels: {
      themed: { inactive: "Анхол", active: "Анхол" },
      glass: { inactive: "В анхол", active: "В анхоле" },
      comic: { inactive: "Анхол", active: "В анхоле" },
    },
  },
  {
    status: "read",
    icon: SHELF_STATUS_ICONS.read,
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
/** Подписи пунктов меню разделённой кнопки (спецификация §3.2: «Прочёл») */
const SPLIT_MENU_LABELS: Record<ShelfStatus, string> = {
  want_to_read: "Хочу прочитать",
  reading: "Читаю",
  read: "Прочёл",
  anhol: "Анхол",
};

/** Подпись основной части разделённой кнопки, когда статус уже есть */
const SPLIT_ACTIVE_LABELS: Record<ShelfStatus, string> = {
  want_to_read: "Уже в плане",
  reading: "Читаю на полке",
  read: "Прочитано",
  anhol: "В анхоле",
};

const ADDED_STATUS_TEXT: Record<ShelfStatus, string> = {
  want_to_read: "в планах прочитать",
  reading: "в «Читаю»",
  read: "прочитано",
  anhol: "в «Анхоле»",
};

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
  split = false,
  flyOnAdd = false,
  flySourceRef,
  className = "",
  buttonClassName = "",
}: ShelfStatusControlProps) {
  const { shelf, slugShelf, toggleStatus, isLoading, isSaving } =
    useBookshelf();
  const saving = isSaving?.(bookId, bookData);
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const current = shelfStatusFor(shelf, slugShelf, bookId, bookData);
  const analyticsValue =
    variant === "glass" ? "A" : variant === "comic" ? "B" : undefined;

  const handleClick = (status: ShelfStatus, sourceEl?: HTMLElement | null) => {
    const removing = current === status;
    // Полёт обложки — только при добавлении и только где явно включён (страница книги)
    if (flyOnAdd && !removing) {
      flyToShelf(flySourceRef?.current ?? sourceEl ?? null);
    }
    // Пульс кнопки «Полка» в шапке — только при добавлении со страницы книги (addOnly)
    toggleStatus(
      bookId,
      status,
      bookData,
      addOnly || split
        ? { pulse: true, source: "book_page" }
        : { source: "book_modal" },
    );
    if (onStatusChange) {
      onStatusChange(removing ? null : status);
      return;
    }
    const title = bookData?.title ?? "Книга";
    if (removing) {
      sileo.success({
        title: "Отметка снята",
        description: `«${title}» убрана с полки`,
        duration: 3000,
      });
    } else if (!addOnly) {
      sileo.success({
        title: current ? "Статус изменён" : "Добавлено на полку",
        description: `«${title}» — ${ADDED_STATUS_TEXT[status]}`,
        duration: 3000,
      });
    }
  };

  if (isLoading)
    return (
      <button type="button" className="shelf-status-control__btn" disabled>
        Загрузка полки…
      </button>
    );

  if (addOnly) {
    const ActiveIcon = current
      ? (OPTIONS.find((option) => option.status === current)?.icon ?? SHELF_STATUS_ICONS.want_to_read)
      : null;
    const activeLabel =
      current === "want_to_read"
        ? "Уже в плане"
        : current === "reading"
          ? "Читаю на полке"
          : current === "anhol"
            ? "В анхоле"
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
          onClick={(event) => {
            if (current) {
              navigate("/shelf");
            } else {
              handleClick("want_to_read", event.currentTarget);
            }
          }}
          data-analytics={current ? "nav.book.open_shelf" : "cta.book.want_to_read"}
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

  // Разделённая кнопка страницы книги: основная часть добавляет «Хочу прочитать»
  // или открывает меню смены статуса, стрелка — тот же список (спецификация §3.2).
  // В меню только три статуса и «Убрать с полки»; «Анхол» здесь не предлагаем.
  if (split) {
    const currentOption = current
      ? OPTIONS.find((option) => option.status === current)
      : null;
    const ActiveIcon = currentOption?.icon ?? null;
    const activeLabel = current ? SPLIT_ACTIVE_LABELS[current] : null;
    const buttonClass =
      variant === "comic"
        ? `bpc-btn bpc-font-comic ${current ? "bpc-btn--primary" : "bpc-btn--ghost"} ${buttonClassName}`
        : `shelf-status-control__btn${current ? " is-active" : ""} ${buttonClassName}`;
    const splitOptions = OPTIONS.filter((option) => option.status !== "anhol");
    const menu = menuOpen && (
      <>
        <div
          className="fixed inset-0 z-40"
          aria-hidden="true"
          onClick={() => setMenuOpen(false)}
        />
        <div
          role="menu"
          aria-label="Статус книги на полке"
          className="shelf-status-menu shelf-status-menu--below"
        >
          {splitOptions.map(({ status, icon: OptionIcon }) => {
            const active = current === status;
            return (
              <button
                key={status}
                type="button"
                role="menuitemradio"
                disabled={saving}
                aria-checked={active}
                className={`shelf-status-menu__item${active ? " is-active" : ""}`}
                onClick={(event) => {
                  if (!active) handleClick(status, event.currentTarget);
                  setMenuOpen(false);
                }}
              >
                <OptionIcon
                  size={14}
                  aria-hidden="true"
                  fill={active ? "currentColor" : "none"}
                />
                {SPLIT_MENU_LABELS[status]}
                {active && (
                  <Check size={14} aria-hidden="true" className="ml-auto" />
                )}
              </button>
            );
          })}
          {current && (
            <button
              type="button"
              role="menuitem"
              disabled={saving}
              className="shelf-status-menu__item shelf-status-menu__remove"
              onClick={(event) => {
                handleClick(current, event.currentTarget);
                setMenuOpen(false);
              }}
            >
              Убрать с полки
            </button>
          )}
        </div>
      </>
    );

    return (
      <div
        className={`shelf-status-control shelf-status-control--${variant} shelf-status-control--split ${className}`}
      >
        <button
          type="button"
          data-status={current ?? "want_to_read"}
          aria-pressed={current !== null}
          title={current ? "Изменить статус на полке" : "Добавить на полку"}
          className={buttonClass}
          onClick={(event) => {
            if (current) {
              setMenuOpen((open) => !open);
            } else {
              handleClick("want_to_read", event.currentTarget);
            }
          }}
          data-analytics={current ? "cta.book.shelf_menu" : "cta.book.want_to_read"}
          data-analytics-value={analyticsValue}
        >
          {current && ActiveIcon ? (
            <ActiveIcon size={14} aria-hidden="true" fill="currentColor" />
          ) : (
            <ShelfAddIcon size={16} />
          )}
          {current
            ? activeLabel
            : variant === "comic"
              ? "+ Хочу прочитать"
              : "Хочу прочитать"}
        </button>
        <div className="shelf-status-control__anchor">
          <button
            type="button"
            aria-label="Статус на полке"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            disabled={saving}
            className={`shelf-status-control__arrow${current ? " is-active" : ""}`}
            onClick={() => setMenuOpen((open) => !open)}
            data-analytics="cta.book.shelf_menu"
            data-analytics-value={analyticsValue}
          >
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={`transition-transform ${menuOpen ? "rotate-180" : ""}`}
            />
          </button>
          {menu}
        </div>
      </div>
    );
  }

  // Компактный дропдаун для модалок (themed): один статус — кнопка, все — в меню.
  // В футере модалки редактора четыре кнопки перегружают ряд; меню экономит место.
  if (variant === "themed") {
    const CurrentIcon = current
      ? OPTIONS.find((option) => option.status === current)?.icon
      : null;
    const currentLabel = current
      ? OPTIONS.find((option) => option.status === current)?.labels.themed
          .active
      : null;
    return (
      <div className={`relative ${className}`}>
        <button
          type="button"
          aria-haspopup="menu"
          disabled={saving}
          aria-expanded={menuOpen}
          className={`shelf-status-control__btn${current ? " is-active" : ""}`}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {current && CurrentIcon ? (
            <CurrentIcon size={14} aria-hidden="true" fill="currentColor" />
          ) : (
            <ShelfAddIcon size={16} />
          )}
          {currentLabel ?? "На полку"}
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`transition-transform ${menuOpen ? "rotate-180" : ""}`}
          />
        </button>
        {menuOpen && (
          <>
            <div
              className="fixed inset-0 z-40"
              aria-hidden="true"
              onClick={() => setMenuOpen(false)}
            />
            <div
              role="menu"
              aria-label="Статус книги на полке"
              className="shelf-status-menu"
            >
              {OPTIONS.map(({ status, icon: Icon, labels }) => {
                const active = current === status;
                return (
                  <button
                    key={status}
                    type="button"
                    role="menuitemradio"
                    disabled={saving}
                    aria-checked={active}
                    className={`shelf-status-menu__item${active ? " is-active" : ""}`}
                    onClick={(event) => {
                      if (!active) handleClick(status, event.currentTarget);
                      setMenuOpen(false);
                    }}
                  >
                    <Icon
                      size={14}
                      aria-hidden="true"
                      fill={active ? "currentColor" : "none"}
                    />
                    {labels.themed.inactive}
                    {active && (
                      <Check size={14} aria-hidden="true" className="ml-auto" />
                    )}
                  </button>
                );
              })}
              {current && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={saving}
                  className="shelf-status-menu__item shelf-status-menu__remove"
                  onClick={(event) => {
                    handleClick(current, event.currentTarget);
                    setMenuOpen(false);
                  }}
                >
                  Убрать с полки
                </button>
              )}
            </div>
          </>
        )}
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
        const label = active
          ? labels[variant].active
          : labels[variant].inactive;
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
            onClick={(event) => handleClick(status, event.currentTarget)}
            disabled={saving}
            data-analytics={analyticsValue ? analyticsKey : undefined}
            data-analytics-value={analyticsValue}
          >
            <Icon
              size={14}
              aria-hidden="true"
              fill={active ? "currentColor" : "none"}
            />
            {label}
          </button>
        );
      })}
    </div>
  );
}

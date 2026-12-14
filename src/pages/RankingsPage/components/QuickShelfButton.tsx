import type { CSSProperties, MouseEvent, RefObject } from "react";
import { useNavigate } from "react-router-dom";
import { BookmarkPlus } from "lucide-react";
import type { ShelfBookData, ShelfStatus } from "@/lib/shelfApi";
import { useQuickShelf } from "../hooks/useQuickShelf";
import { SHELF_STATUS_ICONS, SHELF_STATUS_LABELS } from "@/lib/shelfStatusMeta";

interface QuickShelfButtonProps {
  bookKey: string;
  bookData: Partial<ShelfBookData>;
  /** Элемент обложки, из которого «вылетает» книга */
  sourceRef?: RefObject<HTMLElement | null>;
  size?: "xs" | "md";
  tabIndex?: number;
  className?: string;
}

const SIZES = {
  xs: { box: "w-6 h-6", icon: 12 },
  md: { box: "w-9 h-9", icon: 16 },
} as const;

/** Цвета статусов для быстрой кнопки (значения из reference shelfStatusMeta) */
const STATUS_COLORS: Record<ShelfStatus, string> = {
  want_to_read: "#ecb2ff",
  reading: "#00dbe9",
  anhol: "#ff7a45",
  read: "#3ddc97",
};

/** Статусы с залитой иконкой */
const FILLED_STATUSES: ReadonlySet<ShelfStatus> = new Set(["want_to_read", "anhol"]);

/**
 * Круглая кнопка на обложке.
 * Нет на полке → «Хочу прочитать» + полёт на полку.
 * Уже на полке → показывает статус, клик ведёт на /shelf (как addOnly в ShelfStatusControl).
 */
export function QuickShelfButton({
  bookKey,
  bookData,
  sourceRef,
  size = "md",
  tabIndex,
  className = "",
}: QuickShelfButtonProps) {
  const navigate = useNavigate();
  const { getStatus, addToShelf, isLoading } = useQuickShelf();

  const status = getStatus(bookKey, bookData.slug);
  const Icon = status ? SHELF_STATUS_ICONS[status] : BookmarkPlus;
  const title = bookData.title || "Книга";
  const label = status
    ? `«${title}» на полке — ${SHELF_STATUS_LABELS[status]}. Открыть полку`
    : `${SHELF_STATUS_LABELS.want_to_read}: «${title}»`;

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    // Кнопка лежит поверх ссылок карточки — не даём кликам уйти в навигацию
    event.preventDefault();
    event.stopPropagation();
    if (status) {
      navigate("/shelf");
      return;
    }
    addToShelf(bookKey, bookData, sourceRef?.current ?? event.currentTarget);
  };

  const { box, icon } = SIZES[size];
  const style = status ? ({ "--status-color": STATUS_COLORS[status] } as CSSProperties) : undefined;

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isLoading}
      aria-label={label}
      title={label}
      tabIndex={tabIndex}
      data-status={status ?? undefined}
      data-analytics={status ? "rankings.quick_shelf.open" : "rankings.quick_shelf.add"}
      className={`rk-quick-shelf ${box} ${status ? "is-on-shelf" : ""} ${className}`}
      style={style}
    >
      {/* key по статусу — иконка «выпрыгивает» в момент добавления */}
      <span key={status ?? "none"} className={`inline-flex ${status ? "rk-pop" : ""}`}>
        <Icon size={icon} aria-hidden="true" fill={status && FILLED_STATUSES.has(status) ? "currentColor" : "none"} />
      </span>
    </button>
  );
}

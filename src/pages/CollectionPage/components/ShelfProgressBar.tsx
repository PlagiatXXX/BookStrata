interface ShelfProgressBarProps {
  markedCount: number;
  plannedCount: number;
  totalBooks: number;
  shelfFilter: "all" | "planned";
  onShelfFilterChange: (filter: "all" | "planned") => void;
}

/**
 * Компактная строка над тир-листом: прогресс «Отмечено N из X»
 * и фильтр «Все / В планах» (заменяет большую карточку InteractiveShelfBlock
 * в новом рабочем пространстве коллекции).
 */
export function ShelfProgressBar({
  markedCount,
  plannedCount,
  totalBooks,
  shelfFilter,
  onShelfFilterChange,
}: ShelfProgressBarProps) {
  const progressPercent =
    totalBooks > 0 ? Math.round((markedCount / totalBooks) * 100) : 0;

  return (
    <div className="collection-shelf-bar">
      <div className="collection-shelf-bar__progress">
        <span className="collection-shelf-bar__label">
          Отмечено: {markedCount} из {totalBooks}
        </span>
        <div className="collection-progress-track">
          <div
            className="collection-progress-fill"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>
      <div className="collection-shelf-bar__filters">
        <button
          type="button"
          aria-pressed={shelfFilter === "all"}
          className={`collection-filter-chip${shelfFilter === "all" ? " collection-filter-chip--active" : ""}`}
          onClick={() => onShelfFilterChange("all")}
        >
          Все
        </button>
        <button
          type="button"
          aria-pressed={shelfFilter === "planned"}
          className={`collection-filter-chip${shelfFilter === "planned" ? " collection-filter-chip--active" : ""}`}
          onClick={() => onShelfFilterChange("planned")}
        >
          В планах ({plannedCount})
        </button>
      </div>
    </div>
  );
}

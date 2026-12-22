import { useMemo, useRef, useState } from "react";
import {
  BookOpen,
  BookmarkCheck,
  BookmarkPlus,
  ChevronRight,
  RefreshCw,
  Star,
} from "lucide-react";
import type { Book } from "@/types";
import { proxyImageUrl } from "@/utils/imageProxy";
import { flyToShelf } from "@/lib/flyToShelf";
import { getTextColorForBackground } from "@/utils/colorUtils";
import { BookCoverPlaceholder } from "@/components/BookCoverPlaceholder/BookCoverPlaceholder";
import { formatGuideRating, truncateBookAnnotation } from "../bookText";

export interface SpreadTier {
  title: string;
  color: string;
}

interface BookSpreadInspectorProps {
  book: Book;
  tier?: SpreadTier | null;
  isOnShelf: boolean;
  onToggleShelf: (book: Book) => void;
  onViewBook: (book: Book) => void;
  /** «Другая книга» в карточке — случайная книга коллекции */
  onRandomBook?: () => void;
  className?: string;
}

type SpreadTabId = "plot" | "quote" | "audience";

interface SpreadTab {
  id: SpreadTabId;
  label: string;
  text: string;
}

const DEFAULT_TIER_COLOR = "#f59e0b";

/**
 * «Разворот» выбранной книги (карточка по референсу):
 * слева — ярус, рейтинг, обложка и кнопка «На полку»;
 * справа — заголовок, автор, вкладки «Сюжет / Цитата / Кому зайдёт»
 * и навигация «Перелистнуть / Другая книга». Вкладки — только при наличии данных.
 */
export function BookSpreadInspector({
  book,
  tier,
  isOnShelf,
  onToggleShelf,
  onViewBook,
  onRandomBook,
  className = "",
}: BookSpreadInspectorProps) {
  const tabs = useMemo<SpreadTab[]>(() => {
    const result: SpreadTab[] = [];
    const description = book.description?.trim();
    const quote = book.quote?.trim();
    const audience = book.targetAudience?.trim();
    if (description) result.push({ id: "plot", label: "Сюжет", text: description });
    if (quote) result.push({ id: "quote", label: "Цитата", text: quote });
    if (audience) result.push({ id: "audience", label: "Кому зайдёт", text: audience });
    return result;
  }, [book.description, book.quote, book.targetAudience]);

  // Активная вкладка привязана к книге: при смене книги сбрасывается на первую
  const [tabState, setTabState] = useState<{ bookId: string; tab: SpreadTabId } | null>(null);
  const activeTabId: SpreadTabId | undefined =
    tabState && tabState.bookId === book.id && tabs.some((t) => t.id === tabState.tab)
      ? tabState.tab
      : tabs[0]?.id;
  const activeTabIndex = tabs.findIndex((t) => t.id === activeTabId);
  const activeTab = tabs[activeTabIndex];

  const tierColor = tier?.color || DEFAULT_TIER_COLOR;
  const tierTextColor = getTextColorForBackground(tierColor);
  const hasRating = book.rating != null && book.rating > 0;
  const coverSrc = book.coverImageUrl ? proxyImageUrl(book.coverImageUrl) : "";

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const nextIndex =
      event.key === "ArrowRight"
        ? (index + 1) % tabs.length
        : (index - 1 + tabs.length) % tabs.length;
    const nextTab = tabs[nextIndex];
    if (!nextTab) return;
    setTabState({ bookId: book.id, tab: nextTab.id });
    const tablist = event.currentTarget.parentElement;
    const nextButton = tablist?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex];
    nextButton?.focus();
  };

  const handleFlipPage = () => {
    if (tabs.length < 2) return;
    const nextTab = tabs[(activeTabIndex + 1) % tabs.length];
    if (nextTab) setTabState({ bookId: book.id, tab: nextTab.id });
  };

  const coverRef = useRef<HTMLDivElement | null>(null);

  const handleShelfClick = () => {
    // Штатный паттерн: при добавлении обложка летит в кнопку «Полка» в шапке
    if (!isOnShelf) flyToShelf(coverRef.current);
    onToggleShelf(book);
  };

  return (
    <article className={`book-spread collection-glass-card ${className}`}>
      <span className="book-spread__ribbon" aria-hidden="true" />
      <div key={book.id} className="book-spread__body">
        {/* Левая часть: ярус, рейтинг, обложка, кнопка полки */}
        <div className="book-spread__left">
          <div className="book-spread__top">
            {tier?.title && (
              <span
                className="book-spread__tier"
                style={{ backgroundColor: tierColor, color: tierTextColor }}
              >
                {tier.title}
              </span>
            )}
            {hasRating && (
              <span
                className="book-spread__rating"
                aria-label={`Рейтинг книги ${formatGuideRating(book.rating as number)}`}
              >
                <Star size={13} aria-hidden="true" fill="currentColor" />
                {formatGuideRating(book.rating as number)}
              </span>
            )}
          </div>

          <div className="book-spread__cover" ref={coverRef}>
            {coverSrc ? (
              <img src={coverSrc} alt={`Обложка книги «${book.title}»`} loading="lazy" />
            ) : (
              <BookCoverPlaceholder compact />
            )}
          </div>

          <button
            type="button"
            className={`book-spread__shelf-btn${isOnShelf ? " book-spread__shelf-btn--saved" : ""}`}
            aria-pressed={isOnShelf}
            onClick={handleShelfClick}
          >
            {isOnShelf ? (
              <BookmarkCheck size={16} aria-hidden="true" />
            ) : (
              <BookmarkPlus size={16} aria-hidden="true" />
            )}
            <span>{isOnShelf ? "На полке" : "На полку"}</span>
          </button>
        </div>

        {/* Правая часть: страница разворота */}
        <div className="book-spread__right">
          <div className="book-spread__eyebrow">
            <span>Разворот книги</span>
            {tabs.length > 1 && (
              <span className="book-spread__page-indicator" aria-live="polite">
                Стр. {activeTabIndex + 1} / {tabs.length}
              </span>
            )}
          </div>

          <div>
            <h2 className="book-spread__title">{book.title}</h2>
            <div className="book-spread__byline">
              {book.author}
              {book.genre ? ` · ${book.genre}` : ""}
            </div>
          </div>

          {tabs.length > 1 && (
            <div className="book-spread__tabs" role="tablist" aria-label="Разделы книги">
              {tabs.map((tab, index) => {
                const isActive = tab.id === activeTabId;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    id={`spread-tab-${tab.id}`}
                    aria-selected={isActive}
                    aria-controls="spread-tabpanel"
                    tabIndex={isActive ? 0 : -1}
                    className={`book-spread__tab${isActive ? " book-spread__tab--active" : ""}`}
                    onClick={() => setTabState({ bookId: book.id, tab: tab.id })}
                    onKeyDown={(event) => handleTabKeyDown(event, index)}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          {activeTab && (
            <div
              key={`${book.id}-${activeTab.id}`}
              id="spread-tabpanel"
              role="tabpanel"
              aria-labelledby={tabs.length > 1 ? `spread-tab-${activeTab.id}` : undefined}
              className="book-spread__page"
            >
              {activeTab.id === "quote" ? (
                <p className="book-spread__text book-spread__text--quote">
                  «{activeTab.text}»
                </p>
              ) : (
                <p className="book-spread__text">
                  {activeTab.id === "plot"
                    ? truncateBookAnnotation(activeTab.text)
                    : activeTab.text}
                </p>
              )}
            </div>
          )}

          {tabs.length === 0 && (
            <p className="book-spread__text book-spread__text--muted">
              Описание книги скоро появится.
            </p>
          )}

          <div className="book-spread__nav">
            {tabs.length > 1 && (
              <button type="button" className="book-spread__nav-btn" onClick={handleFlipPage}>
                <BookOpen size={16} aria-hidden="true" />
                <span>Перелистнуть</span>
              </button>
            )}
            <button
              type="button"
              className="book-spread__nav-btn"
              onClick={() => onViewBook(book)}
            >
              <span>Подробнее о книге</span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
            {onRandomBook && (
              <button
                type="button"
                className="book-spread__nav-btn book-spread__nav-btn--accent"
                onClick={onRandomBook}
              >
                <RefreshCw size={16} aria-hidden="true" />
                <span>Другая книга</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

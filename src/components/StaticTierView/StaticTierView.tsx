import { memo } from "react";
import type { Tier, Book } from "@/types";
import type { ShelfStatus } from "@/lib/shelfApi";
import { TierLabel } from "@/ui/TierLabel";
import { BookCover } from "@/ui/BookCover";
import "./StaticTierView.css";

interface StaticTierViewProps {
  tiers: Record<string, Tier>;
  tierOrder: string[];
  books: Record<string, Book>;
  onViewBook?: (book: Book) => void;
  filterGenre?: string | null;
  statuses?: Record<string, ShelfStatus>;
  unrankedBookIds?: string[];
  /** Фаза 5.3: published-книги становятся ссылками на /books/{slug} */
  linkToBook?: boolean;
  /**
   * Режим выбора книги для разворота-инспектора: клик по обложке выбирает
   * книгу вместо перехода на страницу книги / открытия модалки.
   */
  onSelectBook?: (book: Book) => void;
  /** id выбранной книги (подсветка активной обложки) */
  selectedBookId?: string;
}

function matchesGenre(book: Book, genre: string | null | undefined): boolean {
  if (!genre) return true;
  if (!book.genre) return false;
  return book.genre.toLowerCase() === genre.toLowerCase();
}

export const StaticTierView = memo(({
  tiers,
  tierOrder,
  books,
  onViewBook,
  filterGenre,
  statuses,
  unrankedBookIds,
  linkToBook = false,
  onSelectBook,
  selectedBookId,
}: StaticTierViewProps) => {
  const unrankedBooks = unrankedBookIds
    ?.map((bookId) => books[bookId])
    .filter(Boolean)
    .filter((book) => matchesGenre(book, filterGenre)) ?? [];

  const renderBook = (book: Book, priority: boolean) => {
    if (!onSelectBook) {
      return (
        <BookCover
          key={book.id}
          book={book}
          isDraggable={false}
          onView={onViewBook}
          shelfStatus={statuses?.[book.id] ?? null}
          linkToBook={linkToBook}
          priority={priority}
        />
      );
    }

    const isSelected = selectedBookId === book.id;
    const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      onSelectBook(book);
    };

    return (
      <div
        key={book.id}
        role="button"
        tabIndex={0}
        aria-label={`Выбрать книгу «${book.title}»`}
        aria-pressed={isSelected}
        className={`static-tier-view__book-btn${isSelected ? " static-tier-view__book-btn--selected" : ""}`}
        onClick={() => onSelectBook(book)}
        onKeyDown={handleKeyDown}
      >
        <BookCover
          book={book}
          isDraggable={false}
          shelfStatus={statuses?.[book.id] ?? null}
          linkToBook={false}
          priority={priority}
        />
      </div>
    );
  };

  return (
    <div className="static-tier-view static-tier-view--mobile-stacked">
      <div className="flex flex-col">
        {tierOrder.map((tierId, tierIndex) => {
          const tier = tiers[tierId];
          if (!tier) return null;

          const tierBooks = tier.bookIds
            .map((bookId) => books[bookId])
            .filter(Boolean)
            .filter((book) => matchesGenre(book, filterGenre));

          return (
            <div key={tier.id} className="nb-tier-row group relative flex">
              <TierLabel
                tierId={tier.id}
                title={tier.title}
                color={tier.color}
                labelSize={tier.labelSize}
                labelWeight={tier.labelWeight}
                labelStyle={tier.labelStyle}
                labelColor={tier.labelColor}
              />
              <div className="nb-book-track relative flex flex-1 flex-wrap content-start items-center transition-colors">
                {tierBooks.map((book, bookIndex) =>
                  // Первые 6 книг первого tier'а — fetchpriority="high" (above the fold)
                  renderBook(book, tierIndex === 0 && bookIndex < 6),
                )}
                {tierBooks.length === 0 && (
                  <div className="w-full h-full pointer-events-none" />
                )}
              </div>
            </div>
          );
        })}

        {/* Unranked books section */}
        {unrankedBooks.length > 0 && (
          <div className="nb-tier-row group relative flex">
            <TierLabel
              tierId="__unranked__"
              title="Без уровня"
              color="transparent"
            />
            <div className="nb-book-track relative flex flex-1 flex-wrap content-start items-center transition-colors">
              {unrankedBooks.map((book) => renderBook(book, false))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

StaticTierView.displayName = "StaticTierView";

import { memo } from "react";
import { SortableContext, rectSortingStrategy } from "@dnd-kit/sortable";
import { useDndContext, useDroppable } from "@dnd-kit/core";
import { Plus, Search, BookMarked } from "lucide-react";
import type { Book } from "@/types";
import { SortableBookCover } from "@/components/SortableBookCover/SortableBookCover";

import { BookCounter } from "@/components/BookCounter/BookCounter";
import { UNRANKED_AREA_ID } from "@/constants/dnd";

interface UnrankedItemsProps {
  books: Book[];
  booksCount?: number;
  onDeleteBook?: (bookId: string) => void;
  onEditBook?: (book: Book) => void;
  onViewBook?: (book: Book) => void;
  onQuickMoveBook?: (book: Book) => void;
  onFindBook?: () => void;
  onImportFromLiveLib?: () => void;
  shelfBooksCount?: number;
  onImportFromShelf?: () => void;
  isImportingFromShelf?: boolean;
  /** Фаза 5.3: published-книги становятся ссылками на /books/{slug} (read-only просмотр) */
  linkToBook?: boolean;
  /** Скрыть заголовок «Книги без рейтинга» и счётчик (режим стрим) */
  hideHeader?: boolean;
}

export const UnrankedItems = memo(
  ({ books, booksCount, onDeleteBook, onEditBook, onViewBook, onQuickMoveBook, onFindBook, onImportFromLiveLib, shelfBooksCount = 0, onImportFromShelf, isImportingFromShelf = false, linkToBook = false, hideHeader = false }: UnrankedItemsProps) => {
    const { over } = useDndContext();
    const { setNodeRef, isOver, active } = useDroppable({
      id: UNRANKED_AREA_ID,
      data: {
        type: "book",
        containerId: UNRANKED_AREA_ID,
      },
    });

    const displayBooksCount = booksCount ?? books.length;
    const isBookDropTarget = isOver && active?.data.current?.type === "book";
    const showEndInsertIndicator =
      isBookDropTarget && over?.id === UNRANKED_AREA_ID;

    return (
      <div
        ref={setNodeRef}
        className={`nb-sidebar mt-10 flex flex-col text-white ${
          isBookDropTarget ? "nb-sidebar-drop-target" : ""
        }`}
      >
        <span className="mb-1 block text-center text-[10px] font-semibold uppercase tracking-wider text-(--theme-text-muted)/40 select-none">
          bookstrata.ru
        </span>

        {!hideHeader && (
          <div className="nb-section-header">
            <h3 className="nb-label-md text-(--theme-accent-primary)">
              Книги без рейтинга
            </h3>
          </div>
        )}

        <div className="p-4">
          {books.length === 0 && onFindBook ? (
            <div className="flex flex-col items-center justify-center gap-3 py-5 text-center">
              {displayBooksCount === 0 ? (
                <>
                  <p className="max-w-md text-sm leading-relaxed text-(--theme-text-muted)">
                    В тир-листе пока нет книг — найдите их в каталоге или загрузите свои обложки, а затем перетащите на полки.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={onFindBook}
                      className="nb-btn-primary inline-flex min-h-11 w-full items-center justify-center gap-2 px-5 py-2.5 sm:w-auto"
                    >
                      <Search size={18} />
                      <span>{onImportFromLiveLib ? 'Найти книгу' : 'Найти и добавить книги'}</span>
                    </button>
                    {onImportFromLiveLib && (
                      <button
                        type="button"
                        onClick={onImportFromLiveLib}
                        className="nb-btn-secondary inline-flex min-h-11 w-full items-center justify-center px-5 py-2.5 sm:w-auto"
                      >
                        Импортировать из LiveLib
                      </button>
                    )}
                    {shelfBooksCount > 0 && onImportFromShelf && (
                      <button
                        type="button"
                        onClick={onImportFromShelf}
                        disabled={isImportingFromShelf}
                        className="nb-btn-secondary inline-flex min-h-11 w-full items-center justify-center gap-2 px-5 py-2.5 sm:w-auto disabled:opacity-50"
                      >
                        <BookMarked size={18} />
                        <span>
                          {isImportingFromShelf
                            ? "Загрузка..."
                            : `Загрузить с Полки (${shelfBooksCount})`}
                        </span>
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <p className="text-xs text-(--theme-text-muted)">
                    Все книги расставлены по полкам.
                  </p>
                  <button
                    type="button"
                    onClick={onFindBook}
                    className="nb-btn-secondary inline-flex min-h-10 items-center justify-center gap-1.5 px-4 py-2 text-xs"
                  >
                    <Plus size={16} />
                    <span>Добавить ещё книги</span>
                  </button>
                </>
              )}
            </div>
          ) : (
            <SortableContext
              id={UNRANKED_AREA_ID}
              items={books.map((b) => `book-${b.id}`)}
              strategy={rectSortingStrategy}
            >
              <div className="nb-unranked-track relative flex flex-wrap gap-3">
                {showEndInsertIndicator ? (
                  <div
                    className="nb-book-track-end-indicator"
                    aria-hidden="true"
                  />
                ) : null}
                {books.map((book) => (
                  <SortableBookCover
                    key={book.id}
                    book={book}
                    onDelete={onDeleteBook}
                    onEdit={onEditBook}
                    onView={onViewBook}
                    onQuickMove={onQuickMoveBook}
                    linkToBook={linkToBook}
                    containerId={UNRANKED_AREA_ID}
                  />
                ))}
              </div>
            </SortableContext>
          )}

          <div className="mt-8">
            {!hideHeader && <BookCounter booksCount={displayBooksCount} />}
          </div>
        </div>
      </div>
    );
  },
);

UnrankedItems.displayName = "UnrankedItems";

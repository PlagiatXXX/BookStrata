import { useState, useEffect } from "react";
import { BookOpen, Check, Heart, Search, X } from "lucide-react";
import { Modal } from "@/ui/Modal";
import { Spinner } from "@/components/Spinner";
import { useBookSearch } from "@/hooks/useBookSearch";
import { useBookshelf } from "@/hooks/useBookshelf";
import type { OpenLibraryBook } from "@/lib/bookSearchApi";
import type { ShelfStatus } from "@/lib/shelfApi";
import { sileo } from "sileo";

interface ShelfBookSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function getBookShelfKey(book: OpenLibraryBook): string {
  if (book.source === "bookstrata" && book.externalId) {
    return String(book.externalId);
  }
  return book.openLibraryKey;
}

export function ShelfBookSearchModal({
  isOpen,
  onClose,
}: ShelfBookSearchModalProps) {
  const [query, setQuery] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const { search, results, isLoading, clearResults } = useBookSearch({
    cacheEnabled: true,
  });
  const { shelf, toggleStatus } = useBookshelf();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const handleClose = () => {
    setQuery("");
    setHasSearched(false);
    clearResults();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    setHasSearched(true);
    await search(trimmed);
  };

  const handleToggle = (book: OpenLibraryBook, status: ShelfStatus) => {
    const key = getBookShelfKey(book);
    const isRemoving = shelf[key] === status;
    toggleStatus(key, status, {
      title: book.title,
      author: book.author || undefined,
      coverImageUrl: book.coverUrlLarge || book.coverUrl || undefined,
    });
    sileo.success({
      title: isRemoving ? "Отметка снята" : "Добавлено на полку",
      description: isRemoving
        ? `«${book.title}» убрана с полки`
        : `«${book.title}» — ${status === "read" ? "прочитано" : "хочу прочитать"}`,
      duration: 2500,
    });
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} maxWidth="2xl">
      <div className="clay-shelf clay-card p-5 sm:p-6 max-h-[85dvh] flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-(--theme-text)">
              Найти книгу на Полку
            </h2>
            <p className="text-xs text-(--theme-text-muted)">
              Отметьте прочитанное или планы — книги сразу появятся на полке
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Закрыть"
            className="clay-btn clay-btn-soft clay-btn-sm p-2!"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-(--theme-text-muted)"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Введите название книги или автора..."
              autoFocus
              className="w-full rounded-xl border border-black/10 bg-white/80 py-2.5 pl-9 pr-3 text-sm text-(--theme-text) placeholder:text-(--theme-text-muted) focus:outline-none focus:ring-2 focus:ring-(--theme-accent-primary)"
            />
          </div>
          <button
            type="submit"
            disabled={isLoading || query.trim().length < 2}
            className="clay-btn clay-btn-primary shrink-0 disabled:opacity-50"
          >
            Найти
          </button>
        </form>

        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
          {isLoading ? (
            <div className="flex justify-center py-10">
              <Spinner size="md" />
            </div>
          ) : results.length > 0 ? (
            results.map((book) => {
              const key = getBookShelfKey(book);
              const currentStatus = shelf[key] ?? null;
              const cover = book.coverUrl || book.coverUrlLarge;
              return (
                <div
                  key={book.openLibraryKey}
                  className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-black/10 bg-white/65 p-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {cover ? (
                      <img
                        src={cover}
                        alt={book.title}
                        className="w-11 h-16 shrink-0 rounded-lg object-cover border border-black/10"
                      />
                    ) : (
                      <div className="w-11 h-16 shrink-0 rounded-lg bg-black/5 flex items-center justify-center text-(--theme-text-muted)">
                        <BookOpen size={18} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-(--theme-text) line-clamp-2">
                        {book.title}
                      </div>
                      {book.author && (
                        <div className="text-xs text-(--theme-text-muted) truncate mt-0.5">
                          {book.author}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggle(book, "read")}
                      className={`clay-btn clay-btn-sm ${
                        currentStatus === "read"
                          ? "clay-btn-primary"
                          : "clay-btn-soft"
                      }`}
                    >
                      <Check size={13} />
                      <span>Прочитал</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggle(book, "want_to_read")}
                      className={`clay-btn clay-btn-sm ${
                        currentStatus === "want_to_read"
                          ? "clay-btn-primary"
                          : "clay-btn-soft"
                      }`}
                    >
                      <Heart size={13} />
                      <span>Хочу прочитать</span>
                    </button>
                  </div>
                </div>
              );
            })
          ) : hasSearched ? (
            <div className="py-10 text-center text-sm text-(--theme-text-muted)">
              Ничего не найдено. Попробуйте уточнить название или автора.
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-(--theme-text-muted)">
              Например: «Мастер и Маргарита», «Дюна» или «Стивен Кинг»
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

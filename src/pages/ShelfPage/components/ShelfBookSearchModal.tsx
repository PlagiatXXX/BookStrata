import { useState, useEffect } from "react";
import { BookOpen, Check, Heart, Search, X } from "lucide-react";
import { Modal } from "@/ui/Modal";
import { Spinner } from "@/components/Spinner";
import { useBookSearch } from "@/hooks/useBookSearch";
import { useBookshelf } from "@/hooks/useBookshelf";
import { apiTrackEvent } from "@/lib/analyticsApi";
import type { OpenLibraryBook } from "@/lib/bookSearchApi";
import type { ShelfStatus } from "@/lib/shelfApi";
import { shelfBookKey, shelfStatusFor } from "@/lib/shelfIdentity";
import { sileo } from "sileo";

interface ShelfBookSearchModalProps {
  isOpen: boolean;
  initialStatus: ShelfStatus;
  onClose: () => void;
}

export function ShelfBookSearchModal({
  isOpen,
  initialStatus,
  onClose,
}: ShelfBookSearchModalProps) {
  const [query, setQuery] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const { search, results, isLoading, clearResults, searchFailed } = useBookSearch({
    cacheEnabled: true,
  });
  const { shelf, slugShelf, setStatus, isLoading: shelfLoading } = useBookshelf();

  useEffect(() => {
    if (!isOpen) {
      clearResults();
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, clearResults]);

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
    const resultsCount = await search(trimmed);
    if (resultsCount == null) return;
    void apiTrackEvent("book_search", {
      source: "shelf", pageType: "own", status: initialStatus, resultsCount,
    });
  };

  const handleAdd = (book: OpenLibraryBook) => {
    const key = shelfBookKey(book);
    setStatus(key, initialStatus, {
      slug: book.slug ?? undefined,
      title: book.title,
      author: book.author || undefined,
      coverImageUrl: book.coverUrlLarge || book.coverUrl || undefined,
      pageCount: book.numberOfPages || undefined,
      publishedYear: book.publishYear || undefined,
      // «bookstrata» идёт числовым ключом и внешний id не нужен
      externalId:
        book.source && book.source !== "bookstrata"
          ? (book.externalId ?? book.openLibraryKey)
          : undefined,
      source:
        book.source && book.source !== "bookstrata" ? book.source : undefined,
    }, { source: "shelf_search" });
    sileo.success({
      title: "Добавлено на полку",
      description: `«${book.title}» — ${getStatusLabel(initialStatus)}`,
      duration: 2500,
    });
  };

  const statusLabel = getStatusLabel(initialStatus);

  return (
    <Modal isOpen={isOpen} onClose={handleClose} maxWidth="2xl">
      <div className="clay-shelf clay-card p-5 sm:p-6 max-h-[85dvh] flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-(--theme-text)">
              Найти книгу на Полку
            </h2>
            <p className="text-xs text-(--theme-text-muted)">
              Книга будет добавлена в «{statusLabel}»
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
            (() => {
              // Как в редакторе тир-листов: книги сайта — первыми с бейджем,
              // ниже разделитель и остальные внешние источники
              const siteResults = results.filter(
                (b) => b.source === "bookstrata",
              );
              const externalResults = results.filter(
                (b) => b.source !== "bookstrata",
              );
              const hasBoth = siteResults.length > 0 && externalResults.length > 0;

              const renderRow = (book: (typeof results)[number]) => {
                const currentStatus = shelfStatusFor(shelf, slugShelf, shelfBookKey(book), book);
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
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-(--theme-text) line-clamp-2">
                            {book.title}
                          </span>
                          {book.source === "bookstrata" && (
                            <span className="shrink-0 rounded bg-(--theme-accent-primary)/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-(--theme-accent-primary)">
                              На сайте
                            </span>
                          )}
                        </div>
                        {book.author && (
                          <div className="text-xs text-(--theme-text-muted) truncate mt-0.5">
                            {book.author}
                          </div>
                        )}
                        {book.publishYear && (
                          <div className="text-xs text-(--theme-text-muted) mt-0.5">
                            {book.publishYear}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleAdd(book)}
                        disabled={shelfLoading || !!currentStatus}
                        aria-label={currentStatus ? `Уже на полке — ${getStatusLabel(currentStatus)}` : "Добавить на полку"}
                        className={`clay-btn clay-btn-sm ${
                          currentStatus
                            ? "clay-btn-primary"
                            : "clay-btn-soft"
                        }`}
                      >
                        {currentStatus || initialStatus === "read" ? (
                          <Check size={13} />
                        ) : initialStatus === "want_to_read" ? (
                          <Heart size={13} />
                        ) : (
                          <BookOpen size={13} />
                        )}
                        <span>
                          {currentStatus
                            ? getStatusLabel(currentStatus)
                            : "На полку"}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              };

              return (
                <>
                  {siteResults.map(renderRow)}
                  {hasBoth && (
                    <div className="flex items-center gap-3 py-2">
                      <div className="h-px flex-1 bg-black/10" />
                      <span className="text-[10px] font-bold uppercase tracking-wider text-(--theme-text-muted)">
                        Внешние источники
                      </span>
                      <div className="h-px flex-1 bg-black/10" />
                    </div>
                  )}
                  {externalResults.map(renderRow)}
                </>
              );
            })()
          ) : searchFailed ? (
            <p role="alert">Поиск временно недоступен. Попробуйте ещё раз.</p>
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

function getStatusLabel(status: ShelfStatus): string {
  if (status === "read") return "Прочитано";
  if (status === "reading") return "Читаю";
  if (status === "anhol") return "Анхол";
  return "Хочу прочитать";
}

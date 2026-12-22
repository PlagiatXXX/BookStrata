import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  Check,
  Heart,
  RefreshCw,
  Search,
  User,
  X,
} from "lucide-react";
import { Modal } from "@/ui/Modal";
import { Spinner } from "@/components/Spinner";
import { useBookSearch } from "@/hooks/useBookSearch";
import { useBookshelf } from "@/hooks/useBookshelf";
import { useAuth } from "@/hooks/useAuthContext";
import { apiTrackEvent } from "@/lib/analyticsApi";
import {
  importFromLiveLib,
  type LiveLibBook,
  type OpenLibraryBook,
} from "@/lib/bookSearchApi";
import {
  importLiveLibBooksToShelf,
  LiveLibShelfImportError,
} from "@/lib/liveLibShelfImport";
import type { ShelfStatus } from "@/lib/shelfApi";
import { shelfBookKey, shelfStatusFor } from "@/lib/shelfIdentity";
import {
  BOOK_SEARCH_NOT_FOUND_PS,
  BOOK_SEARCH_NOT_FOUND_TEXT,
  bookSearchNotFoundTitle,
} from "@/utils/bookNotFoundCopy";
import { createLogger } from "@/lib/logger";
import {
  formatCooldown,
  useLiveLibRefreshCooldown,
} from "@/hooks/useLiveLibRefreshCooldown";
import { sileo } from "sileo";

const logger = createLogger("ShelfSearch", { color: "yellow" });

type ShelfSearchTab = "search" | "livelib";

interface ShelfBookSearchModalProps {
  isOpen: boolean;
  initialStatus: ShelfStatus;
  onClose: () => void;
  /** Импорт из LiveLib пишет на серверную полку — доступен только авторизованным */
  isAuthenticated?: boolean;
}

export function ShelfBookSearchModal({
  isOpen,
  initialStatus,
  onClose,
  isAuthenticated = false,
}: ShelfBookSearchModalProps) {
  const [activeTab, setActiveTab] = useState<ShelfSearchTab>("search");
  const [query, setQuery] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const { search, results, isLoading, clearResults, searchFailed } = useBookSearch({
    cacheEnabled: true,
  });
  const { shelf, slugShelf, setStatus, isLoading: shelfLoading } = useBookshelf();
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();

  // LiveLib-импорт на полку
  const [liveLibUsername, setLiveLibUsername] = useState("");
  const [liveLibBooks, setLiveLibBooks] = useState<LiveLibBook[]>([]);
  const [liveLibLoading, setLiveLibLoading] = useState(false);
  const [liveLibError, setLiveLibError] = useState<string | null>(null);
  const [liveLibTruncated, setLiveLibTruncated] = useState(false);
  const [liveLibSelected, setLiveLibSelected] = useState<Set<string>>(
    new Set(),
  );
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<{
    imported: number;
    skipped: number;
  } | null>(null);
  const {
    remainingMs: refreshRemainingMs,
    startCooldown: startRefreshCooldown,
    isCoolingDown: isRefreshCoolingDown,
  } = useLiveLibRefreshCooldown();

  useEffect(() => {
    if (!isOpen) return;
    setLiveLibUsername((prev) => prev || user?.livelibUsername || "");
  }, [isOpen, user?.livelibUsername]);

  const resetLiveLib = () => {
    setLiveLibUsername("");
    setLiveLibBooks([]);
    setLiveLibLoading(false);
    setLiveLibError(null);
    setLiveLibTruncated(false);
    setLiveLibSelected(new Set());
    setIsImporting(false);
    setImportProgress(null);
    setImportError(null);
    setImportSummary(null);
  };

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
    setActiveTab("search");
    resetLiveLib();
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
      source: "shelf", pageType: "own", status: initialStatus, query: trimmed, resultsCount,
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

  const loadLiveLib = async (username: string, forceRefresh = false) => {
    const trimmed = username.trim();
    if (!trimmed) return;

    setLiveLibLoading(true);
    setLiveLibError(null);
    setLiveLibBooks([]);
    setLiveLibTruncated(false);
    setLiveLibSelected(new Set());
    setImportError(null);
    setImportSummary(null);

    try {
      const { books, truncated } = await importFromLiveLib(
        trimmed,
        forceRefresh,
      );
      void refreshUser({ silent: true });
      if (forceRefresh) startRefreshCooldown();
      setLiveLibBooks(books);
      setLiveLibTruncated(truncated);
      if (books.length === 0) {
        setLiveLibError(
          "На LiveLib не найдено книг в списках «Прочитано» и «Хочу прочитать»",
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      if (message.includes("не найден")) {
        setLiveLibError(
          "Пользователь не найден на LiveLib. Проверьте ник и попробуйте снова.",
        );
      } else {
        setLiveLibError(
          message || "Не удалось загрузить книги с LiveLib. Попробуйте ещё раз.",
        );
      }
      logger.error(err as Error, { action: "loadLiveLib", username: trimmed });
    } finally {
      setLiveLibLoading(false);
    }
  };

  const toggleLiveLibBook = (key: string) => {
    setLiveLibSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const readCount = liveLibBooks.filter(
    (book) => book.shelfStatus !== "want_to_read",
  ).length;
  const wishCount = liveLibBooks.length - readCount;
  const allLiveLibSelected =
    liveLibBooks.length > 0 &&
    liveLibBooks.every((book) => liveLibSelected.has(book.openLibraryKey));
  const selectedLiveLibBooks = liveLibBooks.filter((book) =>
    liveLibSelected.has(book.openLibraryKey),
  );

  const toggleAllLiveLib = () => {
    setLiveLibSelected(
      allLiveLibSelected
        ? new Set()
        : new Set(liveLibBooks.map((book) => book.openLibraryKey)),
    );
  };

  const handleLiveLibAdd = async () => {
    if (selectedLiveLibBooks.length === 0 || isImporting) return;
    setIsImporting(true);
    setImportError(null);
    setImportSummary(null);
    setImportProgress({ done: 0, total: selectedLiveLibBooks.length });

    try {
      const result = await importLiveLibBooksToShelf(selectedLiveLibBooks, {
        onProgress: (done, total) => setImportProgress({ done, total }),
      });
      queryClient.invalidateQueries({ queryKey: ["shelf"] });
      sileo.success({
        title: `Добавлено на полку: ${result.imported}`,
        description:
          result.skipped > 0
            ? `Уже были на полке: ${result.skipped}`
            : "Все выбранные книги добавлены",
        duration: 3500,
      });
      // Модалка остаётся открытой — можно продолжить добавлять книги
      setImportSummary(result);
      setLiveLibSelected(new Set());
    } catch (err) {
      // Частично добавленные книги уже на сервере — обновляем полку
      queryClient.invalidateQueries({ queryKey: ["shelf"] });
      const partial =
        err instanceof LiveLibShelfImportError
          ? err.partial
          : { imported: 0, skipped: 0 };
      const reason =
        err instanceof Error ? err.message : "Не удалось добавить книги";
      setImportError(
        partial.imported > 0
          ? `Добавлено на полку: ${partial.imported} из ${selectedLiveLibBooks.length}. Дальше произошла ошибка: ${reason}. Нажмите «Добавить на полку» ещё раз — уже добавленные книги будут пропущены.`
          : `Не удалось добавить книги на полку: ${reason}. Попробуйте ещё раз.`,
      );
      logger.error(err as Error, { action: "importLiveLibBooksToShelf" });
    } finally {
      setIsImporting(false);
      setImportProgress(null);
    }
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
              {activeTab === "search"
                ? `Книга будет добавлена в «${statusLabel}»`
                : "Перенос книг из LiveLib на вашу полку"}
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

        <div
          role="tablist"
          aria-label="Способ добавления книг"
          className="flex gap-1.5 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "search"}
            onClick={() => setActiveTab("search")}
            className={`clay-btn clay-btn-sm ${
              activeTab === "search" ? "clay-btn-primary" : "clay-btn-soft"
            }`}
          >
            Поиск
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "livelib"}
            onClick={() => setActiveTab("livelib")}
            className={`clay-btn clay-btn-sm ${
              activeTab === "livelib" ? "clay-btn-primary" : "clay-btn-soft"
            }`}
          >
            Импорт из LiveLib
          </button>
        </div>

        {activeTab === "search" && (
          <>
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
                  <p className="font-bold text-(--theme-text)">
                    {bookSearchNotFoundTitle(query)}
                  </p>
                  <p className="mx-auto mt-2 max-w-md">{BOOK_SEARCH_NOT_FOUND_TEXT}</p>
                  <p className="mt-1">{BOOK_SEARCH_NOT_FOUND_PS}</p>
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-(--theme-text-muted)">
                  Например: «Мастер и Маргарита», «Дюна» или «Стивен Кинг»
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === "livelib" &&
          (!isAuthenticated ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <User size={28} className="text-(--theme-text-muted)" />
              <p className="text-sm font-bold text-(--theme-text)">
                Импорт из LiveLib доступен после входа в аккаунт
              </p>
              <p className="max-w-md text-xs text-(--theme-text-muted)">
                Книги из списков «Прочитано» и «Хочу прочитать» сохранятся на
                вашей полке. Войдите, чтобы перенести их.
              </p>
              <Link
                to="/auth?mode=login&redirect=/shelf"
                className="clay-btn clay-btn-primary clay-btn-sm"
              >
                Войти
              </Link>
            </div>
          ) : (
            <>
              <div className="shrink-0 space-y-3">
                {liveLibBooks.length === 0 && (
                  <div className="rounded-xl border border-black/10 bg-white/60 p-3 text-xs text-(--theme-text)">
                    <div className="font-bold mb-1">
                      Что перенесётся на полку
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5 text-(--theme-text-muted)">
                      <li>Список «Прочитано» → статус «Прочитано»</li>
                      <li>Список «Хочу прочитать» → статус «Хочу прочитать»</li>
                      <li>
                        Другие разделы LiveLib («Читаю сейчас», подборки,
                        цитаты) не переносятся
                      </li>
                      <li>
                        Книги, которые уже есть на полке, пропускаются — их
                        статусы не меняются
                      </li>
                      <li>
                        Загружаем до 50 страниц каждого списка (примерно 1000
                        книг). Если книг больше, покажем предупреждение и
                        предложим обновить список
                      </li>
                    </ul>
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void loadLiveLib(liveLibUsername);
                  }}
                  className="flex gap-2"
                >
                  <div className="relative flex-1">
                    <User
                      size={16}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-(--theme-text-muted)"
                    />
                    <input
                      type="text"
                      value={liveLibUsername}
                      onChange={(e) => setLiveLibUsername(e.target.value)}
                      placeholder="Ник на LiveLib..."
                      aria-label="Ник на LiveLib"
                      className="w-full rounded-xl border border-black/10 bg-white/80 py-2.5 pl-9 pr-9 text-sm text-(--theme-text) placeholder:text-(--theme-text-muted) focus:outline-none focus:ring-2 focus:ring-(--theme-accent-primary)"
                    />
                    {liveLibUsername && (
                      <button
                        type="button"
                        onClick={() => setLiveLibUsername("")}
                        aria-label="Очистить ник"
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-(--theme-text-muted) hover:text-(--theme-text)"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={liveLibLoading || !liveLibUsername.trim()}
                    className="clay-btn clay-btn-primary shrink-0 disabled:opacity-50"
                  >
                    {liveLibLoading ? <Spinner size="sm" /> : "Загрузить"}
                  </button>
                </form>

                {liveLibError && (
                  <p role="alert" className="text-xs text-(--theme-danger)">
                    {liveLibError}
                  </p>
                )}
              </div>

              <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                {liveLibLoading ? (
                  <div className="flex justify-center py-10">
                    <Spinner size="md" />
                  </div>
                ) : liveLibBooks.length > 0 ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/10 bg-white/65 px-3 py-2">
                      <div className="text-xs text-(--theme-text)">
                        <span className="font-bold">
                          Прочитано: {readCount}
                        </span>{" "}
                        <span className="text-(--theme-text-muted)">
                          → статус «Прочитано»
                        </span>
                        <span className="text-(--theme-text-muted)"> · </span>
                        <span className="font-bold">
                          Хочу прочитать: {wishCount}
                        </span>{" "}
                        <span className="text-(--theme-text-muted)">
                          → статус «Хочу прочитать»
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => void loadLiveLib(liveLibUsername, true)}
                          disabled={liveLibLoading || isRefreshCoolingDown}
                          className="inline-flex items-center gap-1 text-xs font-bold text-(--theme-text-muted) hover:text-(--theme-accent-primary) disabled:opacity-50"
                        >
                          <RefreshCw size={12} />
                          {isRefreshCoolingDown
                            ? `Повторить через ${formatCooldown(refreshRemainingMs)}`
                            : "Обновить"}
                        </button>
                        <button
                          type="button"
                          onClick={toggleAllLiveLib}
                          className="text-xs font-bold text-(--theme-accent-primary)"
                        >
                          {allLiveLibSelected ? "Снять всё" : "Выбрать всё"}
                        </button>
                      </div>
                    </div>

                    {liveLibTruncated && (
                      <p
                        role="status"
                        className="rounded-xl border border-(--theme-accent-primary)/40 bg-white/60 px-3 py-2 text-xs text-(--theme-text-muted)"
                      >
                        Получено книг: {liveLibBooks.length} — LiveLib отдал не
                        все страницы. Нажмите «Обновить» (не чаще раза в 5
                        минут), чтобы дочитать остальные.
                      </p>
                    )}

                    {liveLibBooks.map((book) => {
                      const cover = book.coverUrlLarge || book.coverUrl;
                      const isWish = book.shelfStatus === "want_to_read";
                      return (
                        <label
                          key={book.openLibraryKey}
                          className="flex items-center gap-3 rounded-xl border border-black/10 bg-white/65 p-3 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={liveLibSelected.has(book.openLibraryKey)}
                            onChange={() =>
                              toggleLiveLibBook(book.openLibraryKey)
                            }
                            className="h-4 w-4 shrink-0 accent-(--theme-accent-primary)"
                          />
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
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-(--theme-text) line-clamp-2">
                                {book.title}
                              </span>
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                  isWish
                                    ? "bg-pink-500/15 text-pink-700"
                                    : "bg-emerald-500/15 text-emerald-700"
                                }`}
                              >
                                {isWish ? "Хочу прочитать" : "Прочитано"}
                              </span>
                            </div>
                            {book.author && (
                              <div className="text-xs text-(--theme-text-muted) truncate mt-0.5">
                                {book.author}
                              </div>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </>
                ) : liveLibError ? null : (
                  <div className="py-10 text-center text-xs text-(--theme-text-muted)">
                    Введите ник на LiveLib и нажмите «Загрузить» — покажем,
                    какие книги можно перенести на полку.
                  </div>
                )}
              </div>

              {liveLibBooks.length > 0 && (
                <div className="shrink-0 flex flex-col gap-2 border-t border-black/10 pt-3">
                  {importError && (
                    <p role="alert" className="text-xs text-(--theme-danger)">
                      {importError}
                    </p>
                  )}
                  {importSummary && (
                    <p
                      role="status"
                      className="text-xs text-(--theme-text)"
                    >
                      Добавлено на полку: {importSummary.imported}
                      {importSummary.skipped > 0
                        ? ` · уже были на полке: ${importSummary.skipped}`
                        : ""}
                    </p>
                  )}
                  {isImporting && importProgress && (
                    <p className="text-xs text-(--theme-text-muted)">
                      Добавляем на полку… {importProgress.done} из{" "}
                      {importProgress.total}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleLiveLibAdd()}
                    disabled={selectedLiveLibBooks.length === 0 || isImporting}
                    className="clay-btn clay-btn-primary w-full disabled:opacity-50"
                  >
                    {isImporting
                      ? "Добавляем..."
                      : `Добавить на полку (${selectedLiveLibBooks.length})`}
                  </button>
                </div>
              )}
            </>
          ))}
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

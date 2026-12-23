import { useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import type { Book } from "@/types";
import type { ShelfStatus } from "@/lib/shelfApi";
import { pluralize } from "@/lib/plural";
import {
  createBookcaseSoundPlayer,
  type BookcaseSound,
  type BookcaseSoundPlayer,
} from "./bookcaseSounds";
import { BookcaseShelf } from "./BookcaseShelf";
import "./BookcasePreview.css";

type ShelfFilter = "all" | ShelfStatus;
interface BookcasePreviewProps {
  readBooks: Book[];
  readingBooks?: Book[];
  wantToReadBooks: Book[];
  anholBooks?: Book[];
  isLoading: boolean;
  onAddBook: () => void;
  activeStatus?: ShelfFilter;
  showHeader?: boolean;
  showFilters?: boolean;
  onBookSelect?: (book: Book, isAlreadyOpen: boolean) => void;
  /**
   * Новый порядок видимых книг после drag-and-drop. Не задан — перетаскивание
   * выключено (публичная полка).
   */
  onReorder?: (books: Book[]) => void;
  /**
   * Глобальный порядок всех книг (серверный sortOrder) для фильтра «Все книги».
   * Не задан — «Все книги» собираются из групп статусов по порядку.
   */
  allBooksOrder?: Book[];
  /**
   * Controlled-синхронизация с панелью книги: id открытой книги.
   * "" — книга не выбрана (панель закрыта). Не задан — превью само
   * выбирает открытую книгу (последнюю, а после клика — кликнутую).
   */
  selectedBookId?: string;
  /** Звук управляется снаружи (виджет в шапке страницы); не задан — включён */
  soundEnabled?: boolean;
  /**
   * Ключ localStorage для открытых книг по вкладкам и рядам. Не задан —
   * состояние живёт только в памяти (публичная полка).
   */
  openBooksStorageKey?: string;
}

const EMPTY_OPEN_BOOK_IDS: string[] = [];

function readOpenBooks(storageKey?: string): Record<string, string[]> {
  if (!storageKey || typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<string, string[]> = {};
    for (const [tab, ids] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (Array.isArray(ids)) {
        result[tab] = ids.filter((id): id is string => typeof id === "string");
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function BookcasePreview({
  readBooks,
  readingBooks = [],
  wantToReadBooks,
  anholBooks = [],
  isLoading,
  onAddBook,
  activeStatus,
  showHeader = true,
  showFilters = activeStatus === undefined,
  onBookSelect,
  onReorder,
  allBooksOrder,
  selectedBookId,
  soundEnabled: externalSoundEnabled,
  openBooksStorageKey,
}: BookcasePreviewProps) {
  const [filter, setFilter] = useState<ShelfFilter>("all");
  const [openBooksState, setOpenBooksState] = useState(() => ({
    storageKey: openBooksStorageKey,
    byTab: readOpenBooks(openBooksStorageKey),
  }));
  if (openBooksState.storageKey !== openBooksStorageKey) {
    setOpenBooksState({
      storageKey: openBooksStorageKey,
      byTab: readOpenBooks(openBooksStorageKey),
    });
  }
  const [internalSoundEnabled] = useState(true);
  const soundEnabled = externalSoundEnabled ?? internalSoundEnabled;
  const soundPlayerRef = useRef<BookcaseSoundPlayer | null>(null);
  const userInteractedRef = useRef(false);
  const allBooks = useMemo(
    () => [...readBooks, ...readingBooks, ...wantToReadBooks, ...anholBooks],
    [readBooks, readingBooks, wantToReadBooks, anholBooks],
  );

  const currentFilter = activeStatus ?? filter;

  const visibleBooks = useMemo(() => {
    if (currentFilter === "read") return readBooks;
    if (currentFilter === "reading") return readingBooks;
    if (currentFilter === "want_to_read") return wantToReadBooks;
    if (currentFilter === "anhol") return anholBooks;
    return allBooksOrder ?? allBooks;
  }, [
    currentFilter,
    allBooks,
    allBooksOrder,
    readBooks,
    readingBooks,
    wantToReadBooks,
    anholBooks,
  ]);

  // Controlled-книга (из панели) открывает только свой ряд; остальные
  // ряды живут по набору открытых книг этой вкладки.
  const openBookId =
    selectedBookId !== undefined ? selectedBookId || undefined : undefined;
  const currentOpenBookIds =
    openBooksState.byTab[currentFilter] ?? EMPTY_OPEN_BOOK_IDS;

  useEffect(() => {
    if (!openBooksStorageKey || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        openBooksStorageKey,
        JSON.stringify(openBooksState.byTab),
      );
    } catch {
      // localStorage недоступен (приватный режим/квота) — состояние живёт в памяти
    }
  }, [openBooksStorageKey, openBooksState.byTab]);

  useEffect(() => {
    const soundPlayer = createBookcaseSoundPlayer();
    soundPlayerRef.current = soundPlayer;
    return () => {
      soundPlayer.dispose();
      if (soundPlayerRef.current === soundPlayer) {
        soundPlayerRef.current = null;
      }
    };
  }, []);

  const playSound = (sound: BookcaseSound) => {
    if (!soundEnabled || (sound === "hover" && !userInteractedRef.current)) return;
    soundPlayerRef.current?.play(sound);
  };

  const filters: Array<{
    id: ShelfFilter;
    label: string;
    count: number;
  }> = [
    { id: "all", label: "Все книги", count: allBooks.length },
    { id: "read", label: "Прочитано", count: readBooks.length },
    { id: "reading", label: "Читаю", count: readingBooks.length },
    {
      id: "want_to_read",
      label: "Хочу прочитать",
      count: wantToReadBooks.length,
    },
    { id: "anhol", label: "Анхол", count: anholBooks.length },
  ];

  return (
    <div className="bookcase-preview">
      {showHeader && (
        <header className="bookcase-preview__header">
          <div>
            <p className="bookcase-preview__eyebrow">КНИЖНАЯ ПОЛКА</p>
            <h1>Мой книжный шкаф</h1>
            <p className="bookcase-preview__intro">
              Выберите корешок книги, чтобы открыть обложку и посмотреть её
              состояние.
            </p>
          </div>
          <div className="bookcase-preview__actions">
            <button
              type="button"
              className="clay-btn clay-btn-primary clay-btn-sm"
              onClick={onAddBook}
            >
              <Plus size={14} />
              Найти книгу
            </button>
          </div>
        </header>
      )}

      {showFilters && (
        <nav className="bookcase-preview__filters" aria-label="Статус книг">
          {filters.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`bookcase-preview__filter${filter === item.id ? " is-active" : ""}`}
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
              <span>{item.count}</span>
            </button>
          ))}
        </nav>
      )}

      {isLoading ? (
        <div className="bookcase-preview__loading" role="status">
          Загружаем книги…
        </div>
      ) : (
        <div className="bookcase-preview__layout">
          <section className="bookcase-preview__display" aria-label="Книжный шкаф">
            <BookcaseShelf
              books={visibleBooks}
              openBookId={openBookId}
              openBookIds={currentOpenBookIds}
              onOpenBookIdsChange={(ids) =>
                setOpenBooksState((current) => ({
                  ...current,
                  byTab: { ...current.byTab, [currentFilter]: ids },
                }))
              }
              onReorder={onReorder}
              onSelect={(book, isAlreadyOpen) => {
                userInteractedRef.current = true;
                if (!isAlreadyOpen) playSound("pull");
                onBookSelect?.(book, isAlreadyOpen);
              }}
              onHover={() => playSound("hover")}
            />
            <div className="bookcase-preview__display-footer">
              <p className="bookcase-preview__count">
                {visibleBooks.length}{" "}
                {pluralize(visibleBooks.length, ["книга", "книги", "книг"])}{" "}
                {visibleBooks.length === 1 ? "на полке" : "на полках"}
              </p>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

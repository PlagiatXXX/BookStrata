import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BookMarked, Check, ChevronUp, Eye, EyeOff, Flame, Heart, Library, ListPlus, LogIn, Plus, Share2, Trash2, Volume2, VolumeX, X } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "@/layouts/DashboardLayout/DashboardLayout";
import { SEOHead } from "@/components/SEO/SEOHead";
import { Breadcrumbs } from "@/components/SEO/Breadcrumbs";
import { Spinner } from "@/components/Spinner";
import { ConfirmModal } from "@/ui/ConfirmModal";
import { useBookshelf } from "@/hooks/useBookshelf";
import { useAuth } from "@/hooks/useAuthContext";
import { useShelfReading } from "@/hooks/useShelfReading";
import { sileo } from "sileo";
import { pluralize } from "@/lib/plural";
import { createLogger } from "@/lib/logger";
import { applyReorderToEntries } from "./shelfOrder";
import {
  apiReorderShelf,
  fetchShelfBooks,
  fetchShelfVisibility,
  updateShelfVisibility,
} from "@/lib/shelfApi";
import { proxyImageUrl } from "@/utils/imageProxy";
import type {
  ShelfBookEntry,
  ShelfStatus,
} from "@/lib/shelfApi";
import type { Book } from "@/types";
import { trackShelfEvent } from "@/lib/shelfAnalytics";
import { CreateTierListModal } from "./components/CreateTierListModal";
import { ShelfBookSearchModal } from "./components/ShelfBookSearchModal";
import { BookcasePreview } from "./components/BookcasePreview";
import { ShelfBookDetails } from "./components/ShelfBookDetails";
import { ShelfHelpModal } from "./components/ShelfHelpModal";
import "./ShelfPage.css";

/** Вкладка полки: статус книги или «все книги сразу» */
type ShelfTab = ShelfStatus | "all";

const SHELF_TABS: Array<{
  status: ShelfTab;
  label: string;
  icon: typeof BookMarked;
}> = [
  { status: "all", label: "Все книги", icon: Library },
  { status: "reading", label: "Читаю", icon: BookMarked },
  { status: "read", label: "Прочитано", icon: Check },
  { status: "want_to_read", label: "Хочу прочитать", icon: Heart },
  { status: "anhol", label: "Анхол", icon: Flame },
];

const STATUS_TITLES: Record<ShelfTab, string> = {
  all: "Все книги",
  reading: "Моё чтение",
  read: "Прочитанное",
  want_to_read: "Хочу прочитать",
  anhol: "Анхол",
};
const ACTIVE_TAB_STORAGE_KEY = "bs-shelf-active-tab";
const shelfLogger = createLogger("ShelfPage");

function getActiveTabStorageKey(userId?: number) {
  return `${ACTIVE_TAB_STORAGE_KEY}:${userId ? `user:${userId}` : "guest"}`;
}

function readActiveTab(storageKey: string): ShelfTab {
  if (typeof window === "undefined") return "all";
  try {
    const savedStatus = window.localStorage.getItem(storageKey);
    return (
      SHELF_TABS.find((tab) => tab.status === savedStatus)?.status ?? "all"
    );
  } catch (error) {
    shelfLogger.warn("Не удалось прочитать выбранную вкладку полки", {
      error: error instanceof Error ? error.message : String(error),
    });
    return "all";
  }
}

function getSelectionStorageKey(activeTabStorageKey: string) {
  return `${activeTabStorageKey}:selection`;
}

function readSelection(
  storageKey: string,
): Partial<Record<ShelfTab, string>> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const result: Partial<Record<ShelfTab, string>> = {};
    for (const tab of SHELF_TABS) {
      const value = (parsed as Record<string, unknown>)[tab.status];
      if (typeof value === "string") result[tab.status] = value;
    }
    return result;
  } catch (error) {
    shelfLogger.warn("Не удалось прочитать открытую книгу полки", {
      error: error instanceof Error ? error.message : String(error),
    });
    return {};
  }
}

/**
 * scope: "all" — вкладка «Все книги» (глобальный порядок, флаг rowStart),
 * "status" — вкладка статуса (свой срез порядка, флаг statusRowStart).
 */
function toBook(entry: ShelfBookEntry, scope: "all" | "status" = "all"): Book {
  return {
    id: String(entry.bookId),
    title: entry.book.title,
    author: entry.book.author ?? "",
    coverImageUrl: entry.book.coverImageUrl,
    genre: entry.book.genre ?? "",
    description: entry.book.description ?? "",
    slug: entry.book.slug,
    pageCount: entry.book.pageCount,
    rowStart:
      scope === "status"
        ? (entry.statusRowStart ?? false)
        : (entry.rowStart ?? false),
  };
}

function toGuestEntry(
  bookId: string,
  status: ShelfStatus,
  metadata: {
    title: string;
    author?: string;
    coverImageUrl?: string;
    genre?: string;
    description?: string;
    slug?: string;
    pageCount?: number;
  },
  readingSessions: ShelfBookEntry["readingSessions"],
  plannedStartAt: string | null,
  reason: string | null,
): ShelfBookEntry {
  return {
    bookId,
    status,
    plannedStartAt,
    reason,
    book: {
      id: bookId,
      title: metadata.title,
      author: metadata.author ?? null,
      authorSlug: null,
      coverImageUrl: metadata.coverImageUrl ?? "",
      genre: metadata.genre ?? null,
      description: metadata.description ?? null,
      slug: metadata.slug ?? null,
      pageCount: metadata.pageCount ?? null,
      series: null,
    },
    readingSessions,
  };
}

export default function ShelfPage() {
  const { isAuthenticated, user } = useAuth();
  const activeTabStorageKey = getActiveTabStorageKey(
    isAuthenticated ? user?.userId : undefined,
  );

  return (
    <ShelfPageContent
      key={activeTabStorageKey}
      activeTabStorageKey={activeTabStorageKey}
      isAuthenticated={isAuthenticated}
      username={user?.username}
    />
  );
}

function ShelfPageContent({
  activeTabStorageKey,
  isAuthenticated,
  username,
}: {
  activeTabStorageKey: string;
  isAuthenticated: boolean;
  username?: string;
}) {
  const navigate = useNavigate();
  const {
    shelf,
    guestBookMeta,
    guestReadingSessions,
    guestPlannedStartDates,
    guestShelfReasons,
    anholCount,
    totalCount,
    readCount,
    wantToReadCount,
    readingCount,
    setStatus,
    removeStatus,
    clearShelf,
    guestShelfImportStatus,
    retryGuestShelfImport,
  } = useBookshelf();
  const {
    updateSession,
    createSession,
    deleteSession,
    clearSessions,
    updateReason,
    updatePlannedStartDate,
    isSaving,
  } = useShelfReading();
  const [activeStatus, setActiveStatus] = useState(() =>
    readActiveTab(activeTabStorageKey),
  );
  const shelfTabRefs = useRef(new Map<ShelfTab, HTMLButtonElement>());
  const selectionStorageKey = getSelectionStorageKey(activeTabStorageKey);
  const [selectedBookByStatus, setSelectedBookByStatus] = useState<
    Partial<Record<ShelfTab, string>>
  >(() => readSelection(selectionStorageKey));
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        selectionStorageKey,
        JSON.stringify(selectedBookByStatus),
      );
    } catch (error) {
      shelfLogger.warn("Не удалось сохранить открытую книгу полки", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }, [selectedBookByStatus, selectionStorageKey]);
  const [isClearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [isVisibilityConfirmOpen, setVisibilityConfirmOpen] = useState(false);
  const [isSearchOpen, setSearchOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const queryClient = useQueryClient();
  const { data: shelfVisibility } = useQuery({
    queryKey: ["shelf", "visibility"],
    queryFn: fetchShelfVisibility,
    enabled: isAuthenticated,
  });
  // До загрузки запроса состояние неизвестно — кнопку не показываем,
  // чтобы не было ложного «открыта», сменяющегося на «закрыта» после ответа
  const shelfPublic = shelfVisibility?.isPublic ?? false;
  const visibilityMutation = useMutation({
    mutationFn: updateShelfVisibility,
    onSuccess: (visibility) => {
      setVisibilityConfirmOpen(false);
      queryClient.invalidateQueries({ queryKey: ["shelf", "visibility"] });
      // Видимость полки видна в профиле (/api/users/:id) и на публичной
      // странице полки — их кэш живёт дольше, сбрасываем сразу
      queryClient.invalidateQueries({ queryKey: ["publicUser"] });
      queryClient.invalidateQueries({ queryKey: ["public-shelf"] });
      trackShelfEvent("shelf_visibility_changed", {
        isPublic: visibility.isPublic,
        source: "shelf_page",
      });
      sileo.success({
        title: visibility.isPublic
          ? "Полка открыта для просмотра"
          : "Полка закрыта для других пользователей",
        description: visibility.isPublic
          ? "Вашу полку увидят другие пользователи"
          : "Вашу полку не увидят другие пользователи",
        duration: 3000,
      });
    },
    onError: () => {
      sileo.error({
        title: "Не удалось изменить видимость полки",
        description: "Проверьте подключение и попробуйте ещё раз. Текущая настройка не изменена.",
        duration: 4000,
      });
    },
  });
  // Мобильный bottom-sheet развёрнут только по явному тапу «Подробнее»:
  // обычный тап по книге лишь поворачивает её и показывает мини-плашку
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const shelfPeekRef = useRef<HTMLButtonElement>(null);
  const shelfPanelRef = useRef<HTMLElement>(null);
  const restoreSheetFocusRef = useRef(false);
  const [isClearHistoryOpen, setClearHistoryOpen] = useState(false);
  const [isRemoveBookOpen, setRemoveBookOpen] = useState(false);
  const [isHelpOpen, setHelpOpen] = useState(false);
  const [tierListBooks, setTierListBooks] = useState<Book[] | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(activeTabStorageKey, activeStatus);
    } catch (error) {
      shelfLogger.warn("Не удалось сохранить выбранную вкладку полки", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }, [activeStatus, activeTabStorageKey]);

  const {
    data: serverEntries,
    isLoading,
    isError: isBooksLoadError,
    refetch: refetchShelfBooks,
  } = useQuery({
    queryKey: ["shelf", "books"],
    queryFn: fetchShelfBooks,
    enabled: isAuthenticated,
  });

  const entries = useMemo(() => {
    if (isAuthenticated) return serverEntries ?? [];
    return Object.entries(shelf).flatMap(([bookId, status]) => {
      const metadata = guestBookMeta[bookId];
      if (!metadata?.title) return [];
      return [
        toGuestEntry(
          bookId,
          status,
          metadata,
          guestReadingSessions[bookId] ?? [],
          guestPlannedStartDates[bookId] ?? null,
          guestShelfReasons?.[bookId] ?? null,
        ),
      ];
    });
  }, [
    guestBookMeta,
    guestReadingSessions,
    guestPlannedStartDates,
    guestShelfReasons,
    isAuthenticated,
    serverEntries,
    shelf,
  ]);

  // Локальный порядок появления книги в статусе ("статус:bookId" → seq):
  // нужен только там, где серверного statusSortOrder ещё нет (гостевая полка,
  // книга только что добавлена до инвалидации). Новая книга встаёт в конец.
  const [statusSeq, setStatusSeq] = useState<Record<string, number>>({});

  // Drag-and-drop на полке: optimistic-переупорядочивание кэша, серверные
  // порядки (sortOrder для «Всех книг», statusSortOrder для вкладки статуса) —
  // источник правды после инвалидации.
  const reorderMutation = useMutation({
    mutationFn: (variables: {
      bookIds: number[];
      status: ShelfStatus | undefined;
      rowStartIds: number[];
    }) =>
      apiReorderShelf(variables.bookIds, variables.status, variables.rowStartIds),
    onMutate: async ({ bookIds, status, rowStartIds }) => {
      await queryClient.cancelQueries({ queryKey: ["shelf", "books"] });
      const previous = queryClient.getQueryData<ShelfBookEntry[]>([
        "shelf",
        "books",
      ]);
      if (previous) {
        // Вкладки независимы: status меняет только statusSortOrder/
        // statusRowStart, «Все книги» — порядок массива и rowStart.
        queryClient.setQueryData<ShelfBookEntry[]>(
          ["shelf", "books"],
          applyReorderToEntries(previous, { bookIds, status, rowStartIds }),
        );
      }
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["shelf", "books"], context.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["shelf", "books"] });
    },
  });

  const booksByStatus = useMemo(() => {
    const grouped: Record<ShelfStatus, ShelfBookEntry[]> = {
      reading: [],
      read: [],
      want_to_read: [],
      anhol: [],
    };
    for (const entry of entries) grouped[entry.status].push(entry);
    // statusSortOrder null — в конец; при равенстве (в т.ч. у гостя, где
    // серверного порядка нет) стабильная сортировка сохраняет порядок entries
    // (он уже отсортирован сервером по sortOrder/createdAt).
    const seqOf = (entry: ShelfBookEntry) =>
      statusSeq[`${entry.status}:${entry.bookId}`] ?? -1;
    const compare = (a: ShelfBookEntry, b: ShelfBookEntry) => {
      const ao = a.statusSortOrder;
      const bo = b.statusSortOrder;
      if (ao == null && bo == null) return seqOf(a) - seqOf(b);
      return (
        (ao ?? Number.POSITIVE_INFINITY) - (bo ?? Number.POSITIVE_INFINITY)
      );
    };
    for (const list of Object.values(grouped)) list.sort(compare);
    return grouped;
  }, [entries, statusSeq]);
  const activeEntries =
    activeStatus === "all" ? entries : booksByStatus[activeStatus];
  // "" — пользователь закрыл карточку/книгу для этого статуса; книги
  // по умолчанию закрыты и открываются только кликом.
  const selectedForStatus = selectedBookByStatus[activeStatus];
  const selectedBookId = selectedForStatus || undefined;
  const selectedEntry = activeEntries.find(
    (entry) => String(entry.bookId) === selectedBookId,
  );

  // Новая книга в статусе (добавлена поиском или перемещена) становится
  // выбранной и открытой на полке, прежняя закрывается — даже если панель
  // для этого статуса была закрыта пользователем.
  const entriesKey = entries
    .map((entry) => `${entry.status}:${entry.bookId}`)
    .join(",");
  const [prevEntriesKey, setPrevEntriesKey] = useState(entriesKey);
  if (prevEntriesKey !== entriesKey) {
    setPrevEntriesKey(entriesKey);
    const prevKeys = new Set(prevEntriesKey ? prevEntriesKey.split(",") : []);
    const updates: Partial<Record<ShelfTab, string>> = {};
    const seqUpdates: Record<string, number> = {};
    let nextSeq = Math.max(-1, ...Object.values(statusSeq)) + 1;
    for (const entry of entries) {
      const key = `${entry.status}:${entry.bookId}`;
      if (!prevKeys.has(key)) {
        updates[entry.status] = String(entry.bookId);
        seqUpdates[key] = nextSeq++;
      }
    }
    // Первая загрузка с пустого состояния: книги закрыты до клика
    const isInitialLoad = prevEntriesKey === "";
    const selectionUpdates: Partial<Record<ShelfTab, string>> = isInitialLoad
      ? {}
      : { ...updates };
    if (Object.keys(seqUpdates).length > 0) {
      setStatusSeq((current) => ({ ...current, ...seqUpdates }));
    }
    if (Object.keys(selectionUpdates).length > 0) {
      setSelectedBookByStatus((current) => ({ ...current, ...selectionUpdates }));
      setSheetExpanded(false);
    }
  }

  const handleShareShelf = async () => {
    if (!shelfPublic) {
      sileo.error({
        title: "Полка закрыта",
        description: "Сначала откройте полку тумблером в шапке",
        duration: 3500,
      });
      return;
    }
    if (!username) return;
    const url = `${window.location.origin}/users/${encodeURIComponent(username)}/shelf`;
    try {
      await navigator.clipboard.writeText(url);
      trackShelfEvent("shelf_share_copied", { source: "shelf_page" });
      sileo.success({
        title: "Ссылка на полку скопирована",
        description: url,
        duration: 3500,
      });
    } catch {
      sileo.error({
        title: "Не удалось скопировать ссылку",
        description: url,
        duration: 5000,
      });
    }
  };

  const handleCloseDetails = useCallback(() => {
    setSelectedBookByStatus((current) => ({ ...current, [activeStatus]: "" }));
  }, [activeStatus]);

  const handleCollapseSheet = useCallback(() => {
    restoreSheetFocusRef.current = true;
    setSheetExpanded(false);
  }, []);

  useEffect(() => {
    if (!sheetExpanded) {
      if (restoreSheetFocusRef.current) {
        restoreSheetFocusRef.current = false;
        shelfPeekRef.current?.focus();
      }
      return;
    }

    const panel = shelfPanelRef.current;
    if (!panel) return;
    const closeButton = panel.querySelector<HTMLButtonElement>(".shelf-panel__close");
    closeButton?.focus();

    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    panel.addEventListener("keydown", trapFocus);
    return () => panel.removeEventListener("keydown", trapFocus);
  }, [sheetExpanded]);

  const handleRemoveBook = () => {
    if (!selectedEntry) return;
    removeStatus(String(selectedEntry.bookId));
    setRemoveBookOpen(false);
  };

  const handleClearHistory = async () => {
    if (!selectedEntry) return;
    try {
      await clearSessions(String(selectedEntry.bookId));
      setClearHistoryOpen(false);
      sileo.success({ title: "История чтения очищена", duration: 2000 });
    } catch {
      sileo.error({
        title: "Не удалось очистить историю чтения",
        duration: 3000,
      });
    }
  };

  useEffect(() => {
    if (!selectedEntry) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (sheetExpanded) {
        handleCollapseSheet();
      } else {
        handleCloseDetails();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedEntry, sheetExpanded, handleCollapseSheet, handleCloseDetails]);
  const toStatusBook = (entry: ShelfBookEntry) => toBook(entry, "status");
  const readBooks = useMemo(
    () => booksByStatus.read.map(toStatusBook),
    [booksByStatus.read],
  );
  const readingBooks = useMemo(
    () => booksByStatus.reading.map(toStatusBook),
    [booksByStatus.reading],
  );
  const wantToReadBooks = useMemo(
    () => booksByStatus.want_to_read.map(toStatusBook),
    [booksByStatus.want_to_read],
  );
  const anholBooks = useMemo(
    () => booksByStatus.anhol.map(toStatusBook),
    [booksByStatus.anhol],
  );
  // «Все книги» — общий порядок полки (серверный sortOrder): без этого
  // перетаскивание между рядами на этой вкладке визуально не срабатывало —
  // книги пересобирались группами статусов (read → reading → want_to_read).
  const allBooksFlat = useMemo(
    () => entries.map((entry) => toBook(entry, "all")),
    [entries],
  );

  const selectShelfTab = (status: ShelfTab) => {
    if (activeStatus === status) return;
    setActiveStatus(status);
    trackShelfEvent("shelf_tab_changed", {
      source: "shelf_page", fromStatus: activeStatus, toStatus: status,
    });
  };

  const handleShelfTabKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    status: ShelfTab,
  ) => {
    const currentIndex = SHELF_TABS.findIndex((tab) => tab.status === status);
    let nextIndex = currentIndex;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % SHELF_TABS.length;
    else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + SHELF_TABS.length) % SHELF_TABS.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = SHELF_TABS.length - 1;
    else return;

    event.preventDefault();
    const nextStatus = SHELF_TABS[nextIndex]?.status;
    if (!nextStatus) return;
    selectShelfTab(nextStatus);
    shelfTabRefs.current.get(nextStatus)?.focus();
  };

  const handleOpenSearch = () => {
    setSearchOpen(true);
    trackShelfEvent("shelf_search_opened", { source: "shelf_page", status: activeStatus });
  };

  const handleSetStatus = (bookId: string, status: ShelfStatus) => {
    const entry = entries.find((item) => String(item.bookId) === bookId);
    if (!entry) return;
    setStatus(bookId, status, {
      title: entry.book.title,
      author: entry.book.author ?? undefined,
      coverImageUrl: entry.book.coverImageUrl || undefined,
      genre: entry.book.genre ?? undefined,
      description: entry.book.description ?? undefined,
      slug: entry.book.slug ?? undefined,
      pageCount: entry.book.pageCount ?? undefined,
    }, { source: "shelf_page" });
    setActiveStatus(status);
    setSelectedBookByStatus((current) => ({ ...current, [status]: bookId }));
  };

  const trackOpenEditor = (count: number) => {
    trackShelfEvent("shelf_open_tierlist", { source: "shelf_page", status: activeStatus, count });
  };

  const handleCreateTierList = () => {
    const books = activeEntries.map((entry) => toBook(entry));
    if (books.length === 0) return;
    if (!isAuthenticated) {
      const section =
        activeStatus === "read"
          ? "read"
          : activeStatus === "want_to_read"
            ? "want"
            : "reading";
      trackOpenEditor(books.length);
      navigate(
        `/tier-lists/new?from=shelf&section=${section}&title=${encodeURIComponent(STATUS_TITLES[activeStatus])}`,
      );
      return;
    }
    setTierListBooks(books);
  };

  const handleClear = () => {
    setClearConfirmOpen(false);
    clearShelf();
    setSelectedBookByStatus({});
  };

  const counts: Record<ShelfTab, number> = {
    all: totalCount,
    reading: readingCount,
    read: readCount,
    want_to_read: wantToReadCount,
    anhol: anholCount ?? 0,
  };

  return (
    <>
      <SEOHead
        title="Моя книжная полка — читаю, прочитанное и планы"
        description="Личная библиотека BookStrata: отслеживайте чтение, сохраняйте прогресс и собирайте историю прочитанных книг."
        url="/shelf"
        noindex
      />
      <DashboardLayout showSearch={false} bgVariant="clay">
        <div className="clay-shelf max-w-6xl mx-auto px-4 sm:px-6 pb-12">
          <Breadcrumbs
            theme="light"
            className="mb-4"
            items={[{ label: "Главная", href: "/" }, { label: "Моя книжная полка" }]}
          />
          <button
            type="button"
            className="shelf-help-widget"
            aria-label="Справка: что умеет полка?"
            title="Что умеет полка?"
            onClick={() => setHelpOpen(true)}
          >
            ?
          </button>
          <header className="shelf-page-header">
            <div className="min-w-0">
              <p className="bookcase-preview__eyebrow">
                ЛИЧНАЯ БИБЛИОТЕКА
                {isAuthenticated && totalCount > 1 && (
                  <span className="shelf-drag-hint">
                    {" "}
                    (книги можно перетаскивать)
                  </span>
                )}
              </p>
              <h1 className="text-xl font-black leading-tight sm:text-2xl text-(--theme-text)">
                Моя книжная полка
              </h1>
              <p className="text-xs text-(--theme-text-muted) mt-1">
                {totalCount === 0
                  ? "Добавляйте книги и возвращайтесь к чтению"
                  : `${readingCount} читаю · ${readCount} прочитано · ${wantToReadCount} в планах${anholCount > 0 ? ` · ${anholCount} в анхоле` : ""}`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleOpenSearch}
                className="clay-btn clay-btn-primary clay-btn-sm"
              >
                <Plus size={14} />
                Найти книгу
              </button>
              {activeEntries.length > 0 && (
                <button
                  type="button"
                  onClick={handleCreateTierList}
                  className="clay-btn clay-btn-soft clay-btn-sm"
                  aria-label="Создать тир-лист"
                >
                  <ListPlus size={14} />
                  <span className="shelf-header-btn-label">Создать тир-лист</span>
                </button>
              )}
              {totalCount > 0 && (
                <button
                  type="button"
                  onClick={() => setClearConfirmOpen(true)}
                  className="clay-btn clay-btn-soft clay-btn-sm"
                  aria-label="Очистить полку"
                >
                  <Trash2 size={14} />
                </button>
              )}
              <button
                type="button"
                className="clay-btn clay-btn-soft clay-btn-sm shelf-sound-toggle"
                aria-pressed={soundEnabled}
                aria-label={
                  soundEnabled ? "Выключить звук" : "Включить звук"
                }
                title={soundEnabled ? "Выключить звук" : "Включить звук"}
                onClick={() => setSoundEnabled((enabled) => !enabled)}
              >
                {soundEnabled ? (
                  <Volume2 size={18} aria-hidden="true" />
                ) : (
                  <VolumeX size={18} aria-hidden="true" />
                )}
              </button>
              {isAuthenticated && shelfVisibility && (
                <button
                  type="button"
                  className="clay-btn clay-btn-soft clay-btn-sm shelf-visibility-toggle"
                  aria-pressed={shelfPublic}
                  aria-label={
                    shelfPublic
                      ? "Закрыть полку для просмотра другими"
                      : "Открыть полку для просмотра"
                  }
                  title={shelfPublic ? "Полка открыта всем" : "Полка закрыта"}
                  disabled={visibilityMutation.isPending}
                  onClick={() => {
                    if (shelfPublic) visibilityMutation.mutate(false);
                    else setVisibilityConfirmOpen(true);
                  }}
                >
                  {shelfPublic ? (
                    <Eye size={16} aria-hidden="true" />
                  ) : (
                    <EyeOff size={16} aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">
                    {shelfPublic ? "Полка открыта" : "Полка закрыта"}
                  </span>
                </button>
              )}
              {isAuthenticated && (
                <button
                  type="button"
                  className="clay-btn clay-btn-soft clay-btn-sm shelf-visibility-toggle"
                  aria-label="Поделиться полкой"
                  title={
                    shelfPublic
                      ? "Скопировать ссылку на полку"
                      : "Сначала откройте полку"
                  }
                  disabled={!shelfVisibility}
                  onClick={() => void handleShareShelf()}
                >
                  <Share2 size={16} aria-hidden="true" />
                  <span className="hidden sm:inline">Поделиться</span>
                </button>
              )}
            </div>
          </header>

          {!isAuthenticated && (
            <div className="clay-card p-4 mb-6">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="font-bold text-sm mb-0.5 text-(--theme-text)">
                    Полка хранится локально на этом устройстве
                  </p>
                  <p className="text-xs text-(--theme-text-muted)">
                    Войдите, чтобы синхронизировать книги и чтение между устройствами.
                  </p>
                </div>
                <Link
                  to="/auth?mode=login&redirect=/shelf"
                  className="clay-btn clay-btn-primary clay-btn-sm shrink-0"
                >
                  <LogIn size={14} />
                  Войти
                </Link>
              </div>
            </div>
          )}

          {isAuthenticated && guestShelfImportStatus === "error" && (
            <div role="alert" className="clay-card p-4 mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-bold text-(--theme-text)">Не удалось перенести книги гостевой полки</p>
                <p className="text-sm text-(--theme-text-muted)">Книги сохранены на этом устройстве; импорт можно безопасно повторить.</p>
              </div>
              <button
                type="button"
                onClick={retryGuestShelfImport}
                className="clay-btn clay-btn-primary clay-btn-sm shrink-0"
              >
                Повторить импорт
              </button>
            </div>
          )}

          {isAuthenticated && isLoading ? (
            <div className="flex justify-center py-16">
              <Spinner size="lg" />
            </div>
          ) : isAuthenticated && isBooksLoadError && !serverEntries ? (
            <div className="clay-card p-8 text-center max-w-xl mx-auto mt-10">
              <h2 className="text-xl font-black mb-2">Не удалось загрузить книги полки</h2>
              <p className="text-sm text-(--theme-text-muted) mb-5">
                Проверьте подключение и попробуйте ещё раз. Содержимое полки не удалено.
              </p>
              <button
                type="button"
                onClick={() => void refetchShelfBooks()}
                className="clay-btn clay-btn-primary clay-btn-sm"
              >
                Попробовать снова
              </button>
            </div>
          ) : (
            <>
              <div className="shelf-tabs" role="tablist" aria-label="Мои книги">
                {SHELF_TABS.map(({ status, label, icon: Icon }) => (
                  <button
                    type="button"
                    role="tab"
                    ref={(element) => {
                      if (element) shelfTabRefs.current.set(status, element);
                      else shelfTabRefs.current.delete(status);
                    }}
                    id={`shelf-tab-${status}`}
                    aria-controls={`shelf-panel-${status}`}
                    aria-selected={activeStatus === status}
                    tabIndex={activeStatus === status ? 0 : -1}
                    key={status}
                    className={`shelf-tabs__tab${activeStatus === status ? " is-active" : ""}`}
                    onClick={() => selectShelfTab(status)}
                    onKeyDown={(event) => handleShelfTabKeyDown(event, status)}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span>{label}</span>
                    <span className="shelf-tabs__count">{counts[status]}</span>
                  </button>
                ))}
              </div>
              {SHELF_TABS.filter(({ status }) => status !== activeStatus).map(({ status }) => (
                <section
                  key={status}
                  id={`shelf-panel-${status}`}
                  role="tabpanel"
                  aria-labelledby={`shelf-tab-${status}`}
                  hidden
                />
              ))}

              {!isAuthenticated && totalCount === 0 && (
                <div className="clay-card p-6 mb-6 text-center">
                  <p className="text-lg font-black mb-2 text-(--theme-text)">
                    Полка пока пуста
                  </p>
                  <p className="text-sm text-(--theme-text-muted) mb-5">
                    Найдите книгу и добавьте её в выбранную вкладку.
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenSearch}
                    className="clay-btn clay-btn-primary"
                  >
                    Найти и добавить книгу
                  </button>
                </div>
              )}

              <section
                id={`shelf-panel-${activeStatus}`}
                role="tabpanel"
                aria-labelledby={`shelf-tab-${activeStatus}`}
                className="shelf-tab-panel"
              >
                {activeEntries.length === 0 && totalCount > 0 && (
                  <div className="shelf-empty-tab">
                    <p>В разделе «{STATUS_TITLES[activeStatus]}» пока нет книг.</p>
                    <button
                      type="button"
                      onClick={handleOpenSearch}
                      className="clay-btn clay-btn-soft clay-btn-sm"
                    >
                      <Plus size={14} />
                      Добавить книгу в этот раздел
                    </button>
                  </div>
                )}
                <div className="shelf-layout">
                  <div className="shelf-layout__main">
                    <BookcasePreview
                      key={activeStatus}
                      readBooks={readBooks}
                      readingBooks={readingBooks}
                      wantToReadBooks={wantToReadBooks}
                      anholBooks={anholBooks}
                      allBooksOrder={allBooksFlat}
                      activeStatus={activeStatus}
                      openBooksStorageKey={`${activeTabStorageKey}:open-books`}
                      onReorder={
                        isAuthenticated
                          ? (books) =>
                              reorderMutation.mutate({
                                bookIds: books
                                  .map((book) => Number(book.id))
                                  .filter((id) => Number.isFinite(id)),
                                rowStartIds: books
                                  .filter((book) => book.rowStart)
                                  .map((book) => Number(book.id))
                                  .filter((id) => Number.isFinite(id)),
                                status:
                                  activeStatus === "all"
                                    ? undefined
                                    : activeStatus,
                              })
                          : undefined
                      }
                      showHeader={false}
                      showFilters={false}
                      isLoading={false}
                      onAddBook={handleOpenSearch}
                      onBookSelect={(book, isAlreadyOpen) => {
                        if (isAlreadyOpen) {
                          // Обратный клик: книга складывается к корешку,
                          // панель снимает выбор
                          setSelectedBookByStatus((current) => ({
                            ...current,
                            [activeStatus]: "",
                          }));
                        } else {
                          trackShelfEvent("shelf_book_opened", {
                            source: "shelf_page",
                            bookId: book.id,
                            status: activeEntries.find((entry) => String(entry.bookId) === book.id)?.status,
                          });
                          setSelectedBookByStatus((current) => ({
                            ...current,
                            [activeStatus]: book.id,
                          }));
                        }
                        setSheetExpanded(false);
                      }}
                      selectedBookId={
                        selectedEntry
                          ? String(selectedEntry.bookId)
                          : undefined
                      }
                      soundEnabled={soundEnabled}
                    />
                  </div>
                  {selectedEntry && sheetExpanded && (
                    <div
                      className="shelf-panel-backdrop"
                      aria-hidden="true"
                      onClick={handleCollapseSheet}
                    />
                  )}
                  <aside
                    ref={shelfPanelRef}
                    className={`shelf-panel${sheetExpanded ? " is-open" : ""}`}
                    role={sheetExpanded ? "dialog" : undefined}
                    aria-modal={sheetExpanded ? "true" : undefined}
                    aria-label={selectedEntry ? `Книга «${selectedEntry.book.title}»` : "Карточка книги"}
                    tabIndex={-1}
                  >
                    <button
                      type="button"
                      className="shelf-panel__close"
                      aria-label="Закрыть карточку книги"
                      onClick={handleCollapseSheet}
                    >
                      <X size={18} aria-hidden="true" />
                    </button>
                    {selectedEntry ? (
                      <ShelfBookDetails
                        key={`${selectedEntry.bookId}-${selectedEntry.status}`}
                        entry={selectedEntry}
                        onSetStatus={handleSetStatus}
                        onCreateSession={createSession}
                        onUpdateSession={updateSession}
                        onDeleteSession={deleteSession}
                        onUpdateReason={updateReason}
                        onRequestClearHistory={() => setClearHistoryOpen(true)}
                        onRequestRemoveFromShelf={() => setRemoveBookOpen(true)}
                        onUpdatePlannedStartDate={updatePlannedStartDate}
                        isSaving={isSaving}
                      />
                    ) : (
                      activeEntries.length > 0 && (
                        <div className="clay-card shelf-panel__hint">
                          <p>
                            Выберите книгу на полке — здесь появятся её детали
                            и чтение.
                          </p>
                        </div>
                      )
                    )}
                  </aside>
                  {selectedEntry && !sheetExpanded && (
                  <button
                    ref={shelfPeekRef}
                    type="button"
                    className="shelf-peek"
                    aria-label={`Подробнее о книге «${selectedEntry.book.title}»`}
                    onClick={() => setSheetExpanded(true)}
                    >
                      {selectedEntry.book.coverImageUrl ? (
                        <img
                          className="shelf-peek__cover"
                          src={proxyImageUrl(selectedEntry.book.coverImageUrl)}
                          alt=""
                        />
                      ) : (
                        <span className="shelf-peek__cover shelf-peek__cover--empty" aria-hidden="true" />
                      )}
                      <span className="shelf-peek__text">
                        <span className="shelf-peek__title">
                          {selectedEntry.book.title}
                        </span>
                        {selectedEntry.book.author && (
                          <span className="shelf-peek__author">
                            {selectedEntry.book.author}
                          </span>
                        )}
                      </span>
                      <span className="shelf-peek__more">
                        Подробнее
                        <ChevronUp size={16} aria-hidden="true" />
                      </span>
                    </button>
                  )}
                </div>
              </section>
            </>
          )}
        </div>
      </DashboardLayout>

      <ConfirmModal
        isOpen={isVisibilityConfirmOpen}
        onClose={() => setVisibilityConfirmOpen(false)}
        onConfirm={() => visibilityMutation.mutate(true)}
        title="Открыть полку для всех?"
        description="Посетители страницы увидят книги на полке, их статусы, текущий прогресс чтения, даты, оценки и сохранённые причины «Анхол». Вы сможете закрыть полку в любой момент."
        confirmText="Открыть полку"
        cancelText="Пока закрыта"
        isLoading={visibilityMutation.isPending}
      />

      <ConfirmModal
        isOpen={isClearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        onConfirm={handleClear}
        title="Очистить полку?"
        description="Все книги и история чтения будут удалены с вашей полки. Это действие нельзя отменить."
        confirmText="Очистить"
        cancelText="Отмена"
      />

      {/* Подтверждение живёт на уровне страницы: внутри панели модалка
          клиппится stacking context'ом bottom-sheet */}
      <ConfirmModal
        isOpen={isClearHistoryOpen && !!selectedEntry}
        onClose={() => setClearHistoryOpen(false)}
        onConfirm={() => void handleClearHistory()}
        title="Очистить историю чтения?"
        description={
          selectedEntry
            ? `Будут удалены все записи чтения этой книги (${selectedEntry.readingSessions.length} ${pluralize(selectedEntry.readingSessions.length, ["запись", "записи", "записей"])}). Текущий прогресс, даты и оценки сбросятся. Действие нельзя отменить.`
            : ""
        }
        confirmText="Очистить историю"
      />

      <ShelfHelpModal isOpen={isHelpOpen} onClose={() => setHelpOpen(false)} />

      <ConfirmModal
        isOpen={isRemoveBookOpen && !!selectedEntry}
        onClose={() => setRemoveBookOpen(false)}
        onConfirm={handleRemoveBook}
        title="Убрать книгу с полки?"
        description={
          selectedEntry
            ? `«${selectedEntry.book.title}» будет удалена с полки вместе с историей чтения. Добавить её снова можно в любой момент.`
            : ""
        }
        confirmText="Убрать с полки"
      />

      {tierListBooks && (
        <CreateTierListModal
          onOpenEditor={trackOpenEditor}
          isOpen={tierListBooks !== null}
          onClose={() => setTierListBooks(null)}
          books={tierListBooks}
          defaultTitle={STATUS_TITLES[activeStatus]}
        />
      )}

      <ShelfBookSearchModal
        isOpen={isSearchOpen}
        initialStatus={activeStatus === "all" ? "want_to_read" : activeStatus}
        onClose={() => setSearchOpen(false)}
        isAuthenticated={isAuthenticated}
      />
    </>
  );
}

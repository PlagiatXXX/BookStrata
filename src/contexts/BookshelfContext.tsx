import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQuery, useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import { sileo } from "sileo";
import { useAuth } from "@/hooks/useAuthContext";
import { createLogger } from "@/lib/logger";
import { reachYmGoal } from "@/lib/ym";
import { YM_GOALS } from "@/lib/ym-goals";
import {
  fetchShelf,
  apiSetShelfStatus,
  apiRemoveShelfStatus,
  apiRemoveShelfBooks,
  apiImportShelf,
  type ShelfStatus,
  type ShelfState,
  type SlugShelfState,
  type ShelfCache,
  type ShelfBookData,
  type ShelfReadingSession,
  type ShelfReadingSessionUpdate,
} from "@/lib/shelfApi";
import {
  BookshelfContext,
  type BookshelfContextType,
  type GuestPlannedStartDates,
  type GuestReadingSessions,
  type GuestShelfReasons,
} from "./bookshelf.context";
import {
  trackShelfEvent,
  type ShelfAnalyticsSource,
} from "@/lib/shelfAnalytics";
import {
  castReadingStatusVote,
  claimGuestReadingVotes,
  type ReadingVoteStatus,
} from "@/lib/bookApi";
import { getAnonymousId } from "@/lib/analyticsIdentity";

export { BookshelfContext, type BookshelfContextType };

import { editionKey } from "@/lib/shelfIdentity";

function isReadingVoteStatus(status: ShelfStatus): status is ReadingVoteStatus {
  return status !== "anhol";
}

const shelfLogger = createLogger("Shelf", { color: "cyan" });

const STORAGE_KEY = "bs-shelf";
const SHELF_META_KEY = "bs-shelf-meta";
const READING_SESSIONS_KEY = "bs-shelf-reading-sessions";
const SHELF_REASONS_KEY = "bs-shelf-reasons";
const PLANNED_START_DATES_KEY = "bs-shelf-planned-start-dates";
const LEGACY_STATUS_PREFIX = "read-status-";

/** Ключ TanStack Query для серверной полки */
const shelfQueryKey = ["shelf"] as const;
const writeStatusKey = ["shelf", "setStatus"] as const;

function withoutBooks([statuses, keys]: ShelfCache, removed: Set<string>): ShelfCache {
  return [
    Object.fromEntries(Object.entries(statuses).filter(([key]) => !removed.has(key))),
    Object.fromEntries(Object.entries(keys).filter(([, key]) => !removed.has(key))),
  ];
}

function restoreRemovedBooks(current: ShelfCache, previous: ShelfCache, removed: Set<string>): ShelfCache {
  const next: ShelfCache = [{ ...current[0] }, { ...current[1] }];
  for (const bookKey of removed) {
    if (next[0][bookKey] === undefined && previous[0][bookKey] !== undefined) {
      next[0][bookKey] = previous[0][bookKey];
    }
  }
  for (const [alias, bookKey] of Object.entries(previous[1])) {
    if (removed.has(bookKey) && next[1][alias] === undefined) next[1][alias] = bookKey;
  }
  return next;
}

/** Данные книг гостевой полки (для find-or-create при импорте после входа) */
type ShelfMeta = Record<string, ShelfBookData>;

// Обычный эффект персиста допускает ошибки. Здесь нужно подтвердить оба
// ключа до обновления UI и не затереть изменения из другой вкладки.
function persistGuestPlan(
  shelf: ShelfState,
  meta: ShelfMeta,
  key: string,
  book: ShelfBookData,
): "saved" | "stale" | "failed" {
  try {
    const oldShelf = localStorage.getItem(STORAGE_KEY);
    const oldMeta = localStorage.getItem(SHELF_META_KEY);
    if (
      (oldShelf ?? "{}") !== JSON.stringify(shelf) ||
      (oldMeta ?? "{}") !== JSON.stringify(meta)
    ) return "stale";

    const nextMeta = JSON.stringify({ ...meta, [key]: book });
    const nextShelf = JSON.stringify({ ...shelf, [key]: "want_to_read" });
    // setItem атомарен только для одного ключа. Статус пишем последним.
    localStorage.setItem(SHELF_META_KEY, nextMeta);
    try {
      localStorage.setItem(STORAGE_KEY, nextShelf);
    } catch {
      if (localStorage.getItem(SHELF_META_KEY) === nextMeta) {
        if (oldMeta === null) localStorage.removeItem(SHELF_META_KEY);
        else localStorage.setItem(SHELF_META_KEY, oldMeta);
      }
      return "failed";
    }
    return localStorage.getItem(STORAGE_KEY) === nextShelf &&
      localStorage.getItem(SHELF_META_KEY) === nextMeta
      ? "saved"
      : "stale";
  } catch {
    return "failed";
  }
}

function loadLocalShelfMeta(): ShelfMeta {
  try {
    const stored = localStorage.getItem(SHELF_META_KEY);
    const parsed = stored ? (JSON.parse(stored) as ShelfMeta) : {};
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return {};
}

function saveLocalShelfMeta(meta: ShelfMeta) {
  try {
    localStorage.setItem(SHELF_META_KEY, JSON.stringify(meta));
  } catch {
    // Storage full or unavailable — silent fail
  }
}

function loadLocalReadingSessions(): GuestReadingSessions {
  try {
    const stored = localStorage.getItem(READING_SESSIONS_KEY);
    const parsed = stored
      ? (JSON.parse(stored) as GuestReadingSessions)
      : {};
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Storage недоступен или данные повреждены
  }
  return {};
}

function saveLocalReadingSessions(sessions: GuestReadingSessions) {
  try {
    localStorage.setItem(READING_SESSIONS_KEY, JSON.stringify(sessions));
  } catch {
    // Storage full or unavailable — keep the in-memory state
  }
}

function loadLocalPlannedStartDates(): GuestPlannedStartDates {
  try {
    const stored = localStorage.getItem(PLANNED_START_DATES_KEY);
    const parsed = stored
      ? (JSON.parse(stored) as GuestPlannedStartDates)
      : {};
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Storage недоступен или данные повреждены
  }
  return {};
}

function saveLocalPlannedStartDates(dates: GuestPlannedStartDates) {
  try {
    localStorage.setItem(PLANNED_START_DATES_KEY, JSON.stringify(dates));
  } catch {
    // Storage full or unavailable — keep the in-memory state
  }
}

function loadLocalShelfReasons(): GuestShelfReasons {
  try {
    const stored = localStorage.getItem(SHELF_REASONS_KEY);
    const parsed = stored ? (JSON.parse(stored) as GuestShelfReasons) : {};
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Storage недоступен или данные повреждены
  }
  return {};
}

function saveLocalShelfReasons(reasons: GuestShelfReasons) {
  try {
    localStorage.setItem(SHELF_REASONS_KEY, JSON.stringify(reasons));
  } catch {
    // Storage full or unavailable — keep the in-memory state
  }
}

function createLocalReadingSession(
  status: ShelfStatus,
): ShelfReadingSession {
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `guest-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const now = new Date().toISOString();
  return {
    id,
    clientId: id,
    startedAt: status === "reading" ? now : null,
    finishedAt: status === "read" ? now : null,
    currentPage: null,
    rating: null,
  };
}

function applyLocalStatusToSessions(
  sessionsByBook: GuestReadingSessions,
  bookId: string,
  previousStatus: ShelfStatus | undefined,
  status: ShelfStatus,
): GuestReadingSessions {
  if (previousStatus === status) return sessionsByBook;

  const sessions = sessionsByBook[bookId] ?? [];
  const activeIndex = sessions.findIndex((session) => !session.finishedAt);
  if (status === "reading") {
    if (activeIndex >= 0) return sessionsByBook;
    return {
      ...sessionsByBook,
      [bookId]: [...sessions, createLocalReadingSession(status)],
    };
  }

  if (status !== "read") return sessionsByBook;
  if (activeIndex >= 0) {
    return {
      ...sessionsByBook,
      [bookId]: sessions.map((session, index) =>
        index === activeIndex
          ? { ...session, finishedAt: new Date().toISOString() }
          : session,
      ),
    };
  }

  return {
    ...sessionsByBook,
    [bookId]: [...sessions, createLocalReadingSession(status)],
  };
}

/** Нормализовать данные книги для meta/импорта (без пустых полей) */
function toShelfBookData(
  bookData?: Partial<ShelfBookData>,
): ShelfBookData | undefined {
  if (!bookData?.title) return undefined;
  const data: ShelfBookData = { title: bookData.title };
  if (bookData.author) data.author = bookData.author;
  if (bookData.coverImageUrl) data.coverImageUrl = bookData.coverImageUrl;
  if (bookData.genre) data.genre = bookData.genre;
  if (bookData.description) data.description = bookData.description;
  if (bookData.slug) data.slug = bookData.slug;
  if (bookData.pageCount && bookData.pageCount > 0) {
    data.pageCount = bookData.pageCount;
  }
  if (bookData.externalId) data.externalId = bookData.externalId;
  if (bookData.source) data.source = bookData.source;
  if (bookData.publishedYear) data.publishedYear = bookData.publishedYear;
  return data;
}

function loadLocalShelf(): ShelfState {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    const parsed = stored ? (JSON.parse(stored) as ShelfState) : {};
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Storage недоступен или битые данные — начинаем с пустой полки
  }

  // Миграция старых per-collection отметок «Прочитал» (read-status-{slug})
  // в глобальную полку: все старые книги становятся статусом "read".
  try {
    const migrated: ShelfState = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(LEGACY_STATUS_PREFIX)) {
        const raw = localStorage.getItem(key);
        if (raw) {
          const legacy = JSON.parse(raw) as Record<string, unknown>;
          for (const bookId of Object.keys(legacy)) {
            if (!migrated[bookId]) migrated[bookId] = "read" as const;
          }
        }
      }
    }
    if (Object.keys(migrated).length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      shelfLogger.info("Перенесены старые отметки прочитанного в полку", {
        count: Object.keys(migrated).length,
      });
      return migrated;
    }
  } catch {
    // Сбой миграции не критичен
  }

  return {};
}

function saveLocalShelf(shelf: ShelfState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(shelf));
  } catch {
    // Storage full or unavailable — silent fail
  }
}

export function BookshelfProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  const [localShelf, setLocalShelf] = useState<ShelfState>(() => {
    if (typeof window === "undefined") return {};
    return loadLocalShelf();
  });

  const [localShelfMeta, setLocalShelfMeta] = useState<ShelfMeta>(() => {
    if (typeof window === "undefined") return {};
    return loadLocalShelfMeta();
  });
  const [localReadingSessions, setLocalReadingSessions] =
    useState<GuestReadingSessions>(() => {
      if (typeof window === "undefined") return {};
      return loadLocalReadingSessions();
    });
  const [localPlannedStartDates, setLocalPlannedStartDates] =
    useState<GuestPlannedStartDates>(() => {
      if (typeof window === "undefined") return {};
      return loadLocalPlannedStartDates();
    });
  const [localShelfReasons, setLocalShelfReasons] =
    useState<GuestShelfReasons>(() => {
      if (typeof window === "undefined") return {};
      return loadLocalShelfReasons();
    });

  // Пульс кнопки «Полка» в шапке: последнее добавление/перемещение книги
  const [shelfAdditionPulse, setShelfAdditionPulse] = useState<{
    id: number;
    title: string;
    status: ShelfStatus;
  } | null>(null);

  const announceShelfAddition = useCallback(
    (title: string | undefined, status: ShelfStatus) => {
      setShelfAdditionPulse({
        id: Date.now(),
        title: title ?? "Книга",
        status,
      });
    },
    [],
  );

  useEffect(() => {
    if (!shelfAdditionPulse) return;
    const timeout = setTimeout(() => setShelfAdditionPulse(null), 4500);
    return () => clearTimeout(timeout);
  }, [shelfAdditionPulse]);

  // Персист гостевой полки в localStorage
  useEffect(() => {
    if (!isAuthenticated) {
      saveLocalShelf(localShelf);
      saveLocalShelfMeta(localShelfMeta);
      saveLocalReadingSessions(localReadingSessions);
      saveLocalPlannedStartDates(localPlannedStartDates);
      saveLocalShelfReasons(localShelfReasons);
    }
  }, [
    localShelf,
    localShelfMeta,
    localReadingSessions,
    localPlannedStartDates,
    localShelfReasons,
    isAuthenticated,
  ]);

  // Серверная полка — только для авторизованных
  const {
    data: serverShelfData,
    isLoading: isServerLoading,
  } = useQuery({
    queryKey: shelfQueryKey,
    queryFn: fetchShelf,
    enabled: isAuthenticated,
    staleTime: 60_000,
  });

  const serverShelf = useMemo(() => serverShelfData?.[0] ?? {}, [serverShelfData]);

  // Merge гостевой полки после входа: гость дополняет аккаунт один раз
  const mergedRef = useRef(false);
  const importMutation = useMutation({
    mutationFn: (state: ShelfState) => {
      const meta = loadLocalShelfMeta();
      return apiImportShelf(
        state,
        meta,
        loadLocalReadingSessions(),
        loadLocalPlannedStartDates(),
        loadLocalShelfReasons(),
      );
    },
    onSuccess: () => {
      shelfLogger.info("Гостевая полка импортирована в аккаунт");
      setLocalShelf({});
      setLocalShelfMeta({});
      setLocalReadingSessions({});
      setLocalPlannedStartDates({});
      setLocalShelfReasons({});
      try {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(SHELF_META_KEY);
        localStorage.removeItem(READING_SESSIONS_KEY);
        localStorage.removeItem(PLANNED_START_DATES_KEY);
        localStorage.removeItem(SHELF_REASONS_KEY);
      } catch {
        // ignore
      }
      queryClient.invalidateQueries({ queryKey: shelfQueryKey });
    },
    onError: (err) => {
      shelfLogger.warn("Не удалось импортировать гостевую полку", {
        error: err instanceof Error ? err.message : String(err),
      });
      sileo.error({ title: "Не удалось перенести гостевую полку", description: "Ваши книги сохранены на устройстве. Повторите импорт со страницы полки." });
    },
  });

  // При входе (гость → авторизован) и наличии гостевой полки — импортируем
  useEffect(() => {
    if (isAuthenticated && !mergedRef.current && !importMutation.isError && !importMutation.isPending) {
      mergedRef.current = true;
      const guestShelf = loadLocalShelf();
      if (Object.keys(guestShelf).length > 0) {
        importMutation.mutate(guestShelf);
      }
    }
    if (!isAuthenticated) {
      mergedRef.current = false;
    }
  }, [isAuthenticated, importMutation]);

  // При входе переносим гостевые голоса за статусы чтения в аккаунт
  // (если у аккаунта уже есть голос за книгу — гостевой остаётся отдельным).
  const claimedVotesRef = useRef(false);
  useEffect(() => {
    if (isAuthenticated && !claimedVotesRef.current) {
      claimedVotesRef.current = true;
      const guestToken = getAnonymousId();
      void claimGuestReadingVotes(guestToken)
        .then(() => queryClient.invalidateQueries({ queryKey: ["book"] }))
        .catch((err) => {
          shelfLogger.warn("Не удалось перенести гостевые голоса", {
            error: err instanceof Error ? err.message : String(err),
          });
        });
    }
    if (!isAuthenticated) {
      claimedVotesRef.current = false;
    }
  }, [isAuthenticated, queryClient]);

  // Гость: каждый статус (кроме «Анхола») двигает его накопительный голос.
  // Статус меняется в localStorage, а голос — на сервере; после ответа
  // инвалидируем книгу, чтобы счётчики пересчитались.
  const pushGuestReadingVote = useCallback(
    (
      bookKey: string,
      status: ShelfStatus,
      bookData?: Partial<ShelfBookData>,
    ) => {
      if (!isReadingVoteStatus(status)) return;
      const bookRef =
        bookData?.slug ?? (/^\d+$/.test(bookKey) ? bookKey : null);
      if (!bookRef) return;
      void castReadingStatusVote(bookRef, status, getAnonymousId())
        .then(() => queryClient.invalidateQueries({ queryKey: ["book"] }))
        .catch((err) => {
          shelfLogger.warn("Не удалось учесть гостевой голос", {
            error: err instanceof Error ? err.message : String(err),
          });
        });
    },
    [queryClient],
  );

  // Актуальная полка: авторизованный → серверная, гость → локальная
  const shelf: ShelfState = useMemo(() => {
    if (isAuthenticated) return serverShelf ?? {};
    return localShelf;
  }, [isAuthenticated, serverShelf, localShelf]);

  const aliases = useMemo(() => {
    if (isAuthenticated) return serverShelfData?.[1] ?? {};
    const keys: Record<string, string> = {};
    for (const key of Object.keys(localShelf)) {
      const slug = localShelfMeta[key]?.slug;
      if (slug) keys[slug] = key;
      const edition = editionKey(localShelfMeta[key]);
      if (edition) keys[edition] = key;
    }
    return keys;
  }, [isAuthenticated, serverShelfData, localShelf, localShelfMeta]);

  const slugShelf = useMemo(() => {
    const result: SlugShelfState = {};
    for (const [slug, key] of Object.entries(aliases)) {
      if (shelf[key]) result[slug] = shelf[key];
    }
    return result;
  }, [aliases, shelf]);

  const resolveKey = useCallback((id: string, book?: Partial<ShelfBookData>) => {
    if (shelf[id]) return id;
    const edition = editionKey(book);
    return (book?.slug && aliases[book.slug]) || (edition && aliases[edition]) || id;
  }, [shelf, aliases]);

  // Мутации для авторизованного пользователя (optimistic update)
  const pendingKeys = useMutationState({
    filters: { mutationKey: writeStatusKey, status: "pending" },
    select: (mutation) => (mutation.state.variables as { bookKey: string }).bookKey,
  });
  const setStatusMutation = useMutation({
    mutationKey: writeStatusKey,
    mutationFn: ({
      bookKey,
      status,
      bookData,
    }: {
      bookKey: string;
      status: ShelfStatus;
      bookData?: Partial<ShelfBookData>;
      pulse?: boolean;
      source?: ShelfAnalyticsSource;
    }) => apiSetShelfStatus(bookKey, status, bookData),
    onMutate: ({ bookKey, status, bookData }) => {
      const prev = queryClient.getQueryData<ShelfCache>(shelfQueryKey) ?? [{}, {}];
      const next: ShelfCache = [
        { ...prev[0], [bookKey]: status },
        { ...prev[1] },
      ];
      // Обновить slug-кэш если есть slug
      if (bookData?.slug) {
        next[1][bookData.slug] = bookKey;
      }
      const edition = editionKey(bookData);
      if (edition) next[1][edition] = bookKey;
      queryClient.setQueryData(shelfQueryKey, next);
      return { prev, optimisticKey: bookKey, optimisticStatus: status, bookData };
    },
    // Строковый ключ (книга коллекции) → числовой id, созданный на сервере.
    // Переписываем ключ в кэше, чтобы последующие toggle/remove ходили по числу.
    onSuccess: (
      entry,
      { bookKey, status: targetStatus, bookData, pulse, source },
      context,
    ) => {
      const serverKey = String(entry.bookId);
      const previousStatus = context?.prev[0][serverKey] ?? context?.prev[0][bookKey];
      const eventMeta = {
        bookId: serverKey,
        source: source ?? "unknown",
      };
      if (previousStatus == null) {
        reachYmGoal(YM_GOALS.SHELF_ADD);
        trackShelfEvent("shelf_book_added", {
          ...eventMeta,
          status: targetStatus,
        });
      } else if (previousStatus !== targetStatus) {
        trackShelfEvent("shelf_status_changed", {
          ...eventMeta,
          fromStatus: previousStatus,
          toStatus: targetStatus,
        });
      }
      // Пульс кнопки «Полка» — только для добавлений со страницы книги (opts.pulse)
      if (pulse) announceShelfAddition(bookData?.title, targetStatus);
      const current = queryClient.getQueryData<ShelfCache>(shelfQueryKey) ?? [{}, {}];
      const status = current[0][bookKey];
      if (status === undefined) return;
      const next: ShelfCache = [
        { ...current[0] },
        { ...current[1] },
      ];
      delete next[0][bookKey];
      next[0][serverKey] = status;
      if (bookData?.slug) next[1][bookData.slug] = serverKey;
      const edition = editionKey(bookData);
      if (edition) next[1][edition] = serverKey;
      if (entry.slug) next[1][entry.slug] = serverKey;
      queryClient.setQueryData(shelfQueryKey, next);
    },
    onError: (_err, vars, ctx) => {
      if (ctx?.prev) {
        const current = queryClient.getQueryData<ShelfCache>(shelfQueryKey) ?? [{}, {}];
        const next: ShelfCache = [{ ...current[0] }, { ...current[1] }];
        if (current[0][vars.bookKey] === vars.status) {
          const previousStatus = ctx.prev[0][vars.bookKey];
          if (previousStatus === undefined) delete next[0][vars.bookKey];
          else next[0][vars.bookKey] = previousStatus;
        }
        const aliases = [vars.bookData?.slug, editionKey(vars.bookData)].filter(
          (alias): alias is string => Boolean(alias),
        );
        for (const alias of aliases) {
          if (current[1][alias] !== vars.bookKey) continue;
          const previousAlias = ctx.prev[1][alias];
          if (previousAlias === undefined) delete next[1][alias];
          else next[1][alias] = previousAlias;
        }
        queryClient.setQueryData(shelfQueryKey, next);
      }
      sileo.error({ title: "Не удалось сохранить статус книги", description: "Изменение отменено. Попробуйте ещё раз." });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: shelfQueryKey });
      queryClient.invalidateQueries({ queryKey: ["shelf", "books"] });
      queryClient.invalidateQueries({ queryKey: ["book"] });
    },
  });

  const removeStatusMutation = useMutation({
    mutationFn: ({ bookKey }: { bookKey: string; source?: ShelfAnalyticsSource }) =>
      apiRemoveShelfStatus(bookKey),
    onMutate: ({ bookKey }) => {
      const prev = queryClient.getQueryData<ShelfCache>(shelfQueryKey) ?? [{}, {}];
      queryClient.setQueryData(shelfQueryKey, withoutBooks(prev, new Set([bookKey])));
      return { prev, previousStatus: prev[0][bookKey], removedKeys: new Set([bookKey]) };
    },
    onSuccess: (_result, { bookKey, source }, context) => {
      if (context?.previousStatus) {
        trackShelfEvent("shelf_book_removed", {
          bookId: bookKey,
          status: context.previousStatus,
          source: source ?? "unknown",
        });
      }
      sileo.success({ title: "Книга убрана с полки", duration: 2500 });
    },
    onError: (_err, _bookId, ctx) => {
      if (ctx?.prev && ctx.removedKeys) {
        const current = queryClient.getQueryData<ShelfCache>(shelfQueryKey) ?? [{}, {}];
        queryClient.setQueryData(shelfQueryKey, restoreRemovedBooks(current, ctx.prev, ctx.removedKeys));
      }
      sileo.error({ title: "Не удалось убрать книгу с полки", description: "Изменение отменено. Попробуйте ещё раз." });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: shelfQueryKey });
      queryClient.invalidateQueries({ queryKey: ["shelf", "books"] });
    },
  });

  // Bulk-удаление набора книг одним запросом (секция полки / вся полка)
  const removeBooksMutation = useMutation({
    mutationFn: (bookIds: string[]) => apiRemoveShelfBooks(bookIds),
    onMutate: (bookIds) => {
      const prev = queryClient.getQueryData<ShelfCache>(shelfQueryKey) ?? [{}, {}];
      const removedKeys = new Set(bookIds);
      queryClient.setQueryData(shelfQueryKey, withoutBooks(prev, removedKeys));
      return { prev, removedKeys };
    },
    onSuccess: (removedCount) => {
      if (removedCount > 0) sileo.success({ title: "Книги убраны с полки", duration: 2500 });
    },
    onError: (_err, _bookIds, ctx) => {
      if (ctx?.prev && ctx.removedKeys) {
        const current = queryClient.getQueryData<ShelfCache>(shelfQueryKey) ?? [{}, {}];
        queryClient.setQueryData(shelfQueryKey, restoreRemovedBooks(current, ctx.prev, ctx.removedKeys));
      }
      sileo.error({ title: "Не удалось изменить полку", description: "Изменения отменены. Попробуйте ещё раз." });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: shelfQueryKey });
      queryClient.invalidateQueries({ queryKey: ["shelf", "books"] });
    },
  });

  const toggleStatus = useCallback(
    (
      id: string,
      status: ShelfStatus,
      bookData?: Partial<ShelfBookData>,
      opts?: { pulse?: boolean; source?: ShelfAnalyticsSource },
    ) => {
      const bookKey = resolveKey(id, bookData);
      if (isAuthenticated) {
        const current = serverShelf?.[bookKey];
        if (current === status) {
          removeStatusMutation.mutate({ bookKey, source: opts?.source });
        } else {
          setStatusMutation.mutate({
            bookKey,
            status,
            bookData,
            pulse: opts?.pulse,
            source: opts?.source,
          });
        }
        return;
      }

      // Гость — в localStorage
      setLocalShelf((prev) => {
        const current = prev[bookKey];
        if (current === status) {
          const next = { ...prev };
          delete next[bookKey];
          return next;
        }
        return { ...prev, [bookKey]: status };
      });
      if (localShelf[bookKey] === status) {
        trackShelfEvent("shelf_book_removed", {
          bookId: bookKey,
          status,
          source: opts?.source ?? "unknown",
        });
        setLocalReadingSessions((prev) => {
          if (!prev[bookKey]) return prev;
          const next = { ...prev };
          delete next[bookKey];
          return next;
        });
        setLocalPlannedStartDates((prev) => {
          if (!prev[bookKey]) return prev;
          const next = { ...prev };
          delete next[bookKey];
          return next;
        });
      } else {
        trackShelfEvent(
          localShelf[bookKey]
            ? "shelf_status_changed"
            : "shelf_book_added",
          localShelf[bookKey]
            ? {
                bookId: bookKey,
                fromStatus: localShelf[bookKey],
                toStatus: status,
                source: opts?.source ?? "unknown",
              }
            : {
                bookId: bookKey,
                status,
                source: opts?.source ?? "unknown",
              },
        );
        if (localShelf[bookKey] == null) reachYmGoal(YM_GOALS.SHELF_ADD);
        setLocalReadingSessions((prev) =>
          applyLocalStatusToSessions(prev, bookKey, localShelf[bookKey], status),
        );
        if (status !== "want_to_read") {
          setLocalPlannedStartDates((prev) => {
            if (!prev[bookKey]) return prev;
            const next = { ...prev };
            delete next[bookKey];
            return next;
          });
        }
        pushGuestReadingVote(bookKey, status, bookData);
      }
      // Данные книги для будущего импорта (строка → Book в БД)
      setLocalShelfMeta((prev) => {
        const book = toShelfBookData(bookData);
        if (!book) return prev;
        return { ...prev, [bookKey]: { ...prev[bookKey], ...book } };
      });
      if (status !== "anhol") {
        setLocalShelfReasons((prev) => {
          if (!prev[bookKey]) return prev;
          const next = { ...prev };
          delete next[bookKey];
          return next;
        });
      }
      if (opts?.pulse) announceShelfAddition(bookData?.title, status);
    },
    [
      isAuthenticated,
      serverShelf,
      resolveKey,
      localShelf,
      setStatusMutation,
      removeStatusMutation,
      announceShelfAddition,
      pushGuestReadingVote,
    ],
  );

  const setStatus = useCallback(
    (
      id: string,
      status: ShelfStatus,
      bookData?: Partial<ShelfBookData>,
      opts?: { pulse?: boolean; source?: ShelfAnalyticsSource },
    ) => {
      const bookKey = resolveKey(id, bookData);
      if (isAuthenticated) {
        setStatusMutation.mutate({ bookKey, status, bookData, pulse: opts?.pulse, source: opts?.source });
      } else {
        const previousStatus = localShelf[bookKey];
        if (previousStatus == null) {
          reachYmGoal(YM_GOALS.SHELF_ADD);
          trackShelfEvent("shelf_book_added", {
            bookId: bookKey,
            status,
            source: opts?.source ?? "unknown",
          });
        } else if (previousStatus !== status) {
          trackShelfEvent("shelf_status_changed", {
            bookId: bookKey,
            fromStatus: previousStatus,
            toStatus: status,
            source: opts?.source ?? "unknown",
          });
        }
        setLocalShelf((prev) => ({ ...prev, [bookKey]: status }));
        setLocalReadingSessions((prev) =>
          applyLocalStatusToSessions(prev, bookKey, localShelf[bookKey], status),
        );
        if (status !== "want_to_read") {
          setLocalPlannedStartDates((prev) => {
            if (!prev[bookKey]) return prev;
            const next = { ...prev };
            delete next[bookKey];
            return next;
          });
        }
        const book = toShelfBookData(bookData);
        if (book) {
          setLocalShelfMeta((prev) => ({ ...prev, [bookKey]: { ...prev[bookKey], ...book } }));
        }
        if (status !== "anhol") {
          setLocalShelfReasons((prev) => {
            if (!prev[bookKey]) return prev;
            const next = { ...prev };
            delete next[bookKey];
            return next;
          });
        }
        if (previousStatus !== status) {
          pushGuestReadingVote(bookKey, status, bookData);
        }
        if (opts?.pulse) announceShelfAddition(bookData?.title, status);
      }
    },
    [
      isAuthenticated,
      localShelf,
      setStatusMutation,
      announceShelfAddition,
      resolveKey,
      pushGuestReadingVote,
    ],
  );

  const saveGuestPlan = useCallback(
    (key: string, data: ShelfBookData) => {
      const book = toShelfBookData(data);
      if (isAuthenticated || !book) return "failed";
      if (localShelf[key] || (book.slug && slugShelf[book.slug])) return "stale";
      const result = persistGuestPlan(localShelf, localShelfMeta, key, book);
      if (result === "saved") {
        setStatus(key, "want_to_read", book, { pulse: true, source: "reading_intent" });
      }
      return result;
    },
    [isAuthenticated, localShelf, localShelfMeta, slugShelf, setStatus],
  );

  const updateGuestReadingSession = useCallback(
    (
      bookId: string,
      sessionId: string | number,
      updates: ShelfReadingSessionUpdate,
    ) => {
      if (isAuthenticated) return;
      setLocalReadingSessions((prev) => ({
        ...prev,
        [bookId]: (prev[bookId] ?? []).map((session) =>
          session.id === sessionId || session.clientId === sessionId
            ? { ...session, ...updates }
            : session,
        ),
      }));
    },
    [isAuthenticated],
  );

  const createGuestReadingSession = useCallback(
    (bookId: string, updates: ShelfReadingSessionUpdate) => {
      if (isAuthenticated) return;
      const status = localShelf[bookId];
      if (status !== "reading" && status !== "read") {
        throw new Error("Сессию чтения можно создать только для начатой книги");
      }
      const session = createLocalReadingSession(status);
      setLocalReadingSessions((prev) => ({
        ...prev,
        [bookId]: [
          ...(prev[bookId] ?? []),
          {
            ...session,
            startedAt: updates.startedAt ?? null,
            finishedAt: updates.finishedAt ?? null,
            currentPage: updates.currentPage ?? null,
            rating: updates.rating ?? null,
          },
        ],
      }));
    },
    [isAuthenticated, localShelf],
  );

  const deleteGuestReadingSession = useCallback(
    (bookId: string, sessionId: string | number) => {
      if (isAuthenticated) return;
      setLocalReadingSessions((prev) => ({
        ...prev,
        [bookId]: (prev[bookId] ?? []).filter(
          (session) => session.id !== sessionId && session.clientId !== sessionId,
        ),
      }));
    },
    [isAuthenticated],
  );

  const clearGuestReadingSessions = useCallback(
    (bookId: string) => {
      if (isAuthenticated) return;
      setLocalReadingSessions((prev) => {
        if (!prev[bookId]) return prev;
        const next = { ...prev };
        delete next[bookId];
        return next;
      });
    },
    [isAuthenticated],
  );

  const setGuestShelfReason = useCallback(
    (bookId: string, reason: string | null) => {
      if (isAuthenticated) return;
      setLocalShelfReasons((prev) => {
        const trimmed = reason?.trim() ? reason.trim() : null;
        if (!trimmed) {
          if (!prev[bookId]) return prev;
          const next = { ...prev };
          delete next[bookId];
          return next;
        }
        return { ...prev, [bookId]: trimmed };
      });
    },
    [isAuthenticated],
  );

  const updateGuestPlannedStartDate = useCallback(
    (bookId: string, plannedStartAt: string | null) => {
      if (isAuthenticated) return;
      if (localShelf[bookId] !== "want_to_read") {
        throw new Error("Желаемую дату можно задать только для книг в планах");
      }
      setLocalPlannedStartDates((prev) => {
        if (plannedStartAt) return { ...prev, [bookId]: plannedStartAt };
        if (!prev[bookId]) return prev;
        const next = { ...prev };
        delete next[bookId];
        return next;
      });
    },
    [isAuthenticated, localShelf],
  );

  const removeStatus = useCallback(
    (bookKey: string) => {
      if (isAuthenticated) {
        removeStatusMutation.mutate({ bookKey, source: "shelf_page" });
      } else {
        const previousStatus = localShelf[bookKey];
        if (previousStatus) {
          trackShelfEvent("shelf_book_removed", {
            bookId: bookKey,
            status: previousStatus,
            source: "shelf_page",
          });
        }
        setLocalShelf((prev) => {
          if (!prev[bookKey]) return prev;
          const next = { ...prev };
          delete next[bookKey];
          return next;
        });
        setLocalReadingSessions((prev) => {
          if (!prev[bookKey]) return prev;
          const next = { ...prev };
          delete next[bookKey];
          return next;
        });
        setLocalShelfMeta((prev) => {
          if (!prev[bookKey]) return prev;
          const next = { ...prev };
          delete next[bookKey];
          return next;
        });
        setLocalPlannedStartDates((prev) => {
          if (!prev[bookKey]) return prev;
          const next = { ...prev };
          delete next[bookKey];
          return next;
        });
        setLocalShelfReasons((prev) => {
          if (!prev[bookKey]) return prev;
          const next = { ...prev };
          delete next[bookKey];
          return next;
        });
      }
    },
    [isAuthenticated, localShelf, removeStatusMutation],
  );

  const removeBooks = useCallback(
    (bookKeys: string[]) => {
      if (bookKeys.length === 0) return;
      if (isAuthenticated) {
        removeBooksMutation.mutate(bookKeys);
      } else {
        const keySet = new Set(bookKeys);
        setLocalShelf((prev) => {
          const next: ShelfState = {};
          for (const [bookKey, status] of Object.entries(prev)) {
            if (!keySet.has(bookKey)) next[bookKey] = status;
          }
          return next;
        });
        setLocalShelfMeta((prev) => {
          const next: ShelfMeta = {};
          for (const [bookKey, data] of Object.entries(prev)) {
            if (!keySet.has(bookKey)) next[bookKey] = data;
          }
          return next;
        });
        setLocalReadingSessions((prev) => {
          const next = { ...prev };
          for (const bookKey of keySet) delete next[bookKey];
          return next;
        });
        setLocalPlannedStartDates((prev) => {
          const next = { ...prev };
          for (const bookKey of keySet) delete next[bookKey];
          return next;
        });
      }
    },
    [isAuthenticated, removeBooksMutation],
  );

  const clearShelf = useCallback(() => {
    if (isAuthenticated) {
      const current = serverShelf ?? {};
      const bookKeys = Object.keys(current);
      if (bookKeys.length > 0) {
        removeBooksMutation.mutate(bookKeys, {
          onSuccess: (count) => {
            if (count > 0) trackShelfEvent("shelf_books_cleared", { source: "shelf_page", count });
          },
        });
      } else {
        queryClient.setQueryData<ShelfCache>(shelfQueryKey, [{}, {}]);
      }
    } else {
      const count = Object.keys(localShelf).length;
      setLocalShelf({});
      setLocalShelfMeta({});
      setLocalReadingSessions({});
      setLocalPlannedStartDates({});
      setLocalShelfReasons({});
      if (count > 0) trackShelfEvent("shelf_books_cleared", { source: "shelf_page", count });
      try {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(SHELF_META_KEY);
        localStorage.removeItem(READING_SESSIONS_KEY);
        localStorage.removeItem(PLANNED_START_DATES_KEY);
        localStorage.removeItem(SHELF_REASONS_KEY);
      } catch {
        // ignore
      }
    }
  }, [isAuthenticated, serverShelf, localShelf, queryClient, removeBooksMutation]);

  const retryGuestShelfImport = useCallback(() => {
    if (!isAuthenticated || importMutation.isPending) return;
    const guestShelf = loadLocalShelf();
    if (Object.keys(guestShelf).length === 0) return;
    mergedRef.current = true;
    importMutation.mutate(guestShelf);
  }, [isAuthenticated, importMutation]);

  const importLocalShelf = useCallback(async () => {
    if (!isAuthenticated || importMutation.isPending) return;
    const guestShelf = loadLocalShelf();
    if (Object.keys(guestShelf).length === 0) return;
    mergedRef.current = true;
    await importMutation.mutateAsync(guestShelf);
  }, [isAuthenticated, importMutation]);

  const counts = useMemo(() => {
    let readCount = 0;
    let wantToReadCount = 0;
    let readingCount = 0;
    let anholCount = 0;
    for (const status of Object.values(shelf)) {
      if (status === "read") readCount += 1;
      else if (status === "want_to_read") wantToReadCount += 1;
      else if (status === "reading") readingCount += 1;
      else if (status === "anhol") anholCount += 1;
    }
    return {
      readCount,
      wantToReadCount,
      readingCount,
      anholCount,
      totalCount: readCount + wantToReadCount + readingCount + anholCount,
    };
  }, [shelf]);

  const value: BookshelfContextType = {
    shelf,
    slugShelf,
    guestBookMeta: localShelfMeta,
    guestReadingSessions: localReadingSessions,
    guestPlannedStartDates: localPlannedStartDates,
    guestShelfReasons: localShelfReasons,
    isLoading: isAuthenticated ? isServerLoading : false,
    isSaving: (id, book) => isAuthenticated && pendingKeys.includes(resolveKey(id, book)),
    totalCount: counts.totalCount,
    readCount: counts.readCount,
    wantToReadCount: counts.wantToReadCount,
    readingCount: counts.readingCount,
    anholCount: counts.anholCount,
    toggleStatus,
    saveGuestPlan: isAuthenticated ? undefined : saveGuestPlan,
    setStatus,
    updateGuestReadingSession,
    createGuestReadingSession,
    deleteGuestReadingSession,
    clearGuestReadingSessions,
    setGuestShelfReason,
    shelfAdditionPulse,
    updateGuestPlannedStartDate,
    removeStatus,
    removeBooks,
    clearShelf,
    guestShelfImportStatus: importMutation.isPending ? "pending" : importMutation.isError ? "error" : "idle",
    retryGuestShelfImport,
    importLocalShelf,
  };

  return (
    <BookshelfContext.Provider value={value}>{children}</BookshelfContext.Provider>
  );
}

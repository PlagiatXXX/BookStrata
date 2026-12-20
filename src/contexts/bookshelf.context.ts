import { createContext } from "react";
import type {
  ShelfStatus,
  ShelfState,
  SlugShelfState,
  ShelfBookData,
  ShelfReadingSession,
  ShelfReadingSessionUpdate,
} from "@/lib/shelfApi";
import type { ShelfAnalyticsSource } from "@/lib/shelfAnalytics";

/** Статус «Прочитал» — подтип статусов полки (для совместимости со старым кодом) */
export type ReadStatus = Extract<ShelfStatus, "read">;

/** Данные книг гостевой полки (ключ книги → данные для карточки/импорта) */
export type GuestBookMeta = Record<string, ShelfBookData>;
export type GuestReadingSessions = Record<string, ShelfReadingSession[]>;
export type GuestPlannedStartDates = Record<string, string>;
export type GuestShelfReasons = Record<string, string>;

export interface BookshelfContextType {
  /** Вся полка: bookId (string) → статус */
  shelf: ShelfState;
  /** Полка по slug: slug → статус (для матчинга с книгами коллекций) */
  slugShelf: SlugShelfState;
  /** Данные книг гостевой полки (localStorage) — для карточек неавторизованного */
  guestBookMeta: GuestBookMeta;
  guestReadingSessions: GuestReadingSessions;
  guestPlannedStartDates: GuestPlannedStartDates;
  guestShelfReasons: GuestShelfReasons;
  isLoading: boolean;
  isSaving?: (id: string, book?: Partial<ShelfBookData>) => boolean;
  totalCount: number;
  readCount: number;
  wantToReadCount: number;
  readingCount: number;
  anholCount: number;
  /**
   * Установить статус книги (взаимоисключающие: одна книга = один статус).
   * Повторный клик по активному статусу — снимает отметку.
   * bookData — данные книги для find-or-create (нужны для строковых ключей
   * книг коллекций; для числовых id можно не передавать).
   */
  toggleStatus: (
    bookId: string,
    status: ShelfStatus,
    bookData?: Partial<ShelfBookData>,
    opts?: { pulse?: boolean; source?: ShelfAnalyticsSource },
  ) => void;
  /** Только для гостя: добавить отсутствующую книгу с проверкой записи. */
  saveGuestPlan?: (
    bookId: string,
    bookData: ShelfBookData,
  ) => "saved" | "stale" | "failed";
  /** Установить статус без toggle-логики */
  setStatus: (
    bookId: string,
    status: ShelfStatus,
    bookData?: Partial<ShelfBookData>,
    opts?: { pulse?: boolean; source?: ShelfAnalyticsSource },
  ) => void;
  updateGuestReadingSession: (
    bookId: string,
    sessionId: string | number,
    updates: ShelfReadingSessionUpdate,
  ) => void;
  createGuestReadingSession: (
    bookId: string,
    updates: ShelfReadingSessionUpdate,
  ) => void;
  deleteGuestReadingSession?: (bookId: string, sessionId: string | number) => void;
  clearGuestReadingSessions?: (bookId: string) => void;
  /** Последнее добавление на полку — пульс кнопки «Полка» в шапке */
  shelfAdditionPulse?: { id: number; title: string; status: ShelfStatus } | null;
  updateGuestPlannedStartDate: (
    bookId: string,
    plannedStartAt: string | null,
  ) => void;
  setGuestShelfReason?: (bookId: string, reason: string | null) => void;
  /** Снять отметку */
  removeStatus: (bookId: string) => void;
  /** Снять отметки с набора книг одним запросом (секция/вся полка) */
  removeBooks: (bookIds: string[]) => void;
  /** Очистить полку целиком (используется при создании тир-листа «из всех») */
  clearShelf: () => void;
  /** Состояние автоматического импорта гостевой полки после входа */
  guestShelfImportStatus?: "idle" | "pending" | "error";
  /** Повторить неудачный импорт гостевой полки */
  retryGuestShelfImport?: () => void;
  /** Импортировать гостевую полку в аккаунт */
  importLocalShelf: () => Promise<void>;
}

export const BookshelfContext = createContext<BookshelfContextType | undefined>(
  undefined,
);

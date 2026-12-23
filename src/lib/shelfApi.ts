import { apiClient } from "./api-client";
import { editionKey } from "./shelfIdentity";

/** Статус книги в «Моей полке» */
export type ShelfStatus = "read" | "want_to_read" | "reading" | "anhol";

/** Полка как state: ключ книги (string — как во фронтовых Book.id) → статус */
export type ShelfState = Record<string, ShelfStatus>;

/** Статусы по slug или составному ключу внешнего издания source:id. */
export type SlugShelfState = Record<string, ShelfStatus>;

/** Данные книги для find-or-create на сервере (для книг коллекций) */
export interface ShelfBookData {
  title: string;
  author?: string;
  coverImageUrl?: string;
  genre?: string;
  description?: string;
  slug?: string;
  pageCount?: number;
  /** Внешний идентификатор из поиска — для матчинга и черновика в админке */
  externalId?: string;
  source?: "google_books" | "open_library" | "livelib";
  publishedYear?: number;
}

interface ApiShelfEntry {
  source?: string;
  externalId?: string;
  bookId: number;
  status: ShelfStatus;
  slug: string | null;
}

interface ApiImportResponse {
  imported: number;
  skipped?: number;
}

export interface ShelfImportResult {
  imported: number;
  skipped: number;
}

export interface ShelfImportOptions {
  /** Не перезаписывать книги, которые уже есть на полке (LiveLib-импорт) */
  skipExisting?: boolean;
}

interface ApiRemoveResponse {
  removed: number;
}

/**
 * Убрать данные, которые нельзя слать на сервер (NaN/пустые), и обрезать
 * строки до лимитов JSON Schema бэка (setShelfStatusSchema/importShelfSchema):
 * иначе Fastify отвечает 400 ещё до хендлера. coverImageUrl длиннее 500
 * не режем (обрезанный URL бесполезен) — просто не отправляем поле.
 */
function toApiBookData(
  book: Partial<ShelfBookData>,
): ShelfBookData | undefined {
  if (!book?.title) return undefined;
  const data: ShelfBookData = { title: book.title.slice(0, 500) };
  if (book.author) data.author = book.author.slice(0, 300);
  if (book.coverImageUrl && book.coverImageUrl.length <= 500) {
    data.coverImageUrl = book.coverImageUrl;
  }
  if (book.genre) data.genre = book.genre.slice(0, 200);
  if (book.description) data.description = book.description.slice(0, 5000);
  if (book.slug) data.slug = book.slug.slice(0, 300);
  if (book.pageCount) data.pageCount = book.pageCount;
  if (book.externalId) data.externalId = book.externalId.slice(0, 200);
  if (book.source) data.source = book.source;
  if (book.publishedYear) data.publishedYear = book.publishedYear;
  return data;
}

/** Числовой ключ — id существующей книги в таблице Book (как resolveBookId на бэке) */
function isNumericBookKey(bookKey: string): boolean {
  const parsed = Number(bookKey);
  return Number.isInteger(parsed) && parsed > 0;
}

export type ShelfCache = [
  statuses: ShelfState,
  aliases: Record<string, string>,
];

export async function fetchShelf(): Promise<ShelfCache> {
  const entries = await apiClient.get<ApiShelfEntry[]>("/shelf");
  const state: ShelfState = {};
  const aliases: Record<string, string> = {};
  for (const entry of entries) {
    state[String(entry.bookId)] = entry.status;
    if (entry.slug) {
      aliases[entry.slug] = String(entry.bookId);
    }
    const edition = editionKey(entry);
    if (edition) aliases[edition] = String(entry.bookId);
  }
  return [state, aliases];
}

/** Книга полки (снимок из таблицы Book) */
export interface ShelfBook {
  id: number | string;
  title: string;
  author: string | null;
  /** Slug страницы автора (authorRel), null — у автора нет страницы */
  authorSlug?: string | null;
  coverImageUrl: string;
  genre: string | null;
  description: string | null;
  slug: string | null;
  pageCount: number | null;
  /** Цикл книги, если известен сайту */
  series?: { name: string; slug: string; order: number | null } | null;
}

export interface ShelfBookEntry {
  bookId: number | string;
  status: ShelfStatus;
  plannedStartAt: string | null;
  /** Причина книги в «Анхоле» (только для статуса anhol) */
  reason?: string | null;
  /** Порядок во вкладке «Все книги» */
  sortOrder?: number | null;
  /** Порядок во вкладке своего статуса */
  statusSortOrder?: number | null;
  /** Книга начинает новый ряд шкафа во вкладке «Все книги» */
  rowStart?: boolean;
  /** Разрыв ряда внутри вкладки статуса (у вкладок свой срез порядка) */
  statusRowStart?: boolean;
  /** Дата добавления на полку (ISO) — tie-break для null-порядков */
  createdAt?: string;
  book: ShelfBook;
  readingSessions: ShelfReadingSession[];
}

export interface ShelfReadingSession {
  id: number | string;
  clientId?: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  currentPage: number | null;
  rating: number | null;
}

export interface ShelfReadingSessionUpdate {
  currentPage?: number | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  rating?: number | null;
}

/**
 * Полка с данными книг — для страницы «Полка».
 * Только для авторизованного пользователя.
 */
export async function fetchShelfBooks(): Promise<ShelfBookEntry[]> {
  return apiClient.get<ShelfBookEntry[]>("/shelf/books");
}

/**
 * Установить статус книги (upsert).
 * bookKey — число (id таблицы Book) или строковый ключ книги коллекции
 * ("curated_..."); для строкового ключа bookData нужна для find-or-create.
 * Возвращает числовой id книги — фронт подменяет им строковый ключ.
 */
export async function apiSetShelfStatus(
  bookKey: string,
  status: ShelfStatus,
  bookData?: Partial<ShelfBookData>,
  reason?: string,
): Promise<{ bookId: number; slug: string | null }> {
  const body: Record<string, unknown> = { status };
  if (reason !== undefined) body.reason = reason;
  // book нужен серверу только для строковых ключей (find-or-create).
  // Для числового id сервер берёт существующую запись Book и игнорирует book,
  // но валидирует его — лишняя поверхность для 400 (длинные поля внешнего поиска).
  if (!isNumericBookKey(bookKey)) {
    const book = toApiBookData(bookData ?? {});
    if (book) body.book = book;
  }
  const entry = await apiClient.put<ApiShelfEntry>(
    `/shelf/books/${encodeURIComponent(bookKey)}`,
    body,
  );
  return { bookId: entry.bookId, slug: entry.slug ?? null };
}

export async function apiUpdateReadingSession(
  bookId: string,
  sessionId: number,
  updates: ShelfReadingSessionUpdate,
): Promise<void> {
  await apiClient.patch(
    `/shelf/books/${encodeURIComponent(bookId)}/reading-sessions/${sessionId}`,
    updates,
  );
}

export async function apiCreateReadingSession(
  bookId: string,
  updates: ShelfReadingSessionUpdate,
): Promise<ShelfReadingSession> {
  return apiClient.post<ShelfReadingSession>(
    `/shelf/books/${encodeURIComponent(bookId)}/reading-sessions`,
    updates,
  );
}

export async function apiDeleteReadingSession(
  bookId: string,
  sessionId: number,
): Promise<void> {
  await apiClient.delete(
    `/shelf/books/${encodeURIComponent(bookId)}/reading-sessions/${sessionId}`,
  );
}

export async function apiClearReadingSessions(bookId: string): Promise<void> {
  await apiClient.delete(
    `/shelf/books/${encodeURIComponent(bookId)}/reading-sessions`,
  );
}

export interface ShelfVisibility {
  isPublic: boolean;
}

export async function fetchShelfVisibility(): Promise<ShelfVisibility> {
  return apiClient.get<ShelfVisibility>("/shelf/visibility");
}

export async function updateShelfVisibility(
  isPublic: boolean,
): Promise<ShelfVisibility> {
  return apiClient.patch<ShelfVisibility>("/shelf/visibility", { isPublic });
}

export interface PublicShelfOwner {
  id: number;
  username: string;
  avatarUrl: string | null;
  bio: string | null;
}

export type PublicShelfResponse =
  | {
      isPublic: false;
      owner: PublicShelfOwner;
      /** Только staff/владелец при закрытой полке: превью, а не публичный доступ */
      entries?: ShelfBookEntry[];
      isStaffPreview?: boolean;
    }
  | { isPublic: true; owner: PublicShelfOwner; entries: ShelfBookEntry[] };

export async function fetchPublicShelf(
  username: string,
): Promise<PublicShelfResponse> {
  return apiClient.get<PublicShelfResponse>(
    `/shelf/public/${encodeURIComponent(username)}`,
  );
}

export async function apiUpdatePlannedStartDate(
  bookId: string,
  plannedStartAt: string | null,
): Promise<void> {
  await apiClient.patch(
    `/shelf/books/${encodeURIComponent(bookId)}/planned-start-date`,
    { plannedStartAt },
  );
}

/** Снять отметку с книги (по ключу; числовые ключи удаляют, остальные — no-op) */
export async function apiRemoveShelfStatus(bookKey: string): Promise<void> {
  await apiClient.delete(`/shelf/books/${encodeURIComponent(bookKey)}`);
}

interface ApiReorderResponse {
  updated: number;
}

/** Переупорядочить книги полки после drag-and-drop (в пределах статуса) */
export async function apiReorderShelf(
  bookIds: number[],
  status?: ShelfStatus,
  rowStartIds?: number[],
): Promise<number> {
  const result = await apiClient.put<ApiReorderResponse>("/shelf/reorder", {
    bookIds,
    ...(status ? { status } : {}),
    ...(rowStartIds ? { rowStartIds } : {}),
  });
  return result.updated;
}

/** Снять отметки с набора книг одним запросом (секция/вся полка) */
export async function apiRemoveShelfBooks(bookKeys: string[]): Promise<number> {
  const result = await apiClient.post<ApiRemoveResponse>("/shelf/remove", {
    bookKeys,
  });
  return result.removed;
}

/**
 * Импортировать гостевую полку в аккаунт после входа.
 * Для строковых ключей нужны данные книги — берутся из гостевого meta.
 */
export async function apiImportShelf(
  state: ShelfState,
  meta: Record<string, ShelfBookData>,
  readingSessions: Record<string, ShelfReadingSession[]> = {},
  plannedStartDates: Record<string, string> = {},
  reasons: Record<string, string> = {},
  options?: ShelfImportOptions,
): Promise<ShelfImportResult> {
  const items = Object.entries(state).map(([bookKey, status]) => {
    const book = toApiBookData(meta[bookKey] ?? {});
    const sessions = (readingSessions[bookKey] ?? []).map((session) => ({
      clientId:
        session.clientId ??
        (typeof session.id === "string" ? session.id : undefined),
      startedAt: session.startedAt,
      finishedAt: session.finishedAt,
      currentPage: session.currentPage,
      rating: session.rating,
    }));
    return {
      bookKey,
      status,
      ...(status === "anhol" && reasons[bookKey]
        ? { reason: reasons[bookKey] }
        : {}),
      ...(status === "want_to_read" && plannedStartDates[bookKey]
        ? { plannedStartAt: plannedStartDates[bookKey] }
        : {}),
      ...(book ? { book } : {}),
      ...(sessions.length > 0 ? { readingSessions: sessions } : {}),
    };
  });
  const result = await apiClient.post<ApiImportResponse>("/shelf/import", {
    items,
    ...(options?.skipExisting ? { skipExisting: true } : {}),
  });
  return {
    imported: result.imported ?? 0,
    skipped: result.skipped ?? 0,
  };
}

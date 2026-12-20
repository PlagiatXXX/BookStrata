import type { DnaBookItemData, ReadingDnaResponseData } from "@/lib/readingDnaApi";

/**
 * Утилиты для работы с ключами LocalStorage страницы Книжного ДНК.
 * Обеспечивают изоляцию данных между авторизованными пользователями и гостями,
 * исключая утечку чужих билетов и черновиков между сессиями.
 */

export const LEGACY_DNA_TICKET_KEY = "bs_reading_dna_ticket";
export const LEGACY_DNA_DRAFT_KEY = "bs_reading_dna_draft";
export const DNA_THEME_KEY = "bs_reading_dna_theme";
export const DNA_GUEST_TOKEN_KEY = "bs_reading_dna_guest_token";

const DNA_AXIS_KEYS = ["storyFocus", "emotionalWeight", "pace", "darkness", "scope", "complexity"] as const;
const DNA_STORAGE_VERSION = 1;

export function encodeDnaStorage<T>(data: T): { __dnaStorageVersion: number; data: T } {
  return { __dnaStorageVersion: DNA_STORAGE_VERSION, data };
}

/** Поддерживает текущую версию формата и прежние записи без оболочки. */
export function decodeDnaStorage(value: unknown): unknown | null {
  if (!value || typeof value !== "object" || !("__dnaStorageVersion" in value)) return value;
  const stored = value as { __dnaStorageVersion?: unknown; data?: unknown };
  return stored.__dnaStorageVersion === DNA_STORAGE_VERSION ? stored.data ?? null : null;
}

/** Нормализует сохранённые значения осей: некорректные значения и числа вне диапазона заменяются нейтральным значением. */
export function normalizeDnaBooks(value: unknown, limit = 3): (DnaBookItemData | null)[] {
  if (!Array.isArray(value)) return [];
  return Array.from({ length: limit }, (_, index) => isDnaBook(value[index]) ? value[index] : null);
}

export function normalizeDnaTouchedAxes(value: unknown): Record<string, boolean> {
  if (!value || typeof value !== "object") return {};
  const source = value as Record<string, unknown>;
  return Object.fromEntries(DNA_AXIS_KEYS
    .filter((key) => typeof source[key] === "boolean")
    .map((key) => [key, source[key] as boolean]));
}

export function normalizeDnaAxes(value: unknown): Record<(typeof DNA_AXIS_KEYS)[number], number> {
  const source = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return Object.fromEntries(DNA_AXIS_KEYS.map((key) => {
    const axis = source[key];
    return [key, typeof axis === "number" && Number.isFinite(axis) && axis >= 0 && axis <= 100 ? axis : 0];
  })) as Record<(typeof DNA_AXIS_KEYS)[number], number>;
}

export function isDnaBook(value: unknown): value is DnaBookItemData {
  if (!value || typeof value !== "object") return false;
  const book = value as Record<string, unknown>;
  return typeof book.title === "string" &&
    (book.author === undefined || typeof book.author === "string") &&
    (book.bookId === undefined || (typeof book.bookId === "number" && Number.isFinite(book.bookId))) &&
    (book.coverImageUrl === undefined || typeof book.coverImageUrl === "string");
}

/** Проверяет структуру кэшированного билета и приводит необязательные поля к безопасным значениям. */
export function parseDnaTicket(value: unknown): ReadingDnaResponseData | null {
  const decoded = decodeDnaStorage(value);
  if (!decoded || typeof decoded !== "object") return null;
  const ticket = decoded as Record<string, unknown>;
  if (!Number.isFinite(ticket.id) || typeof ticket.ticketNumber !== "string" ||
      typeof ticket.archetype !== "string" || typeof ticket.archetypeName !== "string" ||
      !ticket.axes || typeof ticket.axes !== "object" || !Array.isArray(ticket.favoriteBooks) ||
      !ticket.favoriteBooks.every(isDnaBook)) return null;

  const optionalStringArrays = [ticket.likedGenres, ticket.dislikedGenres, ticket.favoriteAuthors];
  if (optionalStringArrays.some((items) => items !== undefined &&
      (!Array.isArray(items) || !items.every((item) => typeof item === "string")))) return null;
  const counters = [ticket.viewsCount, ticket.shareCount, ticket.duelsCount];
  if (counters.some((count) => count !== undefined &&
      (typeof count !== "number" || !Number.isFinite(count) || count < 0))) return null;
  if (ticket.createdAt !== undefined && typeof ticket.createdAt !== "string") return null;

  return {
    ...ticket,
    axes: normalizeDnaAxes(ticket.axes),
    favoriteBooks: ticket.favoriteBooks,
    likedGenres: ticket.likedGenres ?? [],
    dislikedGenres: ticket.dislikedGenres ?? [],
    favoriteAuthors: ticket.favoriteAuthors ?? [],
    viewsCount: ticket.viewsCount ?? 0,
    shareCount: ticket.shareCount ?? 0,
    duelsCount: ticket.duelsCount ?? 0,
    createdAt: ticket.createdAt ?? "",
  } as ReadingDnaResponseData;
}

/**
 * Возвращает существующий гостевой токен Reading DNA или создаёт новый.
 */
export function getOrCreateDnaGuestToken(): string {
  try {
    const existing = localStorage.getItem(DNA_GUEST_TOKEN_KEY);
    if (existing) return existing;
    const token =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `dna_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(DNA_GUEST_TOKEN_KEY, token);
    return token;
  } catch {
    return `dna_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
  }
}

export function getDnaGuestToken(): string | null {
  try {
    return localStorage.getItem(DNA_GUEST_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function clearDnaGuestToken(): void {
  try {
    localStorage.removeItem(DNA_GUEST_TOKEN_KEY);
  } catch {
    // ignore
  }
}

/**
 * Ключ для сохранения билета читательского ДНК.
 * Для авторизованного пользователя привязывается к userId,
 * для неавторизованного используется гостевой ключ.
 */
export function getDnaTicketStorageKey(userId?: number | null): string {
  return userId ? `bs_reading_dna_ticket_user_${userId}` : "bs_reading_dna_ticket_guest";
}

/**
 * Ключ для сохранения черновика ответов теста.
 */
export function getDnaDraftStorageKey(userId?: number | null): string {
  return userId ? `bs_reading_dna_draft_user_${userId}` : "bs_reading_dna_draft_guest";
}

/**
 * Удаляет устаревшие глобальные неизолированные ключи,
 * предотвращая появление чужих билетов прошлых версий.
 */
export function cleanupLegacyDnaStorage(): void {
  try {
    localStorage.removeItem(LEGACY_DNA_TICKET_KEY);
    localStorage.removeItem(LEGACY_DNA_DRAFT_KEY);
  } catch {
    // игнорируем ошибки в средах без доступа к localStorage
  }
}

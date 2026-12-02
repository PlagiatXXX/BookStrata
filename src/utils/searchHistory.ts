// src/utils/searchHistory.ts
// История поиска книг на странице рейтингов: последние 4 запроса в localStorage.

import { StorageService } from "@/lib/storage";

export const SEARCH_HISTORY_KEY = "rankings_search_history";
export const MAX_SEARCH_HISTORY = 4;
export const MIN_SEARCH_HISTORY_LENGTH = 2;

/** Нормализует произвольное значение из localStorage в список запросов. */
function normalizeHistory(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of value) {
    if (typeof item !== "string") continue;
    const query = item.trim();
    if (!query) continue;

    const key = query.toLowerCase();
    if (seen.has(key)) continue;

    seen.add(key);
    result.push(query);
    if (result.length === MAX_SEARCH_HISTORY) break;
  }

  return result;
}

export function readSearchHistory(): string[] {
  return normalizeHistory(StorageService.getJson<unknown>(SEARCH_HISTORY_KEY));
}

export function addSearchHistory(rawQuery: string): string[] {
  const query = rawQuery.trim();
  if (query.length < MIN_SEARCH_HISTORY_LENGTH) {
    return readSearchHistory();
  }

  const next = normalizeHistory([query, ...readSearchHistory()]);
  StorageService.setJson(SEARCH_HISTORY_KEY, next);
  return next;
}

export function removeSearchHistory(rawQuery: string): string[] {
  const key = rawQuery.trim().toLowerCase();
  const next = readSearchHistory().filter(
    (item) => item.toLowerCase() !== key,
  );
  StorageService.setJson(SEARCH_HISTORY_KEY, next);
  return next;
}

export function clearSearchHistory(): void {
  StorageService.remove(SEARCH_HISTORY_KEY);
}

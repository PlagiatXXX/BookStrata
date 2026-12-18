import { useEffect, useState } from "react";

/** Читает сохранённое состояние сворачивания из localStorage. */
export function readStoredCollapsed(key: string, defaultValue: boolean): boolean {
  try {
    const raw = localStorage.getItem(key);
    if (raw === "true") return true;
    if (raw === "false") return false;
  } catch {
    // localStorage может быть недоступен (приватный режим / политики браузера)
  }
  return defaultValue;
}

/** Сворачивание блока с запоминанием состояния между открытиями. */
export function usePersistedCollapse(key: string, defaultValue: boolean) {
  const [collapsed, setCollapsed] = useState<boolean>(() =>
    readStoredCollapsed(key, defaultValue),
  );

  useEffect(() => {
    try {
      localStorage.setItem(key, String(collapsed));
    } catch {
      // игнорируем недоступность localStorage
    }
  }, [key, collapsed]);

  return [collapsed, setCollapsed] as const;
}

export const BOOK_USAGE_COLLAPSED_KEY = "admin-book-usage-collapsed";
export const BOOK_CHARACTERS_COLLAPSED_KEY = "admin-book-characters-collapsed";

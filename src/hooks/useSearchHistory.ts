// src/hooks/useSearchHistory.ts
// Состояние истории поиска с синхронизацией в localStorage.

import { useCallback, useState } from "react";
import {
  addSearchHistory,
  clearSearchHistory,
  readSearchHistory,
  removeSearchHistory,
} from "@/utils/searchHistory";

export function useSearchHistory() {
  const [history, setHistory] = useState<string[]>(() => readSearchHistory());

  const remember = useCallback((query: string) => {
    setHistory(addSearchHistory(query));
  }, []);

  const remove = useCallback((query: string) => {
    setHistory(removeSearchHistory(query));
  }, []);

  const clear = useCallback(() => {
    clearSearchHistory();
    setHistory([]);
  }, []);

  return { history, remember, remove, clear };
}

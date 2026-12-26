// src/features/book-match/hooks/useVisibleSimilarBooks.ts
// «Похожие книги» (§8): первые 4 карточки, расширение по 4 до 12 и сворачивание.
// Глубина хранится в состоянии раздела, поэтому пересчёт BookMatch (ручная
// настройка или ДНК) не сворачивает уже раскрытую сетку — выпавшие из подборки
// книги просто заменяются следующими по порядку.
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import {
  getShownAlternatives,
  subscribeShownAlternatives,
} from "../alternativesShown";

export const SIMILAR_STEP = 4;
export const SIMILAR_MAX = 12;

interface SimilarBookLike {
  slug: string | null;
}

export interface SimilarBooksState<T extends SimilarBookLike = SimilarBookLike> {
  visible: T[];
  hasMore: boolean;
  canCollapse: boolean;
  showMore: () => void;
  collapse: () => void;
}

export function useVisibleSimilarBooks<T extends SimilarBookLike>(
  books: T[],
): SimilarBooksState<T> {
  const shown = useSyncExternalStore(
    subscribeShownAlternatives,
    getShownAlternatives,
    getShownAlternatives,
  );
  const [depth, setDepth] = useState(SIMILAR_STEP);

  const pool = useMemo(
    () => books.filter((book) => !book.slug || !shown.has(book.slug)),
    [books, shown],
  );

  const visible = useMemo(
    () => pool.slice(0, Math.min(depth, SIMILAR_MAX)),
    [pool, depth],
  );

  const showMore = useCallback(
    () => setDepth((current) => Math.min(current + SIMILAR_STEP, SIMILAR_MAX)),
    [],
  );
  const collapse = useCallback(() => setDepth(SIMILAR_STEP), []);

  return {
    visible,
    // Раскрытие упирается в максимум 12: даже если сервер прислал резерв под
    // альтернативы BookMatch, кнопка «Показать ещё» на 12-й карточке исчезает (№20).
    hasMore:
      visible.length < SIMILAR_MAX && pool.length > visible.length,
    canCollapse: depth > SIMILAR_STEP,
    showMore,
    collapse,
  };
}

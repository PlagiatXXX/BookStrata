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

export function useVisibleSimilarBooks<T extends SimilarBookLike>(books: T[]) {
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
    hasMore: pool.length > visible.length,
    canCollapse: depth > SIMILAR_STEP,
    showMore,
    collapse,
  };
}

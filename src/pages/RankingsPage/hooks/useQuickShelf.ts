import { useCallback } from "react";
import { useBookshelf } from "@/hooks/useBookshelf";
import type { ShelfBookData, ShelfStatus } from "@/lib/shelfApi";
import { flyToShelf } from "@/lib/flyToShelf";

/**
 * Быстрые действия с полкой для страницы рейтингов.
 * Статус ищется так же, как в проекте: shelf[key] ?? slugShelf[slug].
 */
export function useQuickShelf() {
  const { shelf, slugShelf, toggleStatus, isLoading } = useBookshelf();

  const getStatus = useCallback(
    (bookKey: string | null | undefined, slug?: string | null): ShelfStatus | null =>
      (bookKey ? shelf[bookKey] : undefined) ?? (slug ? slugShelf[slug] : undefined) ?? null,
    [shelf, slugShelf],
  );

  /**
   * Добавить в «Хочу прочитать» с полётом обложки.
   * Пульс шапки (ring + подсказка «На полке: …») — штатный, через opts.pulse.
   * Возвращает false, если книга уже на полке (повторный клик не снимает отметку).
   */
  const addToShelf = useCallback(
    (bookKey: string, bookData: Partial<ShelfBookData>, sourceEl?: HTMLElement | null): boolean => {
      if (isLoading || getStatus(bookKey, bookData.slug)) return false;
      flyToShelf(sourceEl);
      toggleStatus(bookKey, "want_to_read", bookData, { pulse: true, source: "rankings" });
      return true;
    },
    [getStatus, toggleStatus, isLoading],
  );

  return { getStatus, addToShelf, isLoading };
}

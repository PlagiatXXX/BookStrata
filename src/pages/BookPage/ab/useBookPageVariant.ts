import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { getAnonymousId } from "@/lib/analyticsIdentity";

export const BOOK_PAGE_EXPERIMENT_ID = "book_page_comic_v1";

export type BookPageVariant = "A" | "B";

export interface BookPageVariantResult {
  variant: BookPageVariant;
  /** true, если вариант выбран вручную через ?ab_book=A|B (не писать в A/B-аналитику) */
  isOverride: boolean;
}

/**
 * Детерминированный 32-битный FNV-1a хэш → корзина 0..99.
 * Обеспечивает стабильное 50/50-распределение для одного anonymousId
 * на всех страницах книг без запросов к бэкенду.
 */
export function hashToBucket(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % 100;
}

export function resolveBookPageVariant(
  anonymousId: string,
  overrideParam: string | null,
  options?: { isPrerender?: boolean; isWebdriver?: boolean },
): BookPageVariantResult {
  const normalizedOverride = overrideParam?.trim().toUpperCase();
  if (normalizedOverride === "A" || normalizedOverride === "B") {
    return { variant: normalizedOverride, isOverride: true };
  }

  // Пререндер и автоматизированные боты всегда получают контрольный вариант A
  // для стабильной индексации и отсутствия риска клоакинга.
  if (options?.isPrerender || options?.isWebdriver) {
    return { variant: "A", isOverride: false };
  }

  const bucket = hashToBucket(`${anonymousId}:${BOOK_PAGE_EXPERIMENT_ID}`);
  return {
    variant: bucket < 50 ? "A" : "B",
    isOverride: false,
  };
}

/**
 * Определяет вариант страницы книги (A — классический Nocturne Editorial,
 * B — Pulp-Comic) синхронно до первого рендера.
 */
export function useBookPageVariant(): BookPageVariantResult {
  const [searchParams] = useSearchParams();
  const overrideParam = searchParams.get("ab_book");

  return useMemo(() => {
    const isPrerender =
      typeof window !== "undefined" && Boolean(window.__PRERENDER__);
    const isWebdriver =
      typeof navigator !== "undefined" && Boolean(navigator.webdriver);
    const anonymousId = isPrerender ? "prerender" : getAnonymousId();

    return resolveBookPageVariant(anonymousId, overrideParam, {
      isPrerender,
      isWebdriver,
    });
  }, [overrideParam]);
}

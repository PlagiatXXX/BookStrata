import { useEffect, useRef } from "react";
import { apiTrackEvent, flushAnalyticsQueue } from "@/lib/analyticsApi";
import { pushDataLayerEvent } from "@/lib/gtm";
import {
  BOOK_PAGE_EXPERIMENT_ID,
  type BookPageVariant,
} from "./useBookPageVariant";

/** Потолок активного времени на один просмотр (10 минут) для защиты от забытых вкладок */
export const MAX_DWELL_SECONDS = 600;

/** Минимальное время (сек), ниже которого событие считается техническим шумом */
const MIN_DWELL_SECONDS = 1;

export interface UseBookPageDwellTimeOptions {
  slug: string | undefined;
  variant: BookPageVariant;
  /** true при ручном ?ab_book=A|B — не засоряем статистику теста */
  isOverride: boolean;
  /** true, когда данные книги успешно загружены и отрисованы */
  enabled: boolean;
}

function getScrollPercent(): number {
  if (typeof window === "undefined" || typeof document === "undefined") return 0;
  const docEl = document.documentElement;
  const scrollHeight = Math.max(
    docEl.scrollHeight,
    document.body?.scrollHeight ?? 0,
  );
  const viewportHeight = window.innerHeight || docEl.clientHeight || 0;
  if (scrollHeight <= viewportHeight) return 100;
  const scrolled = Math.max(0, window.scrollY + viewportHeight);
  return Math.min(100, Math.round((scrolled / scrollHeight) * 100));
}

function sendYandexMetrikaVariant(variant: BookPageVariant): void {
  if (import.meta.env.DEV || typeof window === "undefined" || window.__PRERENDER__) {
    return;
  }
  try {
    if (typeof window.ym === "function") {
      const counterId = import.meta.env.VITE_YM_COUNTER_ID as string | undefined;
      if (counterId) {
        window.ym(Number(counterId), "params", {
          ab_book_page: variant,
          ab_book_experiment: BOOK_PAGE_EXPERIMENT_ID,
        });
      }
    }
  } catch {
    // Тихий fallback
  }
}

/**
 * Единый трекер A/B-эксперимента страницы книги (подключается в общем BookPage.tsx
 * и работает абсолютно идентично для вариантов A и B):
 *  - отправляет `ab_book_exposure` один раз на (slug, variant);
 *  - считает активное время только пока вкладка видима (cap 600s);
 *  - фиксирует максимальную глубину скролла (`maxScrollPct`) и факт взаимодействия (`interacted`);
 *  - отправляет `book_page_dwell` при уходе со страницы, скрытии вкладки или закрытии (`pagehide`).
 */
export function useBookPageDwellTime({
  slug,
  variant,
  isOverride,
  enabled,
}: UseBookPageDwellTimeOptions): void {
  const exposedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled || !slug || isOverride) return;
    if (typeof window === "undefined" || window.__PRERENDER__) return;
    if (typeof navigator !== "undefined" && navigator.webdriver) return;

    const exposureKey = `${slug}:${variant}`;
    if (exposedKeyRef.current !== exposureKey) {
      exposedKeyRef.current = exposureKey;
      const path = `/books/${slug}`;
      void apiTrackEvent(
        "ab_book_exposure",
        {
          experiment: BOOK_PAGE_EXPERIMENT_ID,
          variant,
          slug,
        },
        path,
      );
      pushDataLayerEvent("ab_book_exposure", {
        experiment: BOOK_PAGE_EXPERIMENT_ID,
        variant,
        book_slug: slug,
      });
      sendYandexMetrikaVariant(variant);
    }

    let accumulatedMs = 0;
    let visibleSince: number | null =
      document.visibilityState === "visible" ? Date.now() : null;
    let maxScrollPct = getScrollPercent();
    let interacted = false;
    // Отдельный сигнал вовлечённости: для читателя скролл важнее клика.
    // interacted намеренно не трогаем — иначе смешаем семантику исторических данных.
    let scrolled = false;
    let flushed = false;
    let scrollRaf: number | null = null;

    const pauseTimer = () => {
      if (visibleSince !== null) {
        accumulatedMs += Math.max(0, Date.now() - visibleSince);
        visibleSince = null;
      }
    };

    const resumeTimer = () => {
      if (visibleSince === null && document.visibilityState === "visible") {
        visibleSince = Date.now();
      }
    };

    const flushDwell = (markFinal: boolean) => {
      if (flushed) return;
      pauseTimer();
      const activeSeconds = Math.min(
        MAX_DWELL_SECONDS,
        Math.round(accumulatedMs / 1000),
      );
      if (activeSeconds < MIN_DWELL_SECONDS) {
        if (markFinal) flushed = true;
        return;
      }

      flushed = true;
      const path = `/books/${slug}`;
      void apiTrackEvent(
        "book_page_dwell",
        {
          experiment: BOOK_PAGE_EXPERIMENT_ID,
          variant,
          slug,
          activeSeconds,
          maxScrollPct,
          interacted,
          scrolled,
        },
        path,
      );
      void flushAnalyticsQueue();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        pauseTimer();
      } else {
        resumeTimer();
      }
    };

    const onPageHide = () => {
      flushDwell(true);
    };

    const onScroll = () => {
      scrolled = true;
      if (scrollRaf !== null) return;
      scrollRaf = window.requestAnimationFrame(() => {
        scrollRaf = null;
        const pct = getScrollPercent();
        if (pct > maxScrollPct) maxScrollPct = pct;
      });
    };

    const onInteraction = (e: MouseEvent) => {
      if (interacted) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const mainEl = target.closest("main");
      if (!mainEl) return;
      if (target.closest("button, a, input, textarea, [role='button']")) {
        interacted = true;
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("click", onInteraction, { passive: true });

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("click", onInteraction);
      if (scrollRaf !== null) window.cancelAnimationFrame(scrollRaf);
      flushDwell(true);
    };
  }, [slug, variant, isOverride, enabled]);
}

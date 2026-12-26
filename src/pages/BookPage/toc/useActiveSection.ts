// src/pages/BookPage/toc/useActiveSection.ts
// Активный пункт оглавления: следит за секциями через IntersectionObserver.
// rootMargin оставляет место под липкую шапку (96px) и берёт верхние 40%
// вьюпорта — активной считается секция, попавшая в эту полосу.
// Пока идёт программная прокрутка (клик по пункту), обновление заблокировано,
// иначе подсветка прыгает по промежуточным секциям.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const ROOT_MARGIN = "-96px 0px -60% 0px";
/** Сколько держим «ручной» активный пункт после клика */
const LOCK_MS = 600;

export interface ActiveSectionApi {
  activeId: string | null;
  /** Ручной выбор пункта: подсветка сразу, обновление по скроллу — после LOCK_MS */
  select: (id: string) => void;
}

export function useActiveSection(ids: string[]): ActiveSectionApi {
  const [trackedActiveId, setTrackedActiveId] = useState<string | null>(
    ids[0] ?? null,
  );
  const [manualId, setManualId] = useState<string | null>(null);
  const lockRef = useRef<number | null>(null);

  const key = ids.join("|");
  // Стабильный список id: новая ссылка только при изменении состава
  const stableIds = useMemo(() => (key ? key.split("|") : []), [key]);

  useEffect(() => {
    const elements = stableIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    // Нет IntersectionObserver (SSR/старые браузеры) — фоллбэк на scroll
    if (typeof IntersectionObserver === "undefined") {
      const onScroll = () => {
        let current: string | null = null;
        for (const el of elements) {
          const top = el.getBoundingClientRect().top;
          if (top - 96 <= 0) current = el.id;
        }
        setTrackedActiveId(current ?? elements[0]?.id ?? null);
      };
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
      return () => window.removeEventListener("scroll", onScroll);
    }

    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = entry.target.id;
          if (entry.isIntersecting) {
            visible.add(id);
          } else {
            visible.delete(id);
          }
        }
        // Координаты в событиях относятся к разным моментам прокрутки.
        // Оглавление уже следует порядку секций на странице.
        const topId = stableIds.find((id) => visible.has(id));
        if (topId) setTrackedActiveId(topId);
      },
      { rootMargin: ROOT_MARGIN, threshold: 0 },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [stableIds]);

  const select = useCallback((id: string) => {
    setManualId(id);
    if (lockRef.current !== null) window.clearTimeout(lockRef.current);
    lockRef.current = window.setTimeout(() => {
      lockRef.current = null;
      setManualId(null);
    }, LOCK_MS);
  }, []);

  useEffect(
    () => () => {
      if (lockRef.current !== null) window.clearTimeout(lockRef.current);
    },
    [],
  );

  // Во время перехода выделен выбранный пункт. Продолжаем отслеживать
  // секции, даже если последнее событие пришло до завершения таймера.
  const activeId = manualId ?? trackedActiveId;
  const inIds = activeId !== null && stableIds.includes(activeId);
  return {
    activeId: inIds ? activeId : (ids[0] ?? null),
    select,
  };
}

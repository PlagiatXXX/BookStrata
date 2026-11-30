import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { apiTrackEvent } from "@/lib/analyticsApi";
import { getSessionContext } from "@/lib/analyticsIdentity";
import { pushDataLayerEvent } from "@/lib/gtm";
import { useAuth } from "@/hooks/useAuthContext";

// Минимальный интервал между page_view для одного и того же пути (сек)
const PAGE_VIEW_DEBOUNCE_MS = 10_000;
// Ключ sessionStorage: переживает перезагрузку и ремаунт, поэтому защищает
// от дублей page_view при reload/bfcache и повторной инициализации трекера.
const PAGE_VIEW_STORAGE_KEY = "bookstrata:last_page_view";

interface LastPageView {
  path: string;
  time: number;
}

function readLastPageView(): LastPageView | null {
  try {
    const raw = sessionStorage.getItem(PAGE_VIEW_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastPageView>;
    if (typeof parsed.path !== "string" || typeof parsed.time !== "number") return null;
    return { path: parsed.path, time: parsed.time };
  } catch {
    return null;
  }
}

function writeLastPageView(view: LastPageView): void {
  try {
    sessionStorage.setItem(PAGE_VIEW_STORAGE_KEY, JSON.stringify(view));
  } catch {
    // Приватный режим/запрет storage — дедуп работает только в памяти
  }
}

/**
 * Централизованный обработчик кликов по элементам с data-analytics.
 * Использует делегирование на document — работает для динамических элементов.
 *
 * Формат атрибута: `data-analytics="category.action"`
 * Пример: `data-analytics="cta.dashboard.create_tierlist"`
 *
 * Событие отправляется во внутреннюю аналитику (apiTrackEvent).
 * Конверсионные цели (login, register и т.д.) отправляются
 * напрямую через ym() в компонентах — см. ym-goals.ts.
 */
function setupAnalyticsClickListener() {
  const handler = (e: MouseEvent) => {
    const target = (e.target as HTMLElement).closest("[data-analytics]");
    if (!target) return;

    const eventName = target.getAttribute("data-analytics");
    if (!eventName) return;

    // Санитизация: backend schema требует ^[a-z0-9_.:-]+$.
    // Кириллица, пробелы и спецсимволы заменяются на подчёркивание.
    const sanitized = eventName.toLowerCase().replace(/[^a-z0-9_.:-]/g, "_").replace(/_{2,}/g, "_");
    if (!sanitized) return;

    // Дополнительные данные из data-атрибутов
    const meta: Record<string, string> = {};
    const label = target.getAttribute("data-analytics-label");
    if (label) meta.label = label;
    const value = target.getAttribute("data-analytics-value");
    if (value) meta.value = value;

    // Отправка во внутреннюю аналитику
    apiTrackEvent(sanitized, meta, window.location.href);
  };

  document.addEventListener("click", handler, { passive: true });
  return () => document.removeEventListener("click", handler);
}

export function useAnalyticsTracker() {
  const { pathname } = useLocation();
  const { isLoading } = useAuth();
  const lastTrackedRef = useRef<{ path: string; time: number } | null>(null);
  const prevPathnameRef = useRef(pathname);

  // Централизованный слушатель data-analytics кликов (один раз на всё приложение)
  useEffect(() => {
    return setupAnalyticsClickListener();
  }, []);

  // Трекинг просмотра страницы — для всех пользователей,
  // не чаще раза в 10 секунд для одного и того же пути.
  // Ждём завершения restoreSession (isLoading=false), чтобы токен был
  // доступен и userId попадал в событие (иначе write-side фильтр
  // ANALYTICS_EXCLUDE_USERNAMES не работает для залогиненных).
  useEffect(() => {
    // Не отправляем события от автоматизированных браузеров (боты, скраперы)
    if (typeof navigator !== 'undefined' && navigator.webdriver) return;

    // Не отправляем, пока auth не разрешился — иначе токен ещё не в памяти
    if (isLoading) return;

    const now = Date.now();
    const last = lastTrackedRef.current ?? readLastPageView();
    const isFirstLoad = prevPathnameRef.current === pathname;
    prevPathnameRef.current = pathname;

    if (
      last &&
      last.path === pathname &&
      now - last.time < PAGE_VIEW_DEBOUNCE_MS
    ) {
      return;
    }

    lastTrackedRef.current = { path: pathname, time: now };
    writeLastPageView({ path: pathname, time: now });

    const sessionCtx = getSessionContext();
    if (sessionCtx.isNewSession) {
      apiTrackEvent("session_start", { path: pathname }, pathname);
    }

    // 1. Отправка во внутреннюю БД.
    //    url — pathname (не href): топ книг по просмотрам и фильтры
    //    в админке ожидают /books/:slug, а не https://bookstrata.ru/books/:slug
    apiTrackEvent("page_view", { path: pathname }, pathname);

    // 2. Google Tag Manager: page_view для SPA-переходов.
    //    Первая загрузка уже покрыта триггером All Pages в GTM, поэтому
    //    пушим только при смене маршрута (иначе будут дубли page_view).
    //    В GTM тег GA4 должен слушать Custom Event "page_view".
    if (!window.__PRERENDER__ && !isFirstLoad) {
      pushDataLayerEvent("page_view", {
        page_path: pathname,
        page_title: document.title,
      });
    }

    // 3. Отправка хита в Яндекс.Метрику для отслеживания SPA-переходов — только в production, не в prerender
    if (!import.meta.env.DEV && !window.__PRERENDER__) {
      try {
        if (typeof window.ym === "function") {
          const counterId = import.meta.env.VITE_YM_COUNTER_ID as string | undefined;
          if (counterId) {
            window.ym(Number(counterId), "hit", window.location.href);
          }
        }
      } catch {
        // Тихий fallback
      }
    }
  }, [pathname, isLoading]);
}

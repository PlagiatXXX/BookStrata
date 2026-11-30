import { onCLS, onINP, onLCP, type MetricWithAttribution } from "web-vitals/attribution";
import { apiTrackEvent } from "./analyticsApi";

/**
 * RUM-сборщик Core Web Vitals (LCP, INP, CLS) на базе web-vitals@6.2.3.
 *
 * Отправляет метрики в существующий батч-эндпоинт аналитики как событие
 * `web_vitals` с meta { name, value, rating, id, navigationType }.
 * Атрибуция (target/largestShiftTarget и разбивка INP) включается только
 * в dev-сборке, чтобы не раздувать payload и таблицу AnalyticsEvent в проде.
 *
 * См. статью «Как измерить и улучшить Core Web Vitals» (2026):
 * - полевые данные (RUM) важнее лабораторных (Lighthouse);
 * - пороги по p75: LCP ≤ 2.5 с, INP ≤ 200 мс, CLS ≤ 0.1;
 * - атрибуция показывает конкретный элемент/скрипт, который портит метрику.
 */

function report(metric: MetricWithAttribution) {
  // Пререндер-страницы не меряем (статический HTML, нет реального пользователя)
  if (typeof window !== "undefined" && window.__PRERENDER__) return;
  // Боты/автотесты не должны попадать в выборку
  if (typeof navigator !== "undefined" && navigator.webdriver) return;

  const meta: Record<string, unknown> = {
    name: metric.name,
    value: Math.round(metric.value),
    rating: metric.rating,
    id: metric.id,
    navigationType: metric.navigationType,
  };

  if (import.meta.env.DEV) {
    // attribution доступна только в web-vitals/attribution — даёт target для LCP,
    // largestShiftTarget для CLS и разбивку input/processing/presentation для INP
    meta.attribution = metric.attribution;
  }

  apiTrackEvent("web_vitals", meta);
}

export function initWebVitals() {
  if (typeof window === "undefined") return;
  if (window.__PRERENDER__) return;

  onLCP(report);
  onINP(report);
  onCLS(report);
}

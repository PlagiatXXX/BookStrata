/**
 * Собирает базовый URL API.
 *
 * Без VITE_API_URL (dev, `vite preview`, e2e) используем относительный `/api` —
 * запросы идут на тот же origin, а прокси Vite/nginx перенаправляет их на бэкенд.
 */
export function buildApiBaseUrl(origin?: string): string {
  return `${origin ?? ""}/api`;
}

export const API_BASE_URL = buildApiBaseUrl(import.meta.env.VITE_API_URL);

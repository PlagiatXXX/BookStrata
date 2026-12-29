import { getAuthHeader, refreshAccessToken, isRefreshFailed, markRefreshFailed, resetRefreshFailed } from "./authApi";
import { checkResponseForAchievements } from "./achievementApi";
import { API_BASE_URL } from "./config";
import { notifyError } from "./notifyError";
import { showSessionExpired } from "./sessionExpired";

type QueryValue = string | number | boolean | null | undefined;
type QueryParams = Record<string, QueryValue>;

export function buildUrl(path: string, params?: QueryParams): string {
  if (!params) return path;

  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined) continue;
    search.set(key, String(value));
  }

  const queryString = search.toString();
  return queryString ? `${path}?${queryString}` : path;
}

/**
 * Типизированная ошибка API — содержит code и status из ответа сервера.
 * Позволяет обрабатывать ошибки по типу, а не по тексту сообщения.
 *
 * @example
 * try { await api.post(...) } catch (err) {
 *   if (err instanceof ApiRequestError && err.code === 'unauthorized') { ... }
 * }
 */
export class ApiRequestError extends Error {
  /** Machine-readable error code (см. ErrorCodes в backend) */
  public readonly code: string;
  /** HTTP status code */
  public readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.code = code;
    this.status = status;
  }
}

/**
 * Локализует сырые коды и сообщения об ошибках API в понятный текст на русском языке.
 */
export function getFriendlyErrorMessage(code: string, rawMessage: string, status: number): string {
  if (rawMessage && /[а-яёА-ЯЁ]/.test(rawMessage)) {
    return rawMessage;
  }

  if (code === "ACCESS_DENIED" || status === 403) {
    return "Доступ ограничен автором. Этот материал является приватным";
  }
  if (code === "TIER_LIST_NOT_FOUND" || code === "NOT_FOUND" || status === 404) {
    return "Запрашиваемый материал не найден";
  }
  if (code === "AUTHENTICATION_REQUIRED" || status === 401) {
    return "Требуется авторизация";
  }
  if (code === "RATE_LIMIT_EXCEEDED" || status === 429) {
    return "Слишком много запросов. Пожалуйста, подождите минуту";
  }
  if (status >= 500) {
    return "Сервер временно недоступен. Попробуйте обновить страницу позже";
  }

  return rawMessage || `Ошибка ${status}`;
}

/**
 * Разворачивает ответ API из формата { data: ... }.
 * Пагинированные ответы ({ data, meta, links }) возвращаются целиком.
 */
function unwrapResponse<T>(json: unknown): T {
  if (json && typeof json === "object" && "data" in (json as Record<string, unknown>)) {
    const obj = json as Record<string, unknown>;
    // paginated response — возвращаем как есть
    if ("meta" in obj || "links" in obj) {
      return json as T;
    }
    return obj.data as T;
  }
  return json as T;
}

async function request<T>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  data?: unknown,
): Promise<T> {
  // Пытаемся выполнить запрос. На 401 — один раз пробуем refresh и повторяем.
  const MAX_ATTEMPTS = 2;
  const binary = typeof Blob !== 'undefined' && data instanceof Blob;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      // Отключаем браузерный HTTP-кэш: кэшированием занимается TanStack Query.
      // Иначе GET-ответы с Cache-Control (public, max-age=60) на бэке возвращаются
      // из кэша браузера, и после мутаций refetch показывает устаревшие данные.
      cache: "no-store",
      credentials: "include",
      headers: {
        ...(data !== undefined ? { "Content-Type": binary ? data.type || 'application/octet-stream' : 'application/json' } : {}),
        ...getAuthHeader(),
      },
      ...(data !== undefined ? { body: binary ? data : JSON.stringify(data) } : {}),
    });

    // 401 — пытаемся refresh токен и повторяем запрос
    if (response.status === 401) {
      // Если refresh уже падал в этой сессии — не повторяем, сразу ошибка.
      // Это предотвращает ретрей-цикл (auth-token-changed → fetchUser → 401 → ...).
      if (isRefreshFailed()) {
        showSessionExpired();
        throw new ApiRequestError("unauthorized", "Требуется авторизация", 401);
      }

      if (attempt === 0) {
        try {
          // Пытаемся refresh даже без access-токена — refresh cookie может быть на месте.
          // Если пользователь гость (нет cookie) — refreshAccessToken() сам бросит ошибку,
          // и markRefreshFailed() вызовется в catch ниже, блокируя только повторные попытки.
          await refreshAccessToken();
          resetRefreshFailed(); // успешный refresh — сбрасываем флаг
          continue; // повторяем запрос с новым токеном
        } catch (refreshErr) {
          // Refresh не удался.
          // refreshAccessToken() уже обработал ошибку:
          //   - 401/403 → handleUnauthorized() (разлогин)
          //   - сетевая ошибка → просто пробросил (сессия жива, попробуем позже)
          // Тут ставим _refreshFailed чтобы не зациклить retry на этом же запросе.
          markRefreshFailed();

          // Показываем полноэкранный экран «Сессия истекла» ТОЛЬКО при реальном
          // отказе токена (401/403). При сетевой ошибке (TypeError: Failed to fetch)
          // сессия может быть жива — просто нет связи с сервером.
          const isNetworkError = refreshErr instanceof TypeError;
          const isAuthRefresh = path.includes("/auth/refresh");
          const isPrerendering = typeof document !== "undefined"
            && (("prerendering" in document) || window.__PRERENDER__ === true);
          if (!isNetworkError && !isAuthRefresh && !isPrerendering) {
            showSessionExpired();
          }
        }
      }

      throw new ApiRequestError("unauthorized", "Требуется авторизация", 401);
    }

    // 204 No Content
    if (response.status === 204) {
      return null as T;
    }

    // Парсим JSON
    let json: unknown;
    try {
      json = await response.json();
    } catch {
      if (!response.ok) {
        if (response.status === 499) {
          throw new ApiRequestError("client_closed", "Запрос отменён клиентом", 499);
        }
        const msg = getFriendlyErrorMessage("parse_error", response.statusText || "", response.status);
        notifyError("Ошибка запроса", msg);
        throw new ApiRequestError("parse_error", msg, response.status);
      }
      // 200, но тело не JSON: бэкенд вернул 301-редирект (uuid → slug) на
      // фронтовый путь /tier-lists/<slug>, fetch прошёл по нему и получил
      // SPA-страницу (index.html). Повторяем GET по финальному пути — через
      // /api там уже будет JSON.
      const contentType = response.headers.get("content-type") ?? "";
      if (method === "GET" && contentType.includes("text/html")) {
        try {
          const finalPath = new URL(response.url, window.location.origin).pathname;
          if (finalPath && finalPath !== path && !finalPath.startsWith("/api/")) {
            return request<T>(method, finalPath);
          }
        } catch {
          // response.url недоступен — оставляем исходное поведение
        }
      }
      return json as T;
    }

    // Ошибки в формате { error: { code, message } }
    if (!response.ok) {
      if (response.status === 499) {
        throw new ApiRequestError("client_closed", "Запрос отменён клиентом", 499);
      }
      const errObj = json as Record<string, unknown> | null;
      const errorData = errObj?.error as Record<string, unknown> | undefined;
      const code = (errorData?.code as string) ?? "unknown";
      if (response.status === 409 && code === 'TIER_SAVE_CONFLICT' && path.endsWith('/save-all') && errorData?.conflict) {
        return { conflict: errorData.conflict, uploads: errorData.uploads } as T;
      }
      const rawMessage =
        (errorData?.message as string) ??
        (errObj?.error as string) ??
        (errObj?.message as string) ??
        `Ошибка ${response.status}: ${response.statusText || "нет описания"}`;
      const friendlyMessage = getFriendlyErrorMessage(code, rawMessage, response.status);
      notifyError("Ошибка", friendlyMessage);

      // Для 403 / ACCESS_DENIED выбрасываем дружелюбное сообщение для UI экранов.
      // Для остальных ошибок сохраняем rawMessage для совместимости с обработчиками сервисов.
      const thrownMessage =
        code === "ACCESS_DENIED" || response.status === 403
          ? friendlyMessage
          : rawMessage;

      throw new ApiRequestError(code, thrownMessage, response.status);
    }

    // Разворачиваем { data: ... } → ...
    const result = unwrapResponse<T>(json);

    // Проверяем на новые достижения в ответе
    checkResponseForAchievements(result);

    return result;
  }

  // Недостижимо: for возвращает результат или выбрасывает ошибку
  throw new ApiRequestError("unknown", "Unexpected: all attempts exhausted without result", 0);
}

export const apiClient = {
  get: <T>(path: string, params?: QueryParams) =>
    request<T>("GET", buildUrl(path, params)),
  post: <T>(path: string, data?: unknown) => request<T>("POST", path, data),
  put: <T>(path: string, data?: unknown) => request<T>("PUT", path, data),
  patch: <T>(path: string, data?: unknown) => request<T>("PATCH", path, data),
  delete: <T>(path: string) => request<T>("DELETE", path),
};

export const api = apiClient;

export const KNOWN_DEFAULT_PRERENDER_SECRET = "bookstrata-prerender-internal";

/**
 * P7: секрет пререндера не должен быть публичным дефолтом на проде —
 * заголовок `x-prerender-secret` обходит rate-limit, и с известным
 * значением из репозитория это может сделать кто угодно.
 *
 * - production: секрет обязателен и не равен известному дефолту,
 *   иначе падаем при старте с понятной ошибкой;
 * - development/test: прежний дефолт (локальной разработке не мешаем),
 *   явный секрет из окружения уважаем везде.
 */
export function resolvePrerenderSecret(
  nodeEnv: string | undefined,
  secret: string | undefined | null,
): string {
  const value = secret?.trim() ?? "";
  if (nodeEnv === "production") {
    if (!value || value === KNOWN_DEFAULT_PRERENDER_SECRET) {
      throw new Error(
        "PRERENDER_SECRET не задан или равен публичному значению по умолчанию. " +
          "Задайте уникальный секрет в окружении (backend/.env) — с ним пререндер обходит rate-limit.",
      );
    }
    return value;
  }
  return value || KNOWN_DEFAULT_PRERENDER_SECRET;
}

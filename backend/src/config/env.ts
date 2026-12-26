/**
 * Централизованная конфигурация окружения.
 * Все переменные валидируются через Zod один раз при старте.
 *
 * ✅ Типизированный доступ вместо process.env.X
 * ✅ Единая точка отказа — ошибка при старте, а не в рантайме
 * ✅ Дефолты и парсинг типов
 * ✅ Легко тестировать через vi.mock
 */

import { z } from "zod";
import { resolvePrerenderSecret } from "../lib/prerender-secret.js";

const envSchema = z.object({
  // --- Runtime ---
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().default(8080),
  BOOK_EDITORIAL_ENABLED: z.enum(["true", "false"]).transform(value => value === "true").optional(),

  // Сколько прокси стоит перед сервером (у нас один — nginx).
  // Именно число, а не `true`: при `true` Fastify верит любому
  // X-Forwarded-For, и клиент подделает свой IP в лимитах и логах.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(1),

  // --- Database ---
  DATABASE_URL: z.string(),

  // --- Auth ---
  JWT_SECRET: z.string(),
  CLIENT_URL: z.string(),
  RATE_LIMIT_MAX: z.coerce.number().optional(),
  RATE_LIMIT_REGISTER_MAX: z.coerce.number().default(300),
  RATE_LIMIT_LOGIN_MAX: z.coerce.number().default(20),
  RATE_LIMIT_REFRESH_MAX: z.coerce.number().default(60),
  ADMIN_ROLE_CHANGE_SECRET: z.string().optional(),

  // --- Books API ---
  GOOGLE_BOOKS_API_KEY: z.string().optional(),

  // --- Avatars (Pollinations) ---
  POLLINATIONS_API_KEY: z.string().optional(),
  POLLINATIONS_MODEL: z.string().default("zimage"),

  // --- AI Librarian ---
  CUSTOM_AI_BASE_URL: z
    .string()
    .default("https://api.neuraldeep.ru/v1"),
  CUSTOM_AI_API_KEY: z.string().default(""),
  /** Запасной ключ того же провайдера — на случай исчерпания лимитов основного. */
  CUSTOM_AI_API_KEY_2: z.string().default(""),
  CUSTOM_AI_MODEL: z.string().default("qwen3.6-35b-a3b-noreason"),
  OPENROUTER_API_KEY: z.string().default(""),
  OPENROUTER_MODEL: z
    .string()
    .default("meta-llama/llama-3.1-8b-instruct"),
  HMS_API_KEY: z.string().default(""),
  HMS_BASE_URL: z.string().default("https://100milionseek.top/v1"),
  HMS_MODEL: z.string().default("deepseek-v4.1-flash-free"),
  DEEPSEEK_API_KEY: z.string().default(""),

  // --- Redis ---
  REDIS_URL: z.string().default("redis://localhost:6379"),

  // --- Telegram ---
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_CHAT_ID: z.string().optional(),

  // --- SMTP / Email ---
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(2525),
  SMTP_SECURE: z.enum(["true", "false"]).default("false"),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z
    .string()
    .default('"BookStrata" <noreply@bookstrata.pro>'),
  ERROR_NOTIFY_EMAIL: z.string().optional(),

  // --- OAuth ---
  VK_CLIENT_ID: z.string().default(""),
  VK_CLIENT_SECRET: z.string().default(""),
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),

  // --- Captcha ---
  SMARTCAPTCHA_SECRET_KEY: z.string().default(""),

  // --- Image Storage ---
  STORAGE_PROVIDER: z
    .enum(["s3", "local"])
    .default("s3"),
  UPLOADS_DIR: z.string().optional(),
  UPLOADS_BASE_URL: z.string().default("/uploads"),

  // --- Prerender (Фаза 6, seobook.md) ---
  // Директория со статикой фронта (dist/). В docker-контейнере монтируется
  // томом; используется публичным GET /books/:slug для отдачи пререндеренных
  // страниц книг и spa-каркаса (SEO-фолбэк). В dev не задана — фолбэк
  // отдаёт минимальный standalone HTML с meta-тегами.
  DIST_DIR: z.string().optional(),
  // P7: обязателен и уникален на проде (см. resolvePrerenderSecret),
  // дефолт только для dev/test.
  PRERENDER_SECRET: z.string().optional(),

  // --- S3 ---
  S3_BUCKET: z.string().optional(),
  S3_ENDPOINT: z
    .string()
    .default("https://s3.twcstorage.ru"),
  S3_REGION: z.string().default("ru-1"),
  S3_ACCESS_KEY_ID: z.string().default(""),
  S3_SECRET_ACCESS_KEY: z.string().default(""),
  S3_PUBLIC_HOST: z.string().default("s3.twcstorage.ru"),
  /** Публичный префикс URL для изображений из хранилища (без завершающего слэша).
   *  Раздача идёт через собственный домен (nginx проксирует /img/ в S3),
   *  который доступен глобально, в отличие от raw-S3-хоста. */
  MEDIA_PUBLIC_URL: z.string().default("https://bookstrata.ru/img"),
  /** Хост CDN, зеркалирующий S3-бакет (для раздачи изображений клиентам).
   *  CDN глобально доступен, в отличие от raw-S3 (недоступен из-за VPN/гео). */
  CDN_PUBLIC_HOST: z.string().default("re406cj9uj.cdn.twcstorage.ru"),

  // --- Monitoring ---
  SENTRY_DSN: z.string().optional(),

  // --- Analytics ---
  // Имена пользователей (через запятую), чьи действия НЕ пишутся в аналитику
  // и исключаются из всех отчётов (лента, сводка, DAU/MAU, воронка, retention).
  ANALYTICS_EXCLUDE_USERNAMES: z.string().default("fedor"),

  // --- NSFW-проверка (серверная) ---
  NSFW_CHECK_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  NSFW_THRESHOLD: z.coerce.number().min(0).max(1).default(0.8),

  // --- Logging ---
  LOG_DIR: z.string().default("/var/log/tiermaker"),

  // --- Prisma ---
  PRISMA_SLOW_QUERY_THRESHOLD_MS: z.coerce.number().optional(),
});

export type Config = z.infer<typeof envSchema>;

// Единственный instance — валидируется при первом импорте
let parsed: Config | null = null;

/**
 * Явная валидация окружения.
 * Вызвать один раз при старте приложения (в server.ts).
 * При ошибке показывает все проблемы и завершает процесс.
 */
export function validateEnv(): Config {
  if (parsed) return parsed;

  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    console.error("❌ Ошибка валидации переменных окружения:");
    for (const issue of result.error.issues) {
      const path = issue.path.join(".");
      console.error(`   ${path}: ${issue.message}`);
      if (issue.path.length === 0) {
        console.error(`     (получено: ${JSON.stringify(process.env[issue.path[0] as string])})`);
      }
    }
    process.exit(1);
  }

  try {
    result.data.PRERENDER_SECRET = resolvePrerenderSecret(
      result.data.NODE_ENV,
      result.data.PRERENDER_SECRET,
    );
  } catch (err) {
    console.error(`❌ ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  parsed = result.data;
  console.log(`✅ Конфигурация загружена (${Object.keys(result.data).length} переменных)`);
  return parsed;
}

/**
 * Геттер для ленивой валидации.
 * Модули могут импортировать config напрямую — валидация
 * произойдёт при первом обращении (lazy singleton).
 */
export function getConfig(): Config {
  if (!parsed) {
    validateEnv();
  }
  return parsed!;
}

// Экспортируем объект config для удобного импорта в модулях.
// Валидация произойдёт при первом импорте этого файла.
// ВАЖНО: если process.env ещё не настроен (тесты), используйте vi.mock.
export const config = getConfig();

/**
 * Для тестов: переопределяет отдельные поля config.
 * Не affects остальные поля — они остаются из валидации.
 */
export function setConfig(partial: Partial<Config>): void {
  if (!parsed) {
    validateEnv();
  }
  Object.assign(parsed!, partial);
}

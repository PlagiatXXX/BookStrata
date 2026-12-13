/**
 * Sentry — инициализация клиентской части.
 * Используем @sentry/browser (без React-специфичных обёрток,
 * чтобы избежать конфликтов с React Compiler).
 *
 * Lazy-loaded: @sentry/browser (~440 КБ) грузится не при открытии страницы,
 * а после первого взаимодействия пользователя (или через 15 секунд).
 * Иначе бандл Sentry конкурирует с контентом и ухудшает LCP на мобильных.
 */
const SENTRY_DSN = import.meta.env.VITE_SENTRY_DSN;
const IS_DEV = import.meta.env.DEV;

/** Сколько ждать первого взаимодействия, прежде чем инициализировать Sentry */
export const SENTRY_INIT_DELAY_MS = 15_000;

/** События, после которых пользователь точно «живой» — не мешаем LCP */
const INTERACTION_EVENTS = ["pointerdown", "keydown", "scroll", "touchstart"] as const;

type SentrySdk = typeof import("@sentry/browser");
type SentryAction = (sdk: SentrySdk) => void;
let pending: SentryAction[] | undefined = [];
let sdk: SentrySdk | undefined;
let started = false;

/** Ранние ошибки не должны запускать загрузку SDK. Ограничиваем очередь на случай цикла ошибок. */
export function whenSentryReady(action: SentryAction) {
  if (!SENTRY_DSN) return;
  if (sdk) action(sdk);
  else if (pending && pending.length < 20) pending.push(action);
}

async function initSentry() {
  if (!SENTRY_DSN || started) return;
  started = true;
  try {
    const Sentry = await import("@sentry/browser");
    Sentry.init({
      dsn: SENTRY_DSN,
      environment: IS_DEV ? "development" : "production",
      tracesSampleRate: IS_DEV ? 0 : 0.1,
      replaysSessionSampleRate: 0,
      replaysOnErrorSampleRate: 0,
      ignoreErrors: [
        "ResizeObserver loop limit exceeded",
        "Network request failed",
        "Failed to fetch",
        "Load failed",
        "ym",
      ],
    });
    sdk = Sentry;
    for (const action of pending ?? []) action(Sentry);
  } catch (err) {
    if (IS_DEV) console.warn("[Sentry] Ошибка инициализации:", err);
  } finally {
    pending = undefined;
  }
}

/**
 * Откладывает инициализацию Sentry до первого взаимодействия с пользователем
 * или до истечения таймаута. Возвращает функцию отмены.
 */
export function scheduleSentryInit(init: () => void = initSentry): () => void {
  let done = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const cleanup = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    INTERACTION_EVENTS.forEach((event) => window.removeEventListener(event, start));
  };

  const start = () => {
    if (done) return;
    done = true;
    cleanup();
    init();
  };

  INTERACTION_EVENTS.forEach((event) => window.addEventListener(event, start, { passive: true }));
  timer = setTimeout(start, SENTRY_INIT_DELAY_MS);

  return cleanup;
}

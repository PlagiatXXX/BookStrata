import { API_BASE_URL } from "./config";
import { getAuthHeader } from "./authApi";
import { getSessionContext } from "./analyticsIdentity";

// ── Тихая батч-очередь отправки событий (не триггерит UI-ошибки apiClient) ──

interface QueuedAnalyticsItem {
  event: string;
  clientTs: number;
  meta?: Record<string, unknown>;
  url?: string;
  anonymousId: string;
  sessionId: string;
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
}

const BATCH_FLUSH_DELAY_MS = 4000;
const BATCH_MAX_SIZE = 10;
const MAX_BACKEND_BATCH = 20;
// Не даём очереди расти бесконечно при долгом сбое сети/бэкенда.
const MAX_QUEUE_SIZE = 200;
const RETRY_BASE_DELAY_MS = 5000;
const RETRY_MAX_DELAY_MS = 60000;

let eventQueue: QueuedAnalyticsItem[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelayMs = RETRY_BASE_DELAY_MS;
let pagehideBound = false;

function clearRetryTimer() {
  if (retryTimer !== null) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
}

function scheduleRetry() {
  // На pagehide страница уходит — повтор откладывать некуда, события
  // останутся в очереди на случай bfcache.
  if (
    typeof document !== "undefined" &&
    document.visibilityState === "hidden"
  ) {
    return;
  }
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void flushAnalyticsQueue();
  }, retryDelayMs);
  retryDelayMs = Math.min(retryDelayMs * 2, RETRY_MAX_DELAY_MS);
}

function ensurePagehideListener() {
  if (pagehideBound || typeof window === "undefined") return;
  pagehideBound = true;
  window.addEventListener("pagehide", () => {
    void flushAnalyticsQueue();
  });
}

type SendOutcome = "ok" | "retry" | "drop";

async function sendBatchSilently(
  items: QueuedAnalyticsItem[],
): Promise<SendOutcome> {
  if (items.length === 0 || typeof fetch !== "function") return "ok";
  try {
    const response = await fetch(`${API_BASE_URL}/analytics/batch`, {
      method: "POST",
      credentials: "include",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeader(),
      },
      body: JSON.stringify({ events: items }),
    });
    if (response.ok) return "ok";
    // 429 и 5xx могут пройти при повторе; остальные 4xx — нет.
    if (response.status === 429 || response.status >= 500) return "retry";
    return "drop";
  } catch {
    // Сетевая ошибка / обрыв — повторяем позже.
    return "retry";
  }
}

export async function flushAnalyticsQueue(): Promise<void> {
  clearRetryTimer();
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (eventQueue.length === 0) return;

  const snapshot = eventQueue;
  eventQueue = [];

  let failedIndex: number | null = null;
  for (let i = 0; i < snapshot.length; i += MAX_BACKEND_BATCH) {
    const outcome = await sendBatchSilently(
      snapshot.slice(i, i + MAX_BACKEND_BATCH),
    );
    if (outcome === "retry") {
      failedIndex = i;
      break;
    }
  }

  if (failedIndex !== null) {
    // Неотправленный хвост возвращаем в начало очереди (сохраняя порядок),
    // при переполнении отбрасываем самые старые события.
    const unsent = snapshot.slice(failedIndex);
    eventQueue = [...unsent, ...eventQueue].slice(-MAX_QUEUE_SIZE);
    scheduleRetry();
    return;
  }

  retryDelayMs = RETRY_BASE_DELAY_MS;
}

/** Сброс внутреннего состояния очереди (используется в unit-тестах). */
export function _resetAnalyticsQueueForTests(): void {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  clearRetryTimer();
  retryDelayMs = RETRY_BASE_DELAY_MS;
  eventQueue = [];
}

export async function apiTrackEvent(
  event: string,
  meta?: Record<string, unknown>,
  url?: string,
) {
  if (typeof window !== "undefined" && window.__PRERENDER__) return;
  if (typeof navigator !== "undefined" && navigator.webdriver) return;
  if (event === "session_heartbeat") return;

  ensurePagehideListener();

  const currentUrl =
    url ||
    (typeof window !== "undefined" && window.location
      ? `${window.location.pathname}${window.location.search}`
      : undefined);

  const session = getSessionContext();

  eventQueue.push({
    event,
    // Клиентское время возникновения события: серверное createdAt фиксирует
    // момент записи батча (задержка до 4 с), поэтому интервалы между событиями
    // в аналитике искажаются.
    clientTs: Date.now(),
    ...(meta !== undefined ? { meta } : {}),
    ...(currentUrl !== undefined ? { url: currentUrl } : {}),
    anonymousId: session.anonymousId,
    sessionId: session.sessionId,
    ...(session.referrer ? { referrer: session.referrer } : {}),
    ...(session.utmSource ? { utmSource: session.utmSource } : {}),
    ...(session.utmMedium ? { utmMedium: session.utmMedium } : {}),
    ...(session.utmCampaign ? { utmCampaign: session.utmCampaign } : {}),
  });

  if (eventQueue.length >= BATCH_MAX_SIZE && retryTimer === null) {
    await flushAnalyticsQueue();
    return;
  }

  if (flushTimer === null && retryTimer === null) {
    flushTimer = setTimeout(() => {
      void flushAnalyticsQueue();
    }, BATCH_FLUSH_DELAY_MS);
  }
}

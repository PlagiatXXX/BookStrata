import type {
  PromptId,
  PromptRecord,
  PromptState,
  SessionPromptState,
} from "@/prompts/types";

export const PROMPT_STATE_KEY = "bs_prompts_v1";
export const PROMPT_SESSION_KEY = "bs_prompt_session_v1";

export const LEGACY_KEYS = {
  intent: "bookstrata:intent-survey:v1",
  feedback: "bookstrata_feedback_prompt",
  dnaDismissed: "bs_dna_welcome_dismissed_until",
  dnaCompleted: "bs_dna_welcome_completed",
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;
const DNA_COOLDOWN_MS = 14 * DAY_MS;
const PROMPT_IDS: PromptId[] = [
  "intent_survey",
  "dna_welcome",
  "site_feedback",
];

function emptyRecord(): PromptRecord {
  return { lastShownAt: null, dismissedAt: null, answeredAt: null };
}

function emptyState(): PromptState {
  return {
    version: 1,
    lastAnyPromptAt: null,
    prompts: {
      intent_survey: emptyRecord(),
      dna_welcome: emptyRecord(),
      site_feedback: emptyRecord(),
    },
  };
}

function localStore(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function sessionStore(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function readJson<T>(store: Storage | null, key: string): T | null {
  try {
    const raw = store?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function migrateLegacyState(now = Date.now()): PromptState {
  const state = emptyState();
  const store = localStore();
  if (!store) return state;

  const intent = readJson<{ answered?: boolean; dismissedAt?: number | null }>(
    store,
    LEGACY_KEYS.intent,
  );
  if (intent) {
    state.prompts.intent_survey.answeredAt = intent.answered ? now : null;
    state.prompts.intent_survey.dismissedAt =
      typeof intent.dismissedAt === "number" ? intent.dismissedAt : null;
  }

  const feedback = readJson<{ status?: string; timestamp?: number }>(
    store,
    LEGACY_KEYS.feedback,
  );
  if (feedback && typeof feedback.timestamp === "number") {
    if (feedback.status === "submitted") {
      state.prompts.site_feedback.answeredAt = feedback.timestamp;
    } else if (feedback.status === "dismissed") {
      state.prompts.site_feedback.dismissedAt = feedback.timestamp;
    }
  }

  const dnaUntil = Number(store.getItem(LEGACY_KEYS.dnaDismissed));
  if (Number.isFinite(dnaUntil) && dnaUntil > 0) {
    state.prompts.dna_welcome.dismissedAt = dnaUntil - DNA_COOLDOWN_MS;
  }

  if (store.getItem(LEGACY_KEYS.dnaCompleted) === "true") {
    state.prompts.dna_welcome.answeredAt = now;
  }

  const timestamps = PROMPT_IDS.flatMap((id) => {
    const record = state.prompts[id];
    return [record.lastShownAt, record.dismissedAt, record.answeredAt];
  }).filter((value): value is number => typeof value === "number");

  state.lastAnyPromptAt = timestamps.length > 0 ? Math.max(...timestamps) : null;
  return state;
}

export function readPromptState(now = Date.now()): PromptState {
  const store = localStore();
  if (!store) return migrateLegacyState(now);

  const stored = readJson<PromptState>(store, PROMPT_STATE_KEY);
  if (!stored || stored.version !== 1 || !stored.prompts) {
    const migrated = migrateLegacyState(now);
    writePromptState(migrated);
    return migrated;
  }
  return stored;
}

export function writePromptState(state: PromptState): void {
  try {
    localStore()?.setItem(PROMPT_STATE_KEY, JSON.stringify(state));
  } catch {
    // Приватный режим или исчерпанная квота: ограничение действует до закрытия вкладки.
  }
}

export function readSessionPromptState(): SessionPromptState | null {
  const parsed = readJson<SessionPromptState>(
    sessionStore(),
    PROMPT_SESSION_KEY,
  );
  if (
    !parsed ||
    typeof parsed.shownAt !== "number" ||
    typeof parsed.promptId !== "string"
  ) {
    return null;
  }
  return parsed;
}

export function writeSessionPromptState(value: SessionPromptState): void {
  try {
    sessionStore()?.setItem(PROMPT_SESSION_KEY, JSON.stringify(value));
  } catch {
    // sessionStorage недоступен — показ в текущей вкладке не ограничивается.
  }
}

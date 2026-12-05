import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  LEGACY_KEYS,
  PROMPT_SESSION_KEY,
  PROMPT_STATE_KEY,
  migrateLegacyState,
  readPromptState,
  readSessionPromptState,
  writePromptState,
  writeSessionPromptState,
} from "@/prompts/storage";
import type { PromptState } from "@/prompts/types";

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

function stored(): PromptState {
  const raw = localStorage.getItem(PROMPT_STATE_KEY);
  if (!raw) throw new Error("state not written");
  return JSON.parse(raw) as PromptState;
}

describe("prompt storage", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("returns an empty state when nothing is stored", () => {
    const state = readPromptState(NOW);
    expect(state.version).toBe(1);
    expect(state.lastAnyPromptAt).toBeNull();
    expect(state.prompts.intent_survey.answeredAt).toBeNull();
  });

  it("migrates the legacy intent survey key", () => {
    localStorage.setItem(
      LEGACY_KEYS.intent,
      JSON.stringify({ answered: true, dismissedAt: NOW - DAY }),
    );
    const state = migrateLegacyState(NOW);
    expect(state.prompts.intent_survey.answeredAt).toBe(NOW);
    expect(state.prompts.intent_survey.dismissedAt).toBe(NOW - DAY);
  });

  it("migrates the legacy feedback key for both statuses", () => {
    localStorage.setItem(
      LEGACY_KEYS.feedback,
      JSON.stringify({ status: "dismissed", timestamp: NOW - 2 * DAY }),
    );
    expect(migrateLegacyState(NOW).prompts.site_feedback.dismissedAt).toBe(
      NOW - 2 * DAY,
    );

    localStorage.setItem(
      LEGACY_KEYS.feedback,
      JSON.stringify({ status: "submitted", timestamp: NOW - 3 * DAY }),
    );
    expect(migrateLegacyState(NOW).prompts.site_feedback.answeredAt).toBe(
      NOW - 3 * DAY,
    );
  });

  it("migrates DNA dismissal and completion", () => {
    localStorage.setItem(
      LEGACY_KEYS.dnaDismissed,
      String(NOW + 10 * DAY),
    );
    expect(migrateLegacyState(NOW).prompts.dna_welcome.dismissedAt).toBe(
      NOW + 10 * DAY - 14 * DAY,
    );

    localStorage.setItem(LEGACY_KEYS.dnaCompleted, "true");
    expect(migrateLegacyState(NOW).prompts.dna_welcome.answeredAt).toBe(NOW);
  });

  it("sets lastAnyPromptAt to the newest migrated timestamp", () => {
    localStorage.setItem(
      LEGACY_KEYS.intent,
      JSON.stringify({ answered: false, dismissedAt: NOW - 5 * DAY }),
    );
    localStorage.setItem(
      LEGACY_KEYS.feedback,
      JSON.stringify({ status: "submitted", timestamp: NOW - 7 * DAY }),
    );
    expect(migrateLegacyState(NOW).lastAnyPromptAt).toBe(NOW - 5 * DAY);
  });

  it("resets an unknown state version but still migrates legacy keys", () => {
    localStorage.setItem(
      PROMPT_STATE_KEY,
      JSON.stringify({ version: 99, prompts: null }),
    );
    localStorage.setItem(LEGACY_KEYS.dnaCompleted, "true");
    const state = readPromptState(NOW);
    expect(state.version).toBe(1);
    expect(state.prompts.dna_welcome.answeredAt).toBe(NOW);
    expect(stored().version).toBe(1);
  });

  it("survives corrupt JSON", () => {
    localStorage.setItem(PROMPT_STATE_KEY, "{not json");
    expect(() => readPromptState(NOW)).not.toThrow();
  });

  it("returns null for a missing or broken session record", () => {
    expect(readSessionPromptState()).toBeNull();
    sessionStorage.setItem(PROMPT_SESSION_KEY, "{broken");
    expect(readSessionPromptState()).toBeNull();
  });

  it("round-trips the session record", () => {
    writeSessionPromptState({ shownAt: NOW, promptId: "intent_survey" });
    expect(readSessionPromptState()).toEqual({
      shownAt: NOW,
      promptId: "intent_survey",
    });
  });

  it("does not throw when localStorage write fails", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(() =>
      writePromptState(migrateLegacyState(NOW)),
    ).not.toThrow();
  });
});

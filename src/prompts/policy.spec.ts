import { describe, expect, it } from "vitest";
import { GLOBAL_COOLDOWN_MS, canShowPrompt, pickNextPrompt } from "./policy";
import type {
  PromptContext,
  PromptDefinition,
  PromptState,
} from "./types";

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

function makeDef(overrides: Partial<PromptDefinition> = {}): PromptDefinition {
  return {
    id: "intent_survey",
    priority: 10,
    variant: "inline",
    audience: "any",
    routes: {},
    cooldownAfterDismissDays: 30,
    cooldownAfterAnswerDays: null,
    isTriggered: () => true,
    analytics: { shown: "s", dismissed: "d", answered: "a" },
    ...overrides,
  };
}

function makeContext(overrides: Partial<PromptContext> = {}): PromptContext {
  return {
    now: NOW,
    pathname: "/books/dune",
    landingPath: "/books/dune",
    sourceGroup: "search",
    internalNavigation: false,
    isAuthenticated: false,
    isAuthLoading: false,
    isTabVisible: true,
    hasOpenDialog: false,
    isBot: false,
    isPrerender: false,
    sessionUsed: false,
    visitedPages: 1,
    accountAgeDays: null,
    activeSeconds: 20,
    scrollPercent: 60,
    dnaCompleted: false,
    feedbackDismissedAtServer: null,
    userAgent: "Mozilla/5.0 Chrome/130.0.0.0",
    webdriver: false,
    isInputFocused: false,
    ...overrides,
  };
}

function makeState(overrides: Partial<PromptState> = {}): PromptState {
  return {
    version: 1,
    lastAnyPromptAt: null,
    prompts: {
      intent_survey: { lastShownAt: null, dismissedAt: null, answeredAt: null },
      dna_welcome: { lastShownAt: null, dismissedAt: null, answeredAt: null },
      site_feedback: { lastShownAt: null, dismissedAt: null, answeredAt: null },
    },
    ...overrides,
  };
}

describe("canShowPrompt", () => {
  it("allows a matching prompt", () => {
    expect(canShowPrompt(makeDef(), makeState(), makeContext())).toBe(true);
  });

  it.each([
    ["prerender", { isPrerender: true }],
    ["bot", { isBot: true }],
    ["webdriver", { webdriver: true }],
    ["auth loading", { isAuthLoading: true }],
    ["hidden tab", { isTabVisible: false }],
    ["open dialog", { hasOpenDialog: true }],
    ["used session", { sessionUsed: true }],
  ])("blocks on %s", (_name, override) => {
    expect(
      canShowPrompt(makeDef(), makeState(), makeContext(override)),
    ).toBe(false);
  });

  it("respects blocked and allowed routes", () => {
    expect(
      canShowPrompt(
        makeDef({ routes: { blockPrefixes: ["/books/"] } }),
        makeState(),
        makeContext(),
      ),
    ).toBe(false);
    expect(
      canShowPrompt(
        makeDef({ routes: { allowPrefixes: ["/authors/"] } }),
        makeState(),
        makeContext(),
      ),
    ).toBe(false);
  });

  it("blocks guests when the audience is guest-only", () => {
    expect(
      canShowPrompt(
        makeDef({ audience: "guest" }),
        makeState(),
        makeContext({ isAuthenticated: true }),
      ),
    ).toBe(false);
  });

  it("blocks non-matching source groups and SPA landings", () => {
    expect(
      canShowPrompt(
        makeDef({ sourceGroups: ["search"] }),
        makeState(),
        makeContext({ sourceGroup: "excluded" }),
      ),
    ).toBe(false);
    expect(
      canShowPrompt(
        makeDef({ firstLandingOnly: true }),
        makeState(),
        makeContext({ internalNavigation: true }),
      ),
    ).toBe(false);
    expect(
      canShowPrompt(
        makeDef({ firstLandingOnly: true }),
        makeState(),
        makeContext({ landingPath: "/" }),
      ),
    ).toBe(false);
  });

  it("does not interrupt a user typing when showing site feedback", () => {
    expect(
      canShowPrompt(
        makeDef({ id: "site_feedback" }),
        makeState(),
        makeContext({ isInputFocused: true }),
      ),
    ).toBe(false);
  });

  it("applies the dismiss cooldown", () => {
    const state = makeState({
      prompts: {
        ...makeState().prompts,
        intent_survey: {
          lastShownAt: NOW - 2 * DAY,
          dismissedAt: NOW - 2 * DAY,
          answeredAt: null,
        },
      },
    });
    expect(canShowPrompt(makeDef(), state, makeContext())).toBe(false);

    state.prompts.intent_survey.dismissedAt = NOW - 31 * DAY;
    state.prompts.intent_survey.lastShownAt = NOW - 31 * DAY;
    expect(canShowPrompt(makeDef(), state, makeContext())).toBe(true);
  });

  it("never shows again when the answer cooldown is null", () => {
    const state = makeState({
      prompts: {
        ...makeState().prompts,
        intent_survey: {
          lastShownAt: NOW - 100 * DAY,
          dismissedAt: null,
          answeredAt: NOW - 100 * DAY,
        },
      },
    });
    expect(canShowPrompt(makeDef(), state, makeContext())).toBe(false);
  });

  it("applies the answer cooldown when it is set", () => {
    const def = makeDef({ cooldownAfterAnswerDays: 60 });
    const state = makeState({
      prompts: {
        ...makeState().prompts,
        intent_survey: {
          lastShownAt: NOW - 70 * DAY,
          dismissedAt: null,
          answeredAt: NOW - 70 * DAY,
        },
      },
    });
    expect(canShowPrompt(def, state, makeContext())).toBe(true);
  });

  it("applies the global 7-day cooldown", () => {
    const blocked = makeState({ lastAnyPromptAt: NOW - GLOBAL_COOLDOWN_MS + DAY });
    expect(canShowPrompt(makeDef(), blocked, makeContext())).toBe(false);

    const allowed = makeState({
      lastAnyPromptAt: NOW - GLOBAL_COOLDOWN_MS - DAY,
    });
    expect(canShowPrompt(makeDef(), allowed, makeContext())).toBe(true);
  });

  it("returns false when the trigger has not fired", () => {
    expect(
      canShowPrompt(
        makeDef({ isTriggered: () => false }),
        makeState(),
        makeContext(),
      ),
    ).toBe(false);
  });
});

describe("pickNextPrompt", () => {
  it("returns the highest-priority eligible prompt", () => {
    const low = makeDef({ id: "site_feedback", priority: 50 });
    const high = makeDef({ id: "intent_survey", priority: 90 });
    expect(pickNextPrompt([low, high], makeState(), makeContext())?.id).toBe(
      "intent_survey",
    );
  });

  it("skips blocked prompts and returns the next one", () => {
    const blocked = makeDef({
      id: "intent_survey",
      priority: 90,
      routes: { blockPrefixes: ["/books/"] },
    });
    const allowed = makeDef({ id: "site_feedback", priority: 50 });
    expect(
      pickNextPrompt([blocked, allowed], makeState(), makeContext())?.id,
    ).toBe("site_feedback");
  });

  it("returns null when nothing is eligible", () => {
    expect(
      pickNextPrompt([makeDef()], makeState(), makeContext({ isBot: true })),
    ).toBeNull();
  });
});

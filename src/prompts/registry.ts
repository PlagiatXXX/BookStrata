import { dismissFeedbackPrompt } from "@/lib/feedbackApi";
import { DNA_WELCOME_COMPLETED_KEY } from "./dnaStatus";
import type { PromptDefinition } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

export const PROMPT_DEFINITIONS: readonly PromptDefinition[] = [
  {
    id: "dna_welcome",
    priority: 70,
    variant: "modal",
    audience: "any",
    routes: {
      blockPrefixes: [
        "/reading-dna",
        "/admin",
        "/auth",
        "/forgot-password",
        "/reset-password",
        "/oauth",
        "/books/",
        "/blog/",
        "/tier-lists",
      ],
    },
    cooldownAfterDismissDays: 14,
    cooldownAfterAnswerDays: null,
    isTriggered: (ctx) => !ctx.dnaCompleted && ctx.activeSeconds >= 3.5,
    onAnswer: () => {
      try {
        localStorage.setItem(DNA_WELCOME_COMPLETED_KEY, "true");
      } catch {
        // приватный режим
      }
    },
    analytics: {
      shown: "dna_welcome_shown",
      dismissed: "dna_welcome_dismissed",
      answered: "dna_welcome_accepted",
    },
  },
  {
    id: "site_feedback",
    priority: 50,
    variant: "modal",
    audience: "any",
    routes: {
      blockPrefixes: [
        "/auth",
        "/forgot-password",
        "/reset-password",
        "/editor",
        "/tier-lists/",
      ],
    },
    cooldownAfterDismissDays: 30,
    cooldownAfterAnswerDays: 60,
    isTriggered: (ctx) => {
      if (
        ctx.feedbackDismissedAtServer !== null &&
        ctx.now - ctx.feedbackDismissedAtServer < 30 * DAY_MS
      ) {
        return false;
      }
      if (ctx.accountAgeDays !== null && ctx.accountAgeDays >= 3) {
        return ctx.activeSeconds >= 60;
      }
      return ctx.activeSeconds >= 75 && ctx.visitedPages >= 2;
    },
    onDismiss: () => {
      void dismissFeedbackPrompt().catch(() => {});
    },
    analytics: {
      shown: "feedback.prompt_shown",
      dismissed: "feedback.prompt_dismissed",
      answered: "feedback.prompt_submitted",
      meta: (ctx) => ({
        secondsActive: ctx.activeSeconds,
        pagesVisited: ctx.visitedPages,
        isOldUser: (ctx.accountAgeDays ?? -1) >= 3,
      }),
    },
  },
];

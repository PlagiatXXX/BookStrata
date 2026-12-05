export type PromptId = "intent_survey" | "dna_welcome" | "site_feedback";
export type PromptSurfaceMode = "inline" | "modal";
export type PromptSourceGroup = "search" | "unknown" | "excluded";

export interface PromptRecord {
  lastShownAt: number | null;
  dismissedAt: number | null;
  answeredAt: number | null;
}

export interface PromptState {
  version: 1;
  lastAnyPromptAt: number | null;
  prompts: Record<PromptId, PromptRecord>;
}

export interface SessionPromptState {
  shownAt: number;
  promptId: PromptId;
}

export interface PromptContext {
  now: number;
  pathname: string;
  landingPath: string;
  sourceGroup: PromptSourceGroup;
  internalNavigation: boolean;
  isAuthenticated: boolean;
  isAuthLoading: boolean;
  isTabVisible: boolean;
  hasOpenDialog: boolean;
  isBot: boolean;
  isPrerender: boolean;
  sessionUsed: boolean;
  visitedPages: number;
  accountAgeDays: number | null;
  activeSeconds: number;
  scrollPercent: number;
  dnaCompleted: boolean;
  feedbackDismissedAtServer: number | null;
  userAgent: string;
  webdriver: boolean;
  isInputFocused: boolean;
}

export interface PromptAnalyticsConfig {
  shown: string;
  dismissed: string;
  answered: string;
  meta?: (ctx: PromptContext) => Record<string, unknown>;
}

export interface PromptDefinition {
  id: PromptId;
  priority: number;
  variant: PromptSurfaceMode;
  audience: "guest" | "any";
  routes: {
    allowPrefixes?: readonly string[];
    blockPrefixes?: readonly string[];
  };
  sourceGroups?: readonly PromptSourceGroup[];
  firstLandingOnly?: boolean;
  cooldownAfterDismissDays: number | null;
  cooldownAfterAnswerDays: number | null;
  isTriggered(ctx: PromptContext): boolean;
  onDismiss?(ctx: PromptContext): void;
  onAnswer?(ctx: PromptContext, payload?: unknown): void;
  analytics: PromptAnalyticsConfig;
}

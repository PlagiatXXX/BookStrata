import type { PromptContext, PromptDefinition, PromptState } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;
export const GLOBAL_COOLDOWN_MS = 7 * DAY_MS;

function matchesRoute(
  def: PromptDefinition,
  pathname: string,
): boolean {
  const { allowPrefixes, blockPrefixes } = def.routes;
  if (blockPrefixes?.some((prefix) => pathname.startsWith(prefix))) {
    return false;
  }
  if (
    allowPrefixes &&
    !allowPrefixes.some((prefix) => pathname.startsWith(prefix))
  ) {
    return false;
  }
  return true;
}

export function canShowPrompt(
  def: PromptDefinition,
  state: PromptState,
  ctx: PromptContext,
): boolean {
  if (ctx.isPrerender || ctx.isBot || ctx.webdriver) return false;
  if (ctx.isAuthLoading || !ctx.isTabVisible) return false;
  if (!matchesRoute(def, ctx.pathname)) return false;
  if (def.id === "site_feedback" && ctx.isInputFocused) return false;
  if (def.audience === "guest" && ctx.isAuthenticated) return false;
  if (def.sourceGroups && !def.sourceGroups.includes(ctx.sourceGroup)) {
    return false;
  }
  if (
    def.firstLandingOnly &&
    (ctx.internalNavigation || ctx.pathname !== ctx.landingPath)
  ) {
    return false;
  }

  const record = state.prompts[def.id];
  if (
    record.dismissedAt !== null &&
    def.cooldownAfterDismissDays !== null &&
    ctx.now - record.dismissedAt < def.cooldownAfterDismissDays * DAY_MS
  ) {
    return false;
  }
  if (record.answeredAt !== null) {
    if (def.cooldownAfterAnswerDays === null) return false;
    if (ctx.now - record.answeredAt < def.cooldownAfterAnswerDays * DAY_MS) {
      return false;
    }
  }

  if (ctx.sessionUsed) return false;
  if (
    state.lastAnyPromptAt !== null &&
    ctx.now - state.lastAnyPromptAt < GLOBAL_COOLDOWN_MS
  ) {
    return false;
  }
  if (ctx.hasOpenDialog) return false;

  return def.isTriggered(ctx);
}

export function pickNextPrompt(
  defs: readonly PromptDefinition[],
  state: PromptState,
  ctx: PromptContext,
): PromptDefinition | null {
  return (
    defs
      .filter((def) => canShowPrompt(def, state, ctx))
      .sort((a, b) => b.priority - a.priority)[0] ?? null
  );
}

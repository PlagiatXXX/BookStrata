// src/pages/AdminBooksPage/components/contextReviewBadge.ts
// Подписи и цвета бейджа готовности карточки по заключению ревью фактов (этап 3).
import type { ContextReviewConclusion } from "@/lib/adminBooksApi";

export const CONTEXT_REVIEW_LABELS: Record<ContextReviewConclusion, string> = {
  ready: "Готово",
  attention_needed: "Требует внимания",
  fix_required: "Требует исправлений",
  unverified: "Не проверено",
};

/** Человеческое название заключения; null — ревью не проводилось */
export function contextReviewLabel(
  conclusion: ContextReviewConclusion | null | undefined,
): string {
  if (!conclusion) return "Без ревью";
  return CONTEXT_REVIEW_LABELS[conclusion] ?? conclusion;
}

/** Классы бейджа: зелёный только у ready, остальные — предупреждающие */
export function contextReviewBadgeClass(
  conclusion: ContextReviewConclusion | null | undefined,
): string {
  switch (conclusion) {
    case "ready":
      return "bg-emerald-500/15 text-emerald-300";
    case "fix_required":
      return "bg-rose-500/15 text-rose-300";
    case "attention_needed":
      return "bg-amber-500/15 text-amber-300";
    case "unverified":
      return "bg-sky-500/15 text-sky-300";
    default:
      return "bg-(--ink-3) text-(--ink-1)";
  }
}

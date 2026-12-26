// src/features/book-match/domain/alternatives.ts
// Показ альтернатив под блоком BookMatch (§5, колонка «Альтернативы»):
// при высоком совпадении книга устраивает и отвлекать нечем, при среднем
// список прячется за кнопкой, при низком — сразу открыт.
export type AlternativesMode = "hidden" | "collapsed" | "expanded";

export function alternativesMode(
  score: number | null | undefined,
): AlternativesMode {
  if (score === null || score === undefined) return "hidden";
  if (score >= 75) return "hidden";
  if (score >= 55) return "collapsed";
  return "expanded";
}

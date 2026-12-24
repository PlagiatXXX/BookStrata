// src/features/book-match/domain/matchLevel.ts
// Match Level — определение уровня совместимости по score (0–100).

import type {
  MatchLevel,
  MatchLevelLabelCalm,
  MatchLevelLabelLoud,
  MatchLevelVariant,
} from "./types";

/** Пороговые значения для уровней совместимости. */
const LEVELS: {
  min: number;
  loud: MatchLevelLabelLoud;
  calm: MatchLevelLabelCalm;
  color: MatchLevel["color"];
}[] = [
  { min: 90, loud: "ПОПАЛО В ТОЧКУ", calm: "Попало в точку", color: "emerald" },
  {
    min: 75,
    loud: "ПОХОЖЕ, ЭТО ТВОЁ",
    calm: "Похоже, это ваша книга",
    color: "emerald",
  },
  {
    min: 55,
    loud: "МОЖЕТ СРАБОТАТЬ",
    calm: "Может сработать",
    color: "amber",
  },
  { min: 35, loud: "СОМНИТЕЛЬНО", calm: "Сомнительно", color: "amber" },
  { min: 0, loud: "НЕ СЕЙЧАС", calm: "Не сейчас", color: "rose" },
];

/**
 * Возвращает уровень совместимости по score.
 *
 * `variant` меняет только подписи: на странице книги они спокойные и на «вы»
 * (§5), на ДНК-страницах остаются громкие капсом, как раньше.
 * Пороги и цвета одинаковые — иначе сравнивать A/B-метрики нельзя.
 */
export function matchLevel(
  score: number,
  variant: MatchLevelVariant = "default",
): MatchLevel {
  const clamped = Math.max(0, Math.min(100, score));
  for (const level of LEVELS) {
    if (clamped >= level.min) {
      return {
        label: variant === "bookPage" ? level.calm : level.loud,
        color: level.color,
        range: `${level.min}–${level.min === 90 ? 100 : LEVELS[LEVELS.indexOf(level) - 1].min - 1}%`,
      };
    }
  }
  // Fallback (не должен сработать)
  return {
    label: variant === "bookPage" ? "Не сейчас" : "НЕ СЕЙЧАС",
    color: "rose",
    range: "0–34%",
  };
}

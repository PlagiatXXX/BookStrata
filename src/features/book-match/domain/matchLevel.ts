// src/features/book-match/domain/matchLevel.ts
// Match Level — определение уровня совместимости по score (0–100).

import type {
  MatchLevel,
  MatchLevelLabelCalm,
  MatchLevelLabelLoud,
  MatchLevelVariant,
} from "./types";

/** Пороговые значения и подписи уровней совместимости (§5). */
const LEVELS: {
  min: number;
  loud: MatchLevelLabelLoud;
  calm: MatchLevelLabelCalm;
  badgeColor: MatchLevel["badgeColor"];
}[] = [
  { min: 90, loud: "ПОПАЛО В ТОЧКУ", calm: "Идеально вам подходит", badgeColor: "emerald" },
  {
    min: 75,
    loud: "ПОХОЖЕ, ЭТО ТВОЁ",
    calm: "Скорее всего, вам понравится",
    badgeColor: "emerald",
  },
  {
    min: 55,
    loud: "МОЖЕТ СРАБОТАТЬ",
    calm: "Может вас заинтересовать",
    badgeColor: "amber",
  },
  {
    min: 35,
    loud: "СОМНИТЕЛЬНО",
    calm: "Возможно, не ваш формат",
    badgeColor: "amber",
  },
  {
    min: 0,
    loud: "НЕ СЕЙЧАС",
    calm: "Лучше отложить на потом",
    badgeColor: "rose",
  },
];

/**
 * Цвет уровня. На странице книги нижний диапазон нейтральный — читателю ещё не
 * за что зацепиться, агрессивный красный тут отпугивает (§5). На карточках
 * рекомендаций бейдж при этом остаётся красным — это `badgeColor`.
 */
function levelColor(
  badgeColor: MatchLevel["badgeColor"],
  variant: MatchLevelVariant,
): MatchLevel["color"] {
  if (variant === "bookPage" && badgeColor === "rose") return "neutral";
  return badgeColor;
}

/**
 * Возвращает уровень совместимости по score.
 *
 * `variant` меняет подписи и цвет нижнего диапазона: на странице книги подписи
 * спокойные и на «вы» (§5), на ДНК-страницах остаются громкие капсом.
 * Пороги одинаковые — иначе сравнивать A/B-метрики нельзя.
 */
export function matchLevel(
  score: number,
  variant: MatchLevelVariant = "default",
): MatchLevel {
  const clamped = Math.max(0, Math.min(100, score));
  for (let index = 0; index < LEVELS.length; index += 1) {
    const level = LEVELS[index];
    if (clamped >= level.min) {
      const upper = index === 0 ? 100 : LEVELS[index - 1].min - 1;
      return {
        label: variant === "bookPage" ? level.calm : level.loud,
        color: levelColor(level.badgeColor, variant),
        badgeColor: level.badgeColor,
        range: `${level.min}–${upper}%`,
      };
    }
  }
  // Fallback (не должен сработать)
  return {
    label: variant === "bookPage" ? "Лучше отложить на потом" : "НЕ СЕЙЧАС",
    color: variant === "bookPage" ? "neutral" : "rose",
    badgeColor: "rose",
    range: "0–34%",
  };
}

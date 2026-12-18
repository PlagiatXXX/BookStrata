// src/features/book-match/components/BookMatchBadge.tsx
// Бейдж совместимости в hero-секции страницы книги.
// Поддерживает расчет по ДНК авторизованного читателя, фолбэк на настроение гостя
// и клик для плавного скролла к блоку #book-match.

import { useMemo } from "react";
import { readStoredMood } from "../hooks/useStoredMood";
import { matchScore } from "../domain/matchScore";
import { matchLevel } from "../domain/matchLevel";
import type { ReadingProfile } from "../domain/types";
import { useMyReadingDna } from "@/hooks/useMyReadingDna";
import { Icon } from "@/components/Icon";

interface BookMatchBadgeProps {
  book: ReadingProfile;
}

const MIN_BADGE_SCORE = 75;

export function BookMatchBadge({ book }: BookMatchBadgeProps) {
  const { dna } = useMyReadingDna();
  const storedMood = readStoredMood();
  const hasStoredMood = Object.keys(storedMood).length > 0;

  const handleScrollToMatch = () => {
    const target = document.getElementById("book-match");
    if (target) {
      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth" });
    }
  };

  const dnaResult = useMemo(() => {
    if (!dna || !dna.axes) return null;
    const score = matchScore(dna.axes, book);
    const level = matchLevel(score);
    return { score, level, archetypeName: dna.archetypeName };
  }, [dna, book]);

  const moodResult = useMemo(() => {
    if (dnaResult || !hasStoredMood) return null;
    const score = matchScore(storedMood, book);
    if (score < MIN_BADGE_SCORE) return null;
    const level = matchLevel(score);
    return { score, level };
  }, [dnaResult, hasStoredMood, storedMood, book]);

  // Сценарий 1: Пользователь с ДНК
  if (dnaResult) {
    const isHigh = dnaResult.score >= 75;
    const isMedium = dnaResult.score >= 50 && dnaResult.score < 75;
    const colorClasses = isHigh
      ? "border-(--bp-success)/50 bg-(--bp-surface-container)/75 text-(--bp-success) hover:border-(--bp-success)"
      : isMedium
      ? "border-amber-400/50 bg-(--bp-surface-container)/75 text-amber-400 hover:border-amber-400"
      : "border-white/10 bg-(--bp-surface-container)/60 text-white/60 hover:border-(--bp-outline)";
    const dotClass = isHigh
      ? "bg-(--bp-success)"
      : isMedium
      ? "bg-amber-400"
      : "bg-white/40";
    const scoreClass = isHigh
      ? "text-(--bp-success)"
      : isMedium
      ? "text-amber-400"
      : "text-white/70";

    return (
      <button
        type="button"
        onClick={handleScrollToMatch}
        aria-controls="book-match"
        className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-left backdrop-blur-md transition-colors cursor-pointer bp-font-label text-[12px] font-bold leading-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--bp-primary) ${colorClasses}`}
      >
        <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
        <span className="text-(--bp-on-surface)">
          Совместимость с твоим ДНК ·{" "}
          <strong className={`bp-font-mono ${scoreClass}`}>{dnaResult.score}%</strong>{" "}
          <span className="font-normal text-(--bp-on-surface-variant)">
            ({dnaResult.archetypeName})
          </span>
        </span>
      </button>
    );
  }

  // Сценарий 2: Гость с сохранённым сильным настроением
  if (moodResult) {
    return (
      <button
        type="button"
        onClick={handleScrollToMatch}
        aria-controls="book-match"
        className="inline-flex items-center gap-2 rounded-full border border-(--bp-success)/50 bg-(--bp-surface-container)/75 px-3.5 py-2 text-left backdrop-blur-md transition-colors cursor-pointer bp-font-label text-[12px] font-bold leading-4 text-(--bp-success) hover:border-(--bp-success) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--bp-primary)"
      >
        <span className="h-2 w-2 shrink-0 rounded-full bg-(--bp-success)" aria-hidden="true" />
        <span className="text-(--bp-on-surface)">
          Подходит под твоё настроение ·{" "}
          <strong className="bp-font-mono text-(--bp-success)">{moodResult.score}%</strong>
        </span>
      </button>
    );
  }

  // Сценарий 3: Гость без настроения или с невысоким совпадением — легкая подсказка-мост
  return (
    <button
      type="button"
      onClick={handleScrollToMatch}
      aria-controls="book-match"
      className="inline-flex items-center gap-2 rounded-full border border-(--bp-outline-variant)/60 bg-(--bp-surface-container)/50 px-3.5 py-2 bp-font-label text-[12px] font-bold leading-4 text-(--bp-on-surface-variant) transition-colors cursor-pointer hover:border-(--bp-primary) hover:text-(--bp-on-surface) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--bp-primary)"
    >
      <Icon name="tune" className="text-sm text-(--bp-primary)" />
      <span>Узнать совместимость с твоим вкусом</span>
    </button>
  );
}

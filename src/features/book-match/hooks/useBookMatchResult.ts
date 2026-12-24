// src/features/book-match/hooks/useBookMatchResult.ts
// Один источник «совместимости» для страницы книги (§5): результат считается
// либо по сохранённой ДНК читателя, либо по ручной настройке ползунков,
// либо отсутствует — тогда индикатор приглашает пройти ДНК.
import { useMemo } from "react";
import { useMyReadingDna } from "@/hooks/useMyReadingDna";
import { matchLevel } from "../domain/matchLevel";
import { matchScore } from "../domain/matchScore";
import type { MatchLevel, ReadingProfile } from "../domain/types";
import { readStoredMood } from "./useStoredMood";

export type BookMatchResult =
  | {
      state: "dna";
      score: number;
      level: MatchLevel;
      /** Название архетипа читателя, если он есть в ДНК */
      archetypeName?: string;
    }
  | { state: "manual"; score: number; level: MatchLevel }
  | { state: "none"; score: null; level: null };

/**
 * Совместимость книги с читателем.
 *
 * Приоритет источников: сохранённая ДНК → ручная настройка в localStorage →
 * «не рассчитано». Книга без профиля (`null`) всегда даёт «не рассчитано».
 */
export function useBookMatchResult(
  book: ReadingProfile | null | undefined,
): BookMatchResult {
  const { dna } = useMyReadingDna();

  return useMemo<BookMatchResult>(() => {
    if (!book) return { state: "none", score: null, level: null };

    if (dna?.axes) {
      const score = matchScore(dna.axes, book);
      return {
        state: "dna",
        score,
        level: matchLevel(score, "bookPage"),
        archetypeName: dna.archetypeName,
      };
    }

    const storedMood = readStoredMood();
    if (Object.keys(storedMood).length > 0) {
      const score = matchScore(storedMood, book);
      return { state: "manual", score, level: matchLevel(score, "bookPage") };
    }

    return { state: "none", score: null, level: null };
  }, [book, dna]);
}

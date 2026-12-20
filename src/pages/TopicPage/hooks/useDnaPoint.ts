// Координаты читателя на карте настроения из Книжного ДНК.
// Авторизованный — серверный билет (общий кэш READING_DNA_ME_QUERY_KEY
// с остальными страницами), гость — билет из localStorage. Только чтение:
// ничего не пишем и не создаём гостевых токенов. На пререндере — всегда null.
import { useContext, useMemo } from "react";
import { AuthContext } from "@/contexts/auth.context";
import { useMyReadingDna } from "@/hooks/useMyReadingDna";
import type { DnaAxesData } from "@/lib/readingDnaApi";
import { decodeDnaStorage, getDnaTicketStorageKey } from "@/pages/ReadingDnaPage/utils/dnaStorage";

const AXIS_KEYS: Array<keyof DnaAxesData> = [
  "storyFocus",
  "emotionalWeight",
  "pace",
  "darkness",
  "scope",
  "complexity",
];

/** Полные шесть осей с клампом 0–100; любая отсутствующая/битая ось → null. */
function validAxes(axes: unknown): DnaAxesData | null {
  if (typeof axes !== "object" || axes === null) return null;
  const source = axes as Record<string, unknown>;
  const clamp = (n: number) => Math.min(100, Math.max(0, n));
  const result = {} as DnaAxesData;
  for (const key of AXIS_KEYS) {
    const value = source[key];
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    result[key] = clamp(value);
  }
  return result;
}

export function useDnaPoint(): DnaAxesData | null {
  const auth = useContext(AuthContext);
  const userId = auth?.user?.userId ?? null;
  const { dna } = useMyReadingDna();

  return useMemo(() => {
    const fromServer = validAxes(dna?.axes);
    if (fromServer) return fromServer;
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(getDnaTicketStorageKey(userId));
      if (!raw) return null;
      const decoded = decodeDnaStorage(JSON.parse(raw));
      return validAxes((decoded as { axes?: unknown } | null)?.axes);
    } catch {
      return null;
    }
  }, [dna, userId]);
}

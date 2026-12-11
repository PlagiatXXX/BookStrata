// Координаты читателя на карте настроения из Книжного ДНК.
// Авторизованный — серверный билет (общий кэш READING_DNA_ME_QUERY_KEY
// с остальными страницами), гость — билет из localStorage. Только чтение:
// ничего не пишем и не создаём гостевых токенов. На пререндере — всегда null.
import { useContext, useMemo } from "react";
import { AuthContext } from "@/contexts/auth.context";
import { useMyReadingDna } from "@/hooks/useMyReadingDna";
import type { DnaAxesData } from "@/lib/readingDnaApi";
import { getDnaTicketStorageKey } from "@/pages/ReadingDnaPage/utils/dnaStorage";

export interface DnaPoint {
  darkness: number;
  emotionalWeight: number;
}

function validPoint(axes: unknown): DnaPoint | null {
  if (typeof axes !== "object" || axes === null) return null;
  const { darkness, emotionalWeight } = axes as Partial<DnaAxesData>;
  if (
    typeof darkness !== "number" ||
    typeof emotionalWeight !== "number" ||
    !Number.isFinite(darkness) ||
    !Number.isFinite(emotionalWeight)
  ) {
    return null;
  }
  const clamp = (n: number) => Math.min(100, Math.max(0, n));
  return { darkness: clamp(darkness), emotionalWeight: clamp(emotionalWeight) };
}

export function useDnaPoint(): DnaPoint | null {
  const auth = useContext(AuthContext);
  const userId = auth?.user?.userId ?? null;
  const { dna } = useMyReadingDna();

  return useMemo(() => {
    const fromServer = validPoint(dna?.axes);
    if (fromServer) return fromServer;
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(getDnaTicketStorageKey(userId));
      if (!raw) return null;
      return validPoint((JSON.parse(raw) as { axes?: unknown })?.axes);
    } catch {
      return null;
    }
  }, [dna, userId]);
}

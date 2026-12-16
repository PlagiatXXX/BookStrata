// src/hooks/useDailyDna.ts
// TanStack Query хук дневного среза книжного ДНК (GET/POST /reading-dna/daily*).

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  answerDaily,
  dailyKey,
  getDailyDna,
  replaceDaily,
  type DailyStateData,
} from "@/lib/readingDnaApi";
import { getDnaGuestToken } from "@/pages/ReadingDnaPage/utils/dnaStorage";

// Префикс matchedBooksKey из src/lib/matchApi.ts — инвалидация по нему
// (queryKey-матчинг TanStack частичный, predicate не нужен).
const MATCHED_BOOKS_PREFIX = "book-match" as const;

function localDateToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function useDailyDna(enabled: boolean) {
  const queryClient = useQueryClient();
  const localDate = localDateToday();
  const guestToken = getDnaGuestToken();

  const query = useQuery<DailyStateData>({
    queryKey: dailyKey(localDate),
    queryFn: () => getDailyDna(localDate, guestToken),
    enabled,
    staleTime: 60_000,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: dailyKey(localDate) });
    void queryClient.invalidateQueries({ queryKey: [MATCHED_BOOKS_PREFIX] });
  };

  const answerMutation = useMutation({
    mutationFn: (input: { templateId: string; optionIndex: number }) =>
      answerDaily({ ...input, localDate, guestToken }),
    onSuccess: invalidate,
  });

  const replaceMutation = useMutation({
    mutationFn: () => replaceDaily(localDate, guestToken),
    onSuccess: invalidate,
  });

  return { ...query, answerMutation, replaceMutation, localDate };
}

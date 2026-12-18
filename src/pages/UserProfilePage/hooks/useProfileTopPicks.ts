import { useMemo } from "react";
import { useQueries } from "@tanstack/react-query";
import { fetchTierList, type TierListShort } from "@/lib/tierListApi";

export interface ProfileTopPick {
  tierListId: string;
  tierListTitle: string;
  bookTitle: string;
  bookAuthor: string | null;
}

const MAX_PICK_LISTS = 3;

function findSTier<T extends { title: string; rank: number }>(tiers: T[] | undefined): T | undefined {
  if (!tiers || tiers.length === 0) return undefined;
  const byTitle = tiers.find((tier) => /^s($|[\s\-–—.:])/i.test(tier.title.trim()));
  if (byTitle) return byTitle;
  return [...tiers].sort((a, b) => a.rank - b.rank)[0];
}

/**
 * Недавние S-ранги профиля: название публичного тир-листа + первая книга из его S-тира.
 * Берём до трёх свежих публичных тир-листов, чтобы не плодить лишние запросы.
 */
export function useProfileTopPicks(tierLists: TierListShort[]) {
  const candidates = useMemo(
    () =>
      tierLists
        .filter((list) => list.isPublic)
        .slice(0, MAX_PICK_LISTS),
    [tierLists],
  );

  const results = useQueries({
    queries: candidates.map((list) => ({
      queryKey: ["profileTopPick", list.id],
      queryFn: () => fetchTierList(list.id),
      enabled: true,
      staleTime: 60 * 1000,
      retry: false,
    })),
  });

  const picks: ProfileTopPick[] = [];
  results.forEach((result, index) => {
    const list = candidates[index];
    const data = result.data;
    if (!list || !data) return;
    const sTier = findSTier(data.tiers);
    const firstPlacement = sTier?.items?.[0];
    if (!firstPlacement) return;
    picks.push({
      tierListId: list.id,
      tierListTitle: list.title,
      bookTitle: firstPlacement.book.title,
      bookAuthor: firstPlacement.book.author ?? null,
    });
  });

  return {
    picks: picks.slice(0, MAX_PICK_LISTS),
    isLoading: candidates.length > 0 && results.some((result) => result.isLoading),
  };
}

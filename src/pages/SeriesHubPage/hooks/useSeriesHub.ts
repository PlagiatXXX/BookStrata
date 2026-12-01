import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { listSeries, type PublicSeriesSort } from "@/lib/seriesApi";

interface UseSeriesHubParams {
  q: string;
  genre: string;
  sort: PublicSeriesSort;
  page: number;
  limit?: number;
}

export function useSeriesHub({
  q,
  genre,
  sort,
  page,
  limit = 48,
}: UseSeriesHubParams) {
  return useQuery({
    queryKey: ["series-hub", { q, genre, sort, page, limit }],
    queryFn: () =>
      listSeries({
        q: q || undefined,
        genre: genre || undefined,
        sort,
        page,
        limit,
      }),
    placeholderData: keepPreviousData,
  });
}

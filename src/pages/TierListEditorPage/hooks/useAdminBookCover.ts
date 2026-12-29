import { useMutation, useQueryClient, type QueryFilters } from '@tanstack/react-query';
import { ApiRequestError } from '@/lib/api-client';
import { replaceAdminBookCover } from '@/lib/tierListApi';
import type { ApiBookPlacement, ApiTierListResponse } from '@/types/api';

export function useAdminBookCover(list: ApiTierListResponse, bookId: string, expectedCoverImageUrl: string | null) {
  const client = useQueryClient();
  // Один и тот же тир-лист может быть закеширован по slug и по UUID.
  const queries: QueryFilters = {
    queryKey: ['tierList'],
    predicate: ({ queryKey }) => queryKey[1] === list.id || (!!list.slug && queryKey[1] === list.slug),
  };
  const mutation = useMutation({
    mutationFn: (file: File) => replaceAdminBookCover(list.id, bookId, expectedCoverImageUrl, file),
    retry: false,
    networkMode: 'always',
    gcTime: 0,
    onSuccess: ({ coverImageUrl }) => {
      const update = (p: ApiBookPlacement) => {
        if (String(p.book.id) !== bookId || (p.coverImageUrl ?? null) !== expectedCoverImageUrl) return p;
        return { ...p, coverImageUrl };
      };
      client.setQueriesData<ApiTierListResponse>(queries, cached => {
        if (!cached || cached.id !== list.id) return cached;
        return {
          ...cached,
          tiers: cached.tiers.map(tier => ({ ...tier, items: tier.items.map(update) })),
          unrankedBooks: cached.unrankedBooks.map(update),
        };
      });
      void client.invalidateQueries(queries);
    },
    onError: error => {
      if (isStaleCover(error)) return client.invalidateQueries(queries);
    },
  });
  return { ...mutation, stale: isStaleCover(mutation.error) };
}

function isStaleCover(error: Error | null) {
  return error instanceof ApiRequestError && (error.status === 409 || error.status === 404);
}

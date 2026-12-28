import { useId } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listAdminAuthors } from "@/lib/adminAuthorsApi";
import { searchAdminCharacters } from "@/lib/adminBooksApi";
import { createAdminSeries, listAdminSeries } from "@/lib/seriesApi";
import { characterMatch } from '../../../../backend/src/shared/editorial/characterMatch';

export type CatalogKind = "author" | "series" | "character";

interface Candidate {
  id: number;
  name: string;
  details: string;
  href?: string;
  authorId?: number | null;
}

async function search(kind: CatalogKind, q: string, page: number): Promise<{ items: Candidate[]; more: boolean }> {
  if (kind === "author") {
    const { authors, total, pageSize } = await listAdminAuthors({ q, page });
    return {
      items: authors.map(({ id, name, slug, showcaseCount }) => ({ id, name,
        details: [slug, showcaseCount && `Книг на витрине: ${showcaseCount}`].filter(Boolean).join(" · "),
        href: slug ? `/authors/${encodeURIComponent(slug)}` : undefined,
      })),
      more: page * pageSize < total,
    };
  }
  if (kind === "series") {
    const { items, total, limit } = await listAdminSeries({ q, page });
    return {
      items: items.map(({ id, name, slug, author, authorId, description }) => ({ id, name, authorId,
        details: [author?.name, description].filter(Boolean).join(" · "),
        href: slug ? `/series/${encodeURIComponent(slug)}` : undefined,
      })),
      more: page * limit < total,
    };
  }
  const { items } = await searchAdminCharacters(q);
  return {
    items: items.flatMap(item => {
      const match = characterMatch(q, item);
      if (!match) return [];
      const { id, name, aliases, traits, universeSlug, bookCount } = item;
      return [{ id, name, details: [match === 'alias' && `Совпал псевдоним «${q}»`, universeSlug,
        aliases.join(', '), traits.join(', '), `Книг: ${bookCount}`].filter(Boolean).join(' · ') }];
    }),
    more: false,
  };
}

// Результаты монтируются только по команде. Поиск может содержать служебное имя.
export function useEditorialMatching(kind: CatalogKind, q: string, page: number, enabled = true) {
  const scope = useId();
  return useQuery({
    queryKey: ["editorial-matching", scope, kind, q, page],
    queryFn: () => search(kind, q, page), enabled,
    gcTime: 0, retry: false, networkMode: "always",
    refetchOnReconnect: false, refetchOnWindowFocus: false,
  });
}

export const createSeriesKey = ['editorial-create-series'];

type SeriesInput = { name: string } & ({ authorId: number | null } | { authorName: string });

export function useCreateEditorialSeries() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: createSeriesKey, retry: false, networkMode: 'always', gcTime: 0,
    mutationFn: async (input: SeriesInput) => {
      const series = await createAdminSeries({ ...input, findOrCreate: true });
      if ('authorName' in input && !series.authorId) {
        throw new Error('Сервер не вернул автора цикла. Проверьте записи в каталоге.');
      }
      return series;
    },
    onSuccess: (_, input) => {
      void client.invalidateQueries({ queryKey: ['admin', 'series'] });
      if ('authorName' in input) void client.invalidateQueries({ queryKey: ['admin', 'authors'] });
      void client.invalidateQueries({ queryKey: ['editorial-matching'], refetchType: 'none' });
    },
  });
}

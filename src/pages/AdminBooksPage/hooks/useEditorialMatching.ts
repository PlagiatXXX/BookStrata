import { useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { listAdminAuthors } from "@/lib/adminAuthorsApi";
import { searchAdminCharacters } from "@/lib/adminBooksApi";
import { listAdminSeries } from "@/lib/seriesApi";

export type CatalogKind = "author" | "series" | "character";

interface Candidate {
  id: number;
  name: string;
  details: string;
  href?: string;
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
      items: items.map(({ id, name, slug, author, description }) => ({ id, name,
        details: [author?.name, description].filter(Boolean).join(" · "),
        href: slug ? `/series/${encodeURIComponent(slug)}` : undefined,
      })),
      more: page * limit < total,
    };
  }
  const { items } = await searchAdminCharacters(q);
  return {
    items: items.map(({ id, name, aliases, traits, universeSlug, bookCount }) => ({ id, name,
      details: [universeSlug, aliases.join(", "), traits.join(", "), `Книг: ${bookCount}`].filter(Boolean).join(" · "),
    })),
    more: false,
  };
}

// Результаты монтируются только по команде. Поиск может содержать служебное имя.
export function useEditorialMatching(kind: CatalogKind, q: string, page: number) {
  const scope = useId();
  return useQuery({
    queryKey: ["editorial-matching", scope, kind, q, page],
    queryFn: () => search(kind, q, page),
    gcTime: 0, retry: false, networkMode: "always",
    refetchOnReconnect: false, refetchOnWindowFocus: false,
  });
}

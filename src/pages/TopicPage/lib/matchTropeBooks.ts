// Сопоставление тропов из контент-конфига с книгами жанра из API — по slug.
// Slug стабилен (в отличие от названия), книги без slug в тропы не попадают.
import type { TopicBook } from "@/types/topic";

export function buildSlugIndex(books: TopicBook[]): Map<string, TopicBook> {
  const index = new Map<string, TopicBook>();
  for (const book of books) {
    if (book.slug && !index.has(book.slug)) index.set(book.slug, book);
  }
  return index;
}

/** Порядок результата = порядок в bookSlugs (редактор управляет порядком обложек);
 *  дубли и отсутствующие slug пропускаются. */
export function matchTropeBooks(
  slugs: string[],
  index: Map<string, TopicBook>,
): TopicBook[] {
  const out: TopicBook[] = [];
  const seen = new Set<number>();
  for (const slug of slugs) {
    const book = index.get(slug);
    if (!book || seen.has(book.id)) continue;
    seen.add(book.id);
    out.push(book);
  }
  return out;
}

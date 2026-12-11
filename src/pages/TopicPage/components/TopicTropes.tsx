// Навигатор по тропам жанра. Тропы без книг в жанре скрываем целиком —
// пустых витрин на хабе быть не должно.
import { useMemo } from "react";
import type { TopicBook } from "@/types/topic";
import type { TopicTrope } from "@/data/topic-content";
import { buildSlugIndex, matchTropeBooks } from "../lib/matchTropeBooks";
import { TropeCard } from "./TropeCard";

interface TopicTropesProps {
  tropes?: TopicTrope[];
  books: TopicBook[];
  /** slug жанра — для ссылок на страницы тропов (при ≥6 книгах) */
  genreSlug?: string;
}

export function TopicTropes({ tropes, books, genreSlug }: TopicTropesProps) {
  const matched = useMemo(() => {
    if (!tropes || tropes.length === 0 || books.length === 0) return [];
    const index = buildSlugIndex(books);
    return tropes
      .map((trope) => ({ trope, books: matchTropeBooks(trope.bookSlugs, index) }))
      .filter((entry) => entry.books.length > 0);
  }, [tropes, books]);

  if (matched.length === 0) return null;

  return (
    <section className="mb-12">
      <h2 className="text-xl font-bold text-(--ink-0)">Навигатор по тропам</h2>
      <p className="text-sm text-(--ink-2) mb-6">
        Выберите любимый сюжетный ход — покажем книги.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {matched.map(({ trope, books: tropeBooks }) => (
          <TropeCard
            key={trope.id}
            trope={trope}
            books={tropeBooks}
            href={
              genreSlug && tropeBooks.length >= 6
                ? `/topics/${genreSlug}/${trope.id}`
                : undefined
            }
          />
        ))}
      </div>
    </section>
  );
}

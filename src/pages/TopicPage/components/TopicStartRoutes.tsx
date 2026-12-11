// «С чего начать»: именованные маршруты чтения для новичков в жанре.
// Книги — только из books жанра (API), маршрут показываем при ≥2 найденных.
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import type { TopicBook } from "@/types/topic";
import type { TopicStartRoute } from "@/data/topic-content";
import { buildSlugIndex, matchTropeBooks } from "../lib/matchTropeBooks";
import { BookCover } from "./BookCover";
import { TOPIC_CARD_STYLE } from "../lib/cardSurface";

interface TopicStartRoutesProps {
  routes?: TopicStartRoute[];
  books: TopicBook[];
}

const MIN_MATCHED = 2;

export function TopicStartRoutes({ routes, books }: TopicStartRoutesProps) {
  const matched = useMemo(() => {
    if (!routes || routes.length === 0 || books.length === 0) return [];
    const index = buildSlugIndex(books);
    return routes
      .map((route) => ({ route, books: matchTropeBooks(route.bookSlugs, index) }))
      .filter((entry) => entry.books.length >= MIN_MATCHED);
  }, [routes, books]);

  if (matched.length === 0) return null;

  return (
    <section className="mb-12">
      <h2 className="text-xl font-bold text-(--ink-0) inline-flex items-center gap-2">
        <Compass size={20} className="text-(--accent-main)" aria-hidden />
        С чего начать
      </h2>
      <p className="text-sm text-(--ink-2) mb-6">
        Три коротких маршрута для тех, кто только открывает жанр.
      </p>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {matched.map(({ route, books: routeBooks }) => (
          <div
            key={route.id}
            style={TOPIC_CARD_STYLE}
            className="rounded-xl border shadow-[0_10px_36px_rgba(0,0,0,0.35)] p-4"
          >
            <h3 className="font-bold text-(--ink-0) leading-snug">{route.title}</h3>
            {route.hint && (
              <p className="text-sm text-(--ink-2) mt-1 mb-3">{route.hint}</p>
            )}
            <ol className="space-y-3 mt-3">
              {routeBooks.map((book, i) => (
                <li key={book.id} className="flex items-center gap-3 min-w-0">
                  <span className="w-4 shrink-0 text-right font-black text-(--accent-main)">
                    {i + 1}
                  </span>
                  <BookCover book={book} width={120} className="w-9 h-13 rounded-[3px]" />
                  <div className="min-w-0">
                    {book.slug ? (
                      <Link
                        to={`/books/${book.slug}`}
                        className="text-sm font-semibold text-(--ink-0) hover:text-(--accent-main) transition-colors block truncate"
                      >
                        {book.title}
                      </Link>
                    ) : (
                      <span className="text-sm font-semibold text-(--ink-0) block truncate">
                        {book.title}
                      </span>
                    )}
                    <p className="text-xs text-(--ink-2) truncate">
                      {book.authorRef?.name ?? book.author ?? ""}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </section>
  );
}

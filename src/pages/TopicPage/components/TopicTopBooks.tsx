// Сводный топ жанра: книги в порядке insights.topBookIds, рейтинг —
// та же формула, что на странице книги (overall с бэкенда).
import { Link } from "react-router-dom";
import { Star } from "lucide-react";
import type { TopicBook } from "@/types/topic";
import { pluralize } from "@/lib/plural";
import { BookCover } from "./BookCover";
import { TOPIC_CARD_STYLE } from "../lib/cardSurface";

interface TopicTopBooksProps {
  top: TopicBook[];
  label: string;
}

export function TopicTopBooks({ top, label }: TopicTopBooksProps) {
  if (top.length < 3) return null;

  return (
    <section className="mb-12">
      <h2 className="text-xl font-bold text-(--ink-0)">
        Сводный топ жанра «{label}»
      </h2>
      <p className="text-sm text-(--ink-2) mb-6">
        Оценки читателей BookStrata вместе с оценкой редакции — так же, как на
        странице книги.
      </p>
      <ol
        style={TOPIC_CARD_STYLE}
        className="rounded-xl border shadow-[0_10px_36px_rgba(0,0,0,0.35)] divide-y divide-white/8 overflow-hidden"
      >
        {top.map((book, i) => (
          <li key={book.id} className="flex items-center gap-4 p-3">
            <span className="w-6 text-right font-black text-(--accent-main)">
              {i + 1}
            </span>
            <BookCover book={book} width={120} className="w-10 h-14 rounded-[4px]" />
            <div className="min-w-0 flex-1">
              {book.slug ? (
                <Link
                  to={`/books/${book.slug}`}
                  className="font-semibold text-(--ink-0) hover:text-(--accent-main) transition-colors block truncate"
                >
                  {book.title}
                </Link>
              ) : (
                <span className="font-semibold text-(--ink-0) block truncate">
                  {book.title}
                </span>
              )}
              <p className="text-sm text-(--ink-2) truncate">
                {book.authorRef && book.authorRef.slug ? (
                  <Link
                    to={`/authors/${book.authorRef.slug}`}
                    className="hover:text-(--accent-main) transition-colors"
                  >
                    {book.authorRef.name}
                  </Link>
                ) : (
                  (book.authorRef?.name ?? book.author ?? "")
                )}
              </p>
            </div>
            <div className="text-right shrink-0">
              {book.stats.overall !== null && (
                <span className="inline-flex items-center gap-1 font-bold text-(--ink-0)">
                  <Star size={15} className="text-(--accent-main)" fill="currentColor" />
                  {book.stats.overall.toFixed(1)}
                </span>
              )}
              <p className="text-[11px] text-(--ink-2)">
                {book.stats.votes > 0
                  ? `${book.stats.votes} ${pluralize(book.stats.votes, ["оценка", "оценки", "оценок"])}`
                  : "оценка редакции"}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

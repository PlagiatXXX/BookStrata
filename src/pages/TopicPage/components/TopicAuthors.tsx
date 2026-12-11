// Авторы жанра: чипы-ссылки на страницы авторов (перелинковка хаба).
import { Link } from "react-router-dom";
import type { TopicAuthor } from "@/types/topic";
import { pluralize } from "@/lib/plural";

interface TopicAuthorsProps {
  authors: TopicAuthor[];
  label: string;
}

export function TopicAuthors({ authors, label }: TopicAuthorsProps) {
  if (authors.length < 3) return null;

  return (
    <section className="mb-12">
      <h2 className="text-xl font-bold text-(--ink-0)">Авторы жанра «{label}»</h2>
      <p className="text-sm text-(--ink-2) mb-6">
        Кого чаще всего читают и отмечают на полки в этом жанре.
      </p>
      <div className="flex flex-wrap gap-2">
        {authors.map((author) => (
          <Link
            key={author.slug}
            to={`/authors/${author.slug}`}
            className="inline-flex items-baseline gap-1.5 rounded-full border border-(--line-soft) bg-(--bg-1) px-4 py-2 text-sm text-(--ink-1) hover:text-(--accent-main) hover:border-(--accent-main)/40 transition-colors"
          >
            {author.name}
            <span className="text-xs text-(--ink-2)">
              {author.booksCount}{" "}
              {pluralize(author.booksCount, ["книга", "книги", "книг"])}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

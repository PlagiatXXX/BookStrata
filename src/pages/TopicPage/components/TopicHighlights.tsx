// «О чём спорят читатели»: спорная (разброс голосов), недооценённая
// (высокий рейтинг при малом числе полок), чаще всего бросают (anhol).
// Только факты сообщества, без оценочных суждений о книгах.
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { BookX, Flame, Gem, type LucideIcon } from "lucide-react";
import type { TopicBook, TopicInsights } from "@/types/topic";
import { pluralize } from "@/lib/plural";
import { BookCover } from "./BookCover";
import { TOPIC_CARD_STYLE } from "../lib/cardSurface";

interface TopicHighlightsProps {
  books: TopicBook[];
  insights?: TopicInsights | null;
}

const HISTOGRAM_LABELS = ["9–10", "7–8", "5–6", "3–4", "0–2"];
const HISTOGRAM_COLORS = ["#ef4444", "#f97316", "#eab308", "#84cc16", "#10b981"];

function HighlightCard({
  icon: Icon,
  label,
  book,
  children,
}: {
  icon: LucideIcon;
  label: string;
  book: TopicBook;
  children: ReactNode;
}) {
  return (
    <div
      style={TOPIC_CARD_STYLE}
      className="rounded-xl border shadow-[0_10px_36px_rgba(0,0,0,0.35)] p-5 flex gap-4"
    >
      <BookCover book={book} width={200} className="w-20 h-30 rounded-[4px]" />
      <div className="min-w-0">
        <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-(--accent-main)">
          <Icon size={14} aria-hidden /> {label}
        </p>
        <h3 className="text-base font-bold text-(--ink-0) mt-1">
          {book.slug ? (
            <Link
              to={`/books/${book.slug}`}
              className="hover:text-(--accent-main) transition-colors"
            >
              {book.title}
            </Link>
          ) : (
            book.title
          )}
        </h3>
        <p className="text-sm text-(--ink-2)">{book.authorRef?.name ?? book.author ?? ""}</p>
        <div className="mt-3 text-sm text-(--ink-1) leading-relaxed">{children}</div>
      </div>
    </div>
  );
}

export function TopicHighlights({ books, insights }: TopicHighlightsProps) {
  if (!insights) return null;
  const byId = new Map(books.map((b) => [b.id, b]));
  const controversial = insights.controversialId ? byId.get(insights.controversialId) : undefined;
  const underrated = insights.underratedId ? byId.get(insights.underratedId) : undefined;
  const mostDropped = insights.mostDroppedId ? byId.get(insights.mostDroppedId) : undefined;

  if (!controversial && !underrated && !mostDropped) return null;

  return (
    <section className="mb-12">
      <h2 className="text-xl font-bold text-(--ink-0)">О чём спорят читатели</h2>
      <p className="text-sm text-(--ink-2) mb-6">
        Что выделяет сообщество BookStrata — по голосам и полкам, а не по
        редакционным спискам.
      </p>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {controversial && controversial.stats.votes > 0 && (
          <HighlightCard icon={Flame} label="Самая спорная книга" book={controversial}>
            <div
              role="img"
              aria-label={`Распределение оценок: ${HISTOGRAM_LABELS.map(
                (label, i) => `${label} — ${controversial.stats.histogram[i]}`,
              ).join(", ")}`}
              className="flex h-3 rounded-full overflow-hidden bg-(--bg-1) mb-2"
            >
              {controversial.stats.histogram.map((count, i) =>
                count > 0 ? (
                  <span
                    key={i}
                    style={{
                      width: `${(count / controversial.stats.votes) * 100}%`,
                      backgroundColor: HISTOGRAM_COLORS[i],
                    }}
                  />
                ) : null,
              )}
            </div>
            <p>
              {Math.round((controversial.stats.histogram[0] / controversial.stats.votes) * 100)}%
              поставили 9–10,{" "}
              {Math.round(
                ((controversial.stats.histogram[3] + controversial.stats.histogram[4]) /
                  controversial.stats.votes) *
                  100,
              )}
              % — ниже 5. Всего {controversial.stats.votes}{" "}
              {pluralize(controversial.stats.votes, ["оценка", "оценки", "оценок"])}.
            </p>
          </HighlightCard>
        )}

        {underrated && underrated.stats.overall !== null && (
          <HighlightCard icon={Gem} label="Недооценённая находка" book={underrated}>
            <p>
              Оценка {underrated.stats.overall.toFixed(1)}, а на полках всего у{" "}
              {underrated.stats.shelved}{" "}
              {pluralize(underrated.stats.shelved, ["читателя", "читателей", "читателей"])}.
            </p>
          </HighlightCard>
        )}

        {mostDropped && (
          <HighlightCard icon={BookX} label="Чаще всего бросают" book={mostDropped}>
            <p>
              {mostDropped.stats.dropped}{" "}
              {pluralize(mostDropped.stats.dropped, [
                "читатель не дочитал",
                "читателя не дочитали",
                "читателей не дочитали",
              ])}
              . А вы?
            </p>
          </HighlightCard>
        )}
      </div>
    </section>
  );
}

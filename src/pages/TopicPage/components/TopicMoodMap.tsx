// Карта настроения жанра: обложки книг по осям darkness × emotionalWeight
// из Book.readingProfile. Точка «Вы здесь» и ближайшие книги — только клиент
// (в HTML пререндера их нет и быть не должно).
import { Link } from "react-router-dom";
import { Dna } from "lucide-react";
import type { TopicBook } from "@/types/topic";
import { useDnaPoint } from "../hooks/useDnaPoint";
import { BookCover } from "./BookCover";
import { TOPIC_CARD_STYLE } from "../lib/cardSurface";

const MIN_MOOD_BOOKS = 8;

interface TopicMoodMapProps {
  books: TopicBook[];
  label: string;
}

export function TopicMoodMap({ books, label }: TopicMoodMapProps) {
  const dnaPoint = useDnaPoint();

  const moodBooks = books.filter((b) => b.mood !== null);
  if (moodBooks.length < MIN_MOOD_BOOKS) return null;

  const nearest =
    dnaPoint !== null
      ? [...moodBooks]
          .map((book) => ({
            book,
            distance: Math.hypot(
              (book.mood?.darkness ?? 0) - dnaPoint.darkness,
              (book.mood?.emotionalWeight ?? 0) - dnaPoint.emotionalWeight,
            ),
          }))
          .sort((a, b) => a.distance - b.distance)
          .slice(0, 3)
          .map((entry) => entry.book)
      : [];

  return (
    <section className="mb-12">
      <h2 className="text-xl font-bold text-(--ink-0)">Карта настроения</h2>
      <p className="text-sm text-(--ink-2) mb-6">
        Где книги жанра на плоскости «мрачно — легко» × «разобьёт сердце —
        уютно». Наведите на обложку, чтобы увидеть название.
      </p>
      <div
        style={TOPIC_CARD_STYLE}
        className="rounded-xl border shadow-[0_10px_36px_rgba(0,0,0,0.35)] p-4 sm:p-6"
      >
        <div
          role="group"
          aria-label={`Карта настроения: ${label}`}
          className="relative w-full aspect-square sm:aspect-[16/10]"
        >
          {/* Оси */}
          <div aria-hidden className="absolute left-1/2 top-0 bottom-0 w-px bg-(--line-soft)" />
          <div aria-hidden className="absolute top-1/2 left-0 right-0 h-px bg-(--line-soft)" />
          <span aria-hidden className="absolute left-0 top-1/2 -translate-y-1/2 text-[11px] text-(--ink-2)">
            уютно
          </span>
          <span aria-hidden className="absolute right-0 top-1/2 -translate-y-1/2 text-[11px] text-(--ink-2)">
            мрачно
          </span>
          <span aria-hidden className="absolute bottom-0 left-1/2 -translate-x-1/2 text-[11px] text-(--ink-2)">
            легко
          </span>
          <span aria-hidden className="absolute top-0 left-1/2 -translate-x-1/2 text-[11px] text-(--ink-2)">
            разобьёт сердце
          </span>

          {/* Точки книг */}
          <div className="absolute inset-[8%]">
            {moodBooks.map((book) => (
              <span
                key={book.id}
                className="absolute group/pt -translate-x-1/2 translate-y-1/2"
                style={{
                  left: `${book.mood?.darkness ?? 0}%`,
                  bottom: `${book.mood?.emotionalWeight ?? 0}%`,
                }}
              >
                <span className="block transition-transform group-hover/pt:scale-150 group-focus-within/pt:scale-150">
                  <BookCover
                    book={book}
                    width={120}
                    className="w-7 h-10.5 sm:w-8 sm:h-12 rounded-[3px] ring-1 ring-white/20 shadow-md"
                  />
                </span>
                <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1 whitespace-nowrap rounded bg-black/85 px-2 py-1 text-xs text-white opacity-0 group-hover/pt:opacity-100 group-focus-within/pt:opacity-100 z-20">
                  {book.title}
                </span>
              </span>
            ))}

            {dnaPoint && (
              <span
                aria-hidden
                className="pointer-events-none absolute z-30 -translate-x-1/2 translate-y-1/2"
                style={{ left: `${dnaPoint.darkness}%`, bottom: `${dnaPoint.emotionalWeight}%` }}
              >
                <span className="block h-4 w-4 rounded-full bg-pink-500 shadow-[0_0_16px_6px_rgba(236,72,153,0.55)]" />
                <span className="absolute top-full left-1/2 -translate-x-1/2 mt-1 text-[11px] font-bold text-pink-500 whitespace-nowrap">
                  Вы здесь
                </span>
              </span>
            )}
          </div>
        </div>

        {dnaPoint ? (
          nearest.length > 0 && (
            <div className="border-t border-(--line-soft) mt-4 pt-4">
              <p className="text-sm font-semibold text-(--ink-0) mb-3">
                Ближе всего к вашему Книжному ДНК
              </p>
              <div className="flex gap-4">
                {nearest.map((book) => (
                  <div key={book.id} className="flex items-center gap-2 min-w-0">
                    <BookCover book={book} width={120} className="w-9 h-13 rounded-[3px]" />
                    <span className="text-sm text-(--ink-1) truncate">{book.title}</span>
                  </div>
                ))}
              </div>
            </div>
          )
        ) : (
          <div className="border-t border-(--line-soft) mt-4 pt-4 flex flex-wrap items-center gap-4">
            <p className="text-sm text-(--ink-1)">
              Пройдите Книжный ДНК — отметим вас на карте и покажем романы под
              ваш вкус.
            </p>
            <Link
              to="/reading-dna?tab=test"
              data-analytics="cta.topic.dna_map"
              className="inline-flex items-center gap-2 rounded-full bg-(--accent-main) text-white font-bold px-5 py-2 text-sm hover:opacity-90 transition-opacity"
            >
              <Dna size={16} aria-hidden /> Пройти тест
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}

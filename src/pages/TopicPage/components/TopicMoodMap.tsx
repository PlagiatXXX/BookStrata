// Карта настроения жанра: обложки книг на плоскости двух выбранных осей
// из Book.readingProfile (все шесть осей). Точка «Вы здесь» и ближайшие книги —
// только клиент (в HTML пререндера их нет и быть не должно), ближайшие считаются
// по всем шести осям через matchScore, а не по двум видимым.
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Dna } from "lucide-react";
import type { TopicBook, TopicMoodAxes } from "@/types/topic";
import {
  AXIS_LABELS,
  type ReadingProfile,
  type SliderAxis,
} from "@/features/book-match/domain/types";
import { matchScore } from "@/features/book-match/domain/matchScore";
import { useDnaPoint } from "../hooks/useDnaPoint";
import { BookCover } from "./BookCover";
import { TOPIC_CARD_STYLE } from "../lib/cardSurface";

const MIN_MOOD_BOOKS = 8;

const ALL_AXES: SliderAxis[] = [
  "storyFocus",
  "emotionalWeight",
  "pace",
  "darkness",
  "scope",
  "complexity",
];

/** Настроение книги → профиль для matchScore. confidence не влияет на score. */
function profileFromMood(mood: TopicMoodAxes): ReadingProfile {
  return {
    ...mood,
    confidence: {
      storyFocus: 0,
      emotionalWeight: 0,
      pace: 0,
      darkness: 0,
      scope: 0,
      complexity: 0,
    },
    source: "ai",
  };
}

type MoodBook = TopicBook & { mood: TopicMoodAxes };

interface TopicMoodMapProps {
  books: TopicBook[];
  label: string;
}

export function TopicMoodMap({ books, label }: TopicMoodMapProps) {
  const dnaPoint = useDnaPoint();
  const [xAxis, setXAxis] = useState<SliderAxis>("darkness");
  const [yAxis, setYAxis] = useState<SliderAxis>("emotionalWeight");
  const [hoveredId, setHoveredId] = useState<number | null>(null);

  const moodBooks = books.filter((b): b is MoodBook => b.mood !== null);

  const nearest = useMemo(() => {
    if (!dnaPoint) return [];
    return [...moodBooks]
      .map((book) => ({
        book,
        score: matchScore(dnaPoint, profileFromMood(book.mood)),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
  }, [dnaPoint, moodBooks]);

  // Выбор оси, занятой другой группой, меняет пару местами, а не дублирует.
  const pickAxis = (group: "x" | "y", axis: SliderAxis) => {
    if (group === "x") {
      if (axis === yAxis) setYAxis(xAxis);
      setXAxis(axis);
    } else {
      if (axis === xAxis) setXAxis(yAxis);
      setYAxis(axis);
    }
  };

  if (moodBooks.length < MIN_MOOD_BOOKS) return null;

  const xLabel = AXIS_LABELS[xAxis];
  const yLabel = AXIS_LABELS[yAxis];

  return (
    <section className="mb-12">
      <h2 className="text-xl font-bold text-(--ink-0)">Карта настроения</h2>
      <p className="text-sm text-(--ink-2) mb-6">
        Где книги жанра на плоскости «{xLabel.left} — {xLabel.right}» × «
        {yLabel.left} — {yLabel.right}». Выберите оси и наведите на обложку,
        чтобы увидеть название.
      </p>
      <div
        style={TOPIC_CARD_STYLE}
        className="rounded-xl border shadow-[0_10px_36px_rgba(0,0,0,0.35)] p-4 sm:p-6"
      >
        {(["x", "y"] as const).map((group) => (
          <div key={group} className="flex flex-wrap items-center gap-1.5 mb-2">
            <span className="text-[11px] uppercase tracking-wide text-(--ink-2) w-28">
              {group === "x" ? "Горизонтальная ось" : "Вертикальная ось"}
            </span>
            {ALL_AXES.map((axis) => {
              const active = (group === "x" ? xAxis : yAxis) === axis;
              return (
                <button
                  key={axis}
                  type="button"
                  aria-pressed={active}
                  onClick={() => pickAxis(group, axis)}
                  className={
                    active
                      ? "rounded-full bg-(--accent-main) text-white text-[11px] font-bold px-2.5 py-1"
                      : "rounded-full border border-(--line-soft) text-(--ink-1) text-[11px] px-2.5 py-1 hover:border-(--accent-main)"
                  }
                >
                  {AXIS_LABELS[axis].left} ↔ {AXIS_LABELS[axis].right}
                </button>
              );
            })}
          </div>
        ))}

        <div
          role="group"
          aria-label={`Карта настроения: ${label}`}
          className="relative w-full aspect-square sm:aspect-[16/10] mt-4"
        >
          {/* Оси */}
          <div aria-hidden className="absolute left-1/2 top-0 bottom-0 w-px bg-(--line-soft)" />
          <div aria-hidden className="absolute top-1/2 left-0 right-0 h-px bg-(--line-soft)" />
          <span aria-hidden className="absolute left-0 top-1/2 -translate-y-1/2 text-[11px] text-(--ink-2)">
            {xLabel.left}
          </span>
          <span aria-hidden className="absolute right-0 top-1/2 -translate-y-1/2 text-[11px] text-(--ink-2)">
            {xLabel.right}
          </span>
          <span aria-hidden className="absolute bottom-0 left-1/2 -translate-x-1/2 text-[11px] text-(--ink-2)">
            {yLabel.left}
          </span>
          <span aria-hidden className="absolute top-0 left-1/2 -translate-x-1/2 text-[11px] text-(--ink-2)">
            {yLabel.right}
          </span>

          {/* Точки книг */}
          <div className="absolute inset-[8%]">
            {moodBooks.map((book) => (
              <span
                key={book.id}
                data-book-point={book.id}
                className="absolute group/pt -translate-x-1/2 translate-y-1/2"
                style={{
                  left: `${book.mood[xAxis]}%`,
                  bottom: `${book.mood[yAxis]}%`,
                }}
                onMouseEnter={() => setHoveredId(book.id)}
                onMouseLeave={() => setHoveredId((id) => (id === book.id ? null : id))}
              >
                <span className="block transition-transform group-hover/pt:scale-150 group-focus-within/pt:scale-150">
                  <BookCover
                    book={book}
                    width={120}
                    className="w-7 h-10.5 sm:w-8 sm:h-12 rounded-[3px] ring-1 ring-white/20 shadow-md"
                  />
                </span>
                {hoveredId === book.id && (
                  <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1 whitespace-nowrap rounded bg-black/85 px-2 py-1 text-xs text-white z-20">
                    {book.title}
                  </span>
                )}
              </span>
            ))}

            {dnaPoint && (
              <span
                aria-hidden
                className="pointer-events-none absolute z-30 -translate-x-1/2 translate-y-1/2"
                style={{ left: `${dnaPoint[xAxis]}%`, bottom: `${dnaPoint[yAxis]}%` }}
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
              <p className="text-sm font-semibold text-(--ink-0) mb-1">
                Ближе всего к вашему Книжному ДНК
              </p>
              <p className="text-xs text-(--ink-2) mb-3">
                ближайшие по всем шести осям вашего ДНК, не только по двум на карте
              </p>
              <div className="flex flex-wrap gap-4">
                {nearest.map(({ book, score }) => (
                  <div key={book.id} className="flex items-center gap-2 min-w-0">
                    <BookCover book={book} width={120} className="w-9 h-13 rounded-[3px]" />
                    <span className="text-sm text-(--ink-1) truncate">{book.title}</span>
                    <span className="text-sm font-bold text-(--accent-main)">{score}%</span>
                  </div>
                ))}
              </div>
            </div>
          )
        ) : (
          <div className="border-t border-(--line-soft) mt-4 pt-4 flex flex-wrap items-center gap-4">
            <p className="text-sm text-(--ink-1)">
              Пройдите Книжный ДНК — отметим вас на карте по всем шести осям и
              покажем романы под ваш вкус.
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

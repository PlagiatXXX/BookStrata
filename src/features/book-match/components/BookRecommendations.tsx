// src/features/book-match/components/BookRecommendations.tsx
// Карточки рекомендаций под слайдерами Book Match.
// Рендерится только при активном mood и успешном ответе с книгами.

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMatchedBooks } from "../hooks/useMatchedBooks";
import { setShownAlternatives } from "../alternativesShown";
import { rememberBookReturnScroll } from "@/utils/bookNavigation";
import { matchLevel } from "../domain/matchLevel";
import type { MoodParams } from "@/lib/matchApi";
import type { CategoryId } from "@/data/genre-taxonomy";
import type { MatchLevel } from "../domain/types";

interface BookRecommendationsProps {
  mood: MoodParams;
  /** Slug текущей книги — исключаем из рекомендаций. */
  excludeSlug?: string;
  /** Жанровые предпочтения профиля — 7-я ось match (csv на бэке). */
  genres?: CategoryId[];
  /**
   * Показ альтернатив по таблице §5: при 75 %+ альтернативы скрыты (книга и так
   * подходит), 55–74 % — свёрнуты за кнопкой, ниже — раскрыты сразу.
   */
  mode?: "hidden" | "collapsed" | "expanded";
}

/**
 * Цвет бейджа с процентом → Tailwind класс. Берём badgeColor, а не цвет
 * индикатора: на карточках нижний диапазон остаётся красным (§5).
 */
function levelColor(color: MatchLevel["badgeColor"]): string {
  if (color === "emerald") return "text-emerald-400";
  if (color === "amber") return "text-amber-400";
  return "text-rose-400";
}

export function BookRecommendations({
  mood,
  excludeSlug,
  genres,
  mode = "expanded",
}: BookRecommendationsProps) {
  const [opened, setOpened] = useState(false);
  const hasMood = Object.values(mood).some((v) => v !== undefined);
  const { data: books, isPending, isError } = useMatchedBooks(mood, { excludeSlug, genres });

  // §8: «Похожие книги» убирают только фактически показанные альтернативы
  const cardsShown =
    mode !== "hidden" && (mode !== "collapsed" || opened) && !isPending;
  useEffect(() => {
    if (!cardsShown || !books) return;
    setShownAlternatives(books.map((book) => book.slug));
    return () => setShownAlternatives([]);
  }, [cardsShown, books]);

  // Нет настроения / ошибка — блок скрыт целиком
  if (!hasMood || isError || mode === "hidden") return null;

  // Успешный, но пустой ответ — тоже прячем (нечего показать)
  if (!isPending && (!books || books.length === 0)) return null;

  // Свёрнутые альтернативы: кнопка вместо карточек, пока читатель не попросит
  if (mode === "collapsed" && !opened) {
    return (
      <div className="mt-8 flex flex-col items-center gap-2 text-center">
        <button
          type="button"
          aria-expanded={false}
          data-analytics="book.match.alternatives"
          onClick={() => setOpened(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          Посмотреть альтернативы
        </button>
        <p className="text-xs text-white/60">
          Другие книги каталога, которые могут подойти ближе
        </p>
      </div>
    );
  }

  return (
    <div className="mt-10">
      <div className="mb-4 text-center">
        <h3 className="bp-display text-white tracking-[0.2em] uppercase text-sm md:text-base mb-1">
          Идеально под ваше настроение
        </h3>
        <p className="text-xs text-white/70">Книги каталога с самым высоким совпадением по вашему Книжному ДНК</p>
      </div>

      {isPending ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              data-testid="rec-skeleton"
              className="h-24 rounded-xl border border-white/10 bg-white/5 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {books!.map((book) => {
            const level = matchLevel(book.score);
            return (
              <Link
                key={book.id}
                to={`/books/${book.slug}`}
                className="group flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3 transition-colors duration-200 hover:border-white/25 hover:bg-white/10"
                onClick={rememberBookReturnScroll}
              >
                <img
                  src={book.coverImageUrl}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  className="h-[72px] w-12 shrink-0 rounded-md object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white transition-colors group-hover:text-(--bp-primary)">
                    {book.title}
                  </p>
                  <p className="truncate text-xs text-white/70">{book.author}</p>
                  <span
                    className={`mt-1 block text-lg font-bold tabular-nums ${levelColor(level.badgeColor)}`}
                  >
                    {book.score}%
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

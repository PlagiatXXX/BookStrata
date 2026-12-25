import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMatchedBooks } from "@/features/book-match/hooks/useMatchedBooks";
import { setShownAlternatives } from "@/features/book-match/alternativesShown";
import { matchLevel } from "@/features/book-match/domain/matchLevel";
import { rememberBookReturnScroll } from "@/utils/bookNavigation";
import type { MoodParams } from "@/lib/matchApi";
import type { CategoryId } from "@/data/genre-taxonomy";
import { ComicSectionTitle } from "../ui/ComicPrimitives";

interface ComicBookRecommendationsProps {
  mood: MoodParams;
  excludeSlug?: string;
  genres?: CategoryId[];
  /** Показ альтернатив по таблице §5 — то же правило, что в варианте A. */
  mode?: "hidden" | "collapsed" | "expanded";
}

function badgeTone(color: "emerald" | "amber" | "rose"): string {
  if (color === "emerald") {
    return "bg-(--bpc-green) text-white";
  }
  if (color === "amber") {
    return "bg-(--bpc-yellow) text-(--bpc-grape)";
  }
  return "bg-(--bpc-magenta) text-white";
}

function matchHint(score: number): string {
  if (score >= 85) {
    return "максимальное попадание по вашим осям настроения и ритма чтения.";
  }
  if (score >= 70) {
    return "близкий эмоциональный вектор и комфортный порог входа.";
  }
  return "интересное пересечение по ключевым параметрам вашего ДНК.";
}

export function ComicBookRecommendations({
  mood,
  excludeSlug,
  genres,
  mode = "expanded",
}: ComicBookRecommendationsProps) {
  const [opened, setOpened] = useState(false);
  const hasMood = Object.values(mood).some((v) => v !== undefined);
  const { data: books, isPending, isError } = useMatchedBooks(mood, {
    excludeSlug,
    genres,
  });

  // §8: «Похожие книги» убирают только фактически показанные альтернативы
  const cardsShown =
    mode !== "hidden" && (mode !== "collapsed" || opened) && !isPending;
  useEffect(() => {
    if (!cardsShown || !books) return;
    setShownAlternatives(books.map((book) => book.slug));
    return () => setShownAlternatives([]);
  }, [cardsShown, books]);

  if (!hasMood || isError || mode === "hidden") return null;
  if (!isPending && (!books || books.length === 0)) return null;

  // Свёрнутые альтернативы: кнопка вместо карточек, пока читатель не попросит
  if (mode === "collapsed" && !opened) {
    return (
      <div className="mt-8 flex flex-col items-center gap-3 text-center">
        <button
          type="button"
          aria-expanded={false}
          data-analytics="book.match.alternatives"
          onClick={() => setOpened(true)}
          className="bpc-btn bpc-font-comic bpc-btn--mini"
        >
          Посмотреть альтернативы
        </button>
        <p className="bpc-font-body text-sm text-(--bpc-body)">
          Другие книги каталога, которые могут подойти ближе
        </p>
      </div>
    );
  }

  return (
    <div className="mt-10">
      <ComicSectionTitle
        title="Идеально под настроение"
        sub="Книги каталога с самым высоким совпадением по вашему ДНК-запросу сейчас"
      />

      {isPending ? (
        <div
          data-loading
          className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2"
          aria-hidden="true"
        >
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              data-testid="rec-skeleton"
              className="bpc-panel bpc-panel--yellow h-40 animate-pulse !bg-white/5"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
          {books!.map((book) => {
            const level = matchLevel(book.score);
            return (
              <Link
                key={book.id}
                to={`/books/${book.slug}`}
                onClick={rememberBookReturnScroll}
                className="group bpc-panel bpc-panel--yellow bpc-tilt-nth bpc-panel-hover !p-4 sm:!p-5 flex items-start gap-4 no-underline"
              >
                {/* Мини-обложка в комикс-рамке + наклонный стикер с % */}
                <div className="relative shrink-0 w-[72px] sm:w-[80px]">
                  <span
                    className={`absolute -left-2.5 top-3 z-10 border-2 border-white px-2 py-0.5 bpc-font-comic text-xs shadow-[3px_3px_0_rgba(0,0,0,0.45)] -rotate-6 ${badgeTone(level.badgeColor)}`}
                  >
                    {book.score}%
                  </span>

                  <div className="aspect-2/3 border-[3px] border-white bg-(--bpc-grape) shadow-[5px_5px_0_var(--bpc-magenta)] overflow-hidden">
                    {book.coverImageUrl ? (
                      <img
                        src={book.coverImageUrl}
                        alt=""
                        aria-hidden="true"
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center p-1.5 text-center">
                        <span className="text-[10px] font-bold text-(--bpc-body) line-clamp-3">
                          {book.title}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Правая часть карточки: название, автор, почему совпадает */}
                <div className="min-w-0 flex-1">
                  <h3 className="bpc-font-comic text-xs sm:text-[13.5px] text-white group-hover:text-(--bpc-yellow) transition-colors leading-snug line-clamp-2">
                    {book.title}
                  </h3>
                  {book.author && (
                    <p className="text-xs text-(--bpc-muted) mt-1 truncate">
                      {book.author}
                    </p>
                  )}

                  <div className="border-t border-dashed border-white/25 my-2.5" />

                  <p className="text-[12px] leading-relaxed text-(--bpc-body)">
                    <strong className="text-(--bpc-yellow)">
                      Почему совпадает:
                    </strong>{" "}
                    {matchHint(book.score)}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

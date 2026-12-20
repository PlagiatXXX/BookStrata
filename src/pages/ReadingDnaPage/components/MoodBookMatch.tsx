import { useContext, useRef } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, ArrowRight } from "lucide-react";
import { getMatchedBooks, matchedBooksKey, type MatchedBook } from "@/lib/matchApi";
import { BookshelfContext, type BookshelfContextType } from "@/contexts/bookshelf.context";
import { proxyImageUrl } from "@/utils/imageProxy";
import { flyToShelf } from "@/lib/flyToShelf";
import { AXIS_LABELS } from "@/features/book-match/domain/types";
import type { DnaAxesData } from "@/lib/readingDnaApi";
import type { DnaTheme } from "../ReadingDnaPage";
import { MOOD_PRESETS, applyMoodPreset, type MoodPresetId } from "../domain/moodPresets";

export interface MoodBookMatchProps {
  axes: DnaAxesData;
  preset: MoodPresetId;
  excludeBookIds?: number[];
  theme: DnaTheme;
  adjustmentNote?: string;
}

type AxisKey = keyof Pick<
  DnaAxesData,
  "storyFocus" | "emotionalWeight" | "pace" | "darkness" | "scope" | "complexity"
>;

const AXES_ORDER: AxisKey[] = [
  "storyFocus",
  "emotionalWeight",
  "pace",
  "darkness",
  "scope",
  "complexity",
];

const AXIS_HIGH_LABEL: Record<AxisKey, string> = {
  storyFocus: AXIS_LABELS.storyFocus.right,
  emotionalWeight: AXIS_LABELS.emotionalWeight.right,
  pace: AXIS_LABELS.pace.right,
  darkness: "Тьма",
  scope: "Эпика",
  complexity: AXIS_LABELS.complexity.right,
};

const AXIS_LOW_LABEL: Record<AxisKey, string> = {
  storyFocus: AXIS_LABELS.storyFocus.left,
  emotionalWeight: AXIS_LABELS.emotionalWeight.left,
  pace: AXIS_LABELS.pace.left,
  darkness: "Свет",
  scope: AXIS_LABELS.scope.left,
  complexity: AXIS_LABELS.complexity.left,
};

function subtitleFromAxes(axes: DnaAxesData): string {
  const top = [...AXES_ORDER]
    .sort((a, b) => axes[b] - axes[a])
    .slice(0, 2);
  return top
    .map((axis) => (axes[axis] >= 60 ? AXIS_HIGH_LABEL[axis] : AXIS_LOW_LABEL[axis]))
    .join(" · ");
}

interface MatchRowProps {
  book: MatchedBook;
  axes: DnaAxesData;
  isDark: boolean;
  isOnShelf: boolean;
  isLoadingShelf: boolean;
  bookshelf: BookshelfContextType | null | undefined;
}

function MatchRow({
  book,
  axes,
  isDark,
  isOnShelf,
  isLoadingShelf,
  bookshelf,
}: MatchRowProps) {
  const coverRef = useRef<HTMLDivElement>(null);
  const bookKey = String(book.id);
  const subtitle = subtitleFromAxes(axes);

  const handleAdd = () => {
    if (!bookshelf) return;
    bookshelf.toggleStatus(
      bookKey,
      "want_to_read",
      {
        title: book.title,
        author: book.author ?? undefined,
        coverImageUrl: book.coverImageUrl ?? undefined,
        slug: book.slug,
      },
      { source: "reading_dna" },
    );
    flyToShelf(coverRef.current);
  };

  return (
    <div
      className={`flex items-center justify-between gap-3 sm:gap-4 p-3 sm:p-4 rounded-xl border transition-colors ${
        isDark
          ? "bg-[#211A14] border-[rgba(201,163,91,0.3)]"
          : "bg-[#fbf8f2] border-[rgba(59,110,168,0.28)]"
      }`}
    >
      <Link to={`/books/${book.slug}`} className="group flex items-center gap-3 sm:gap-4 min-w-0">
        <div
          ref={coverRef}
          className={`w-16 h-24 shrink-0 rounded-md overflow-hidden border flex items-center justify-center ${
            isDark
              ? "border-[rgba(201,163,91,0.3)] bg-black/20"
              : "border-[rgba(59,110,168,0.28)] bg-black/5"
          }`}
        >
          {book.coverImageUrl ? (
            <img
              src={proxyImageUrl(book.coverImageUrl, 200)}
              alt={book.title}
              loading="lazy"
              className="w-full h-full object-cover"
            />
          ) : (
            <BookOpen size={20} className="opacity-40" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <span className="inline-flex self-start items-center px-2 py-0.5 rounded-full text-[12px] leading-4 font-semibold tracking-[0.6px] tabular-nums bg-[#3E8E63] text-[#161616]">
            {book.score}% совпадение
          </span>
          <h3
            className={`mt-1 text-base leading-6 font-semibold line-clamp-2 group-hover:underline ${
              isDark ? "text-[#EEE0D6]" : "text-[#2e2a24]"
            }`}
          >
            {book.title}
          </h3>
          <p
            className={`mt-0.5 text-[13px] leading-[18px] truncate ${
              isDark ? "text-[#D1C5B3]" : "text-[#6f6553]"
            }`}
          >
            {[book.author, subtitle].filter(Boolean).join(" · ")}
          </p>
        </div>
      </Link>

      {bookshelf && (
        <button
          type="button"
          disabled={isOnShelf || isLoadingShelf}
          onClick={handleAdd}
          className={`shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold border transition-colors cursor-pointer disabled:cursor-default ${
            isOnShelf
              ? isDark
                ? "border-[#3E8E63]/50 bg-[#3E8E63]/20 text-[#EEE0D6]"
                : "border-[#2f7a52]/50 bg-[#2f7a52]/10 text-[#2f7a52]"
              : isDark
                ? "border-[rgba(201,163,91,0.3)] bg-[#302922] text-[#EEE0D6] hover:border-[#F2CA7B]"
                : "border-[rgba(59,110,168,0.28)] bg-white text-[#2e2a24] hover:border-[#8a5717]"
          }`}
        >
          {isOnShelf ? "✓ На полке" : "+ На полку"}
        </button>
      )}
    </div>
  );
}

/**
 * Book Match с настроением: запрашивает топ-3 книги по осям ДНК
 * с применённым пресетом настроения и позволяет сразу добавить книгу на полку
 * с «полётом» обложки к кнопке «Полка» в шапке.
 */
export function MoodBookMatch({
  axes,
  preset,
  excludeBookIds,
  theme,
  adjustmentNote,
}: MoodBookMatchProps) {
  const isDark = theme === "dark";
  const bookshelf = useContext(BookshelfContext);
  const presetLabel = MOOD_PRESETS.find((p) => p.id === preset)?.label;

  const moodParams = applyMoodPreset(axes, preset);

  const { data: matchedBooks, isLoading } = useQuery({
    queryKey: matchedBooksKey(moodParams, 3, undefined, undefined, excludeBookIds),
    queryFn: () => getMatchedBooks(moodParams, 3, undefined, undefined, excludeBookIds),
    staleTime: 5 * 60 * 1000,
  });

  return (
    <section
      className={`p-4 sm:p-6 rounded-2xl border flex flex-col gap-4 ${
        isDark
          ? "bg-[#251E18] border-[rgba(201,163,91,0.3)] text-[#EEE0D6]"
          : "bg-[#fffdf7] border-[rgba(59,110,168,0.28)] text-[#2e2a24]"
      }`}
    >
      <header className="flex items-center justify-between">
        <div>
          <span
            className={`block text-xs leading-4 font-semibold uppercase tracking-[0.6px] ${
              isDark ? "text-[#F2CA7B]" : "text-[#8a5717]"
            }`}
          >
            Book Match · Режим: {presetLabel}
          </span>
          <h2 className="font-serif text-2xl sm:text-[30px] sm:leading-9 font-bold mt-1">
            3 книги под ваше настроение
          </h2>
          {adjustmentNote && (
            <p
              className={`text-xs leading-4 mt-1 ${
                isDark ? "text-[#D1C5B3]" : "text-[#6f6553]"
              }`}
            >
              {adjustmentNote}
            </p>
          )}
        </div>
      </header>

      {isLoading ? (
        <div data-loading className="flex flex-col gap-3 sm:gap-4">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className={`h-24 rounded-xl animate-pulse ${isDark ? "bg-white/10" : "bg-black/5"}`}
            />
          ))}
        </div>
      ) : matchedBooks && matchedBooks.length > 0 ? (
        <div className="flex flex-col gap-3 sm:gap-4">
          {matchedBooks.map((book) => {
            const bookKey = String(book.id);
            const shelfStatus =
              bookshelf?.shelf[bookKey] ??
              (book.slug ? bookshelf?.slugShelf[book.slug] : undefined) ??
              null;
            return (
              <MatchRow
                key={book.id}
                book={book}
                axes={axes}
                isDark={isDark}
                isOnShelf={shelfStatus !== null}
                isLoadingShelf={bookshelf?.isLoading ?? false}
                bookshelf={bookshelf}
              />
            );
          })}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 text-xs opacity-75">
          <span>Откройте каталог, чтобы подобрать книги по настроению и жанрам.</span>
          <Link
            to="/what-to-read"
            className="inline-flex items-center gap-1 font-semibold underline shrink-0"
          >
            <span>Что почитать</span>
            <ArrowRight size={12} />
          </Link>
        </div>
      )}
    </section>
  );
}

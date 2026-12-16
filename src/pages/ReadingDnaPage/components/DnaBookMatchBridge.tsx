import { useContext } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Sparkles, BookOpen, ArrowRight, Plus, Check } from "lucide-react";
import { getMatchedBooks, matchedBooksKey } from "@/lib/matchApi";
import { BookshelfContext } from "@/contexts/bookshelf.context";
import { SHELF_STATUS_LABELS } from "@/lib/shelfStatusMeta";
import { proxyImageUrl } from "@/utils/imageProxy";
import type { DnaAxesData } from "@/lib/readingDnaApi";
import type { DnaTheme } from "../ReadingDnaPage";

interface DnaBookMatchBridgeProps {
  axes: DnaAxesData;
  excludeBookIds?: number[];
  theme: DnaTheme;
  onOpenBukstrazh: () => void;
  adjustmentNote?: string;
}

/**
 * Мост из Reading DNA в каталог книг (Book Match), на Полку и в Букстража.
 * Запрашивает топ-3 книги из каталога с максимальным совпадением по 6 осям билета,
 * исключая уже указанные священные книги и книгу-криптонит.
 */
export function DnaBookMatchBridge({
  axes,
  excludeBookIds,
  theme,
  onOpenBukstrazh,
  adjustmentNote,
}: DnaBookMatchBridgeProps) {
  const isDark = theme === "dark";
  const bookshelf = useContext(BookshelfContext);

  const moodParams = {
    storyFocus: axes.storyFocus,
    emotionalWeight: axes.emotionalWeight,
    pace: axes.pace,
    darkness: axes.darkness,
    scope: axes.scope,
    complexity: axes.complexity,
  };

  const { data: matchedBooks, isLoading } = useQuery({
    queryKey: matchedBooksKey(moodParams, 3, undefined, undefined, excludeBookIds),
    queryFn: () => getMatchedBooks(moodParams, 3, undefined, undefined, excludeBookIds),
    staleTime: 5 * 60 * 1000,
  });

  return (
    <div
      className={`p-3.5 sm:p-5 rounded-xl border space-y-3.5 ${
        isDark
          ? "bg-[#2b1d14]/70 border-[rgba(201,163,91,0.3)] text-[#efe3cc]"
          : "bg-white/85 border-[rgba(59,110,168,0.28)] text-[#2e2a24]"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[11px] sm:text-xs uppercase font-mono tracking-wider opacity-60">
            Book Match · По твоему ДНК
          </div>
          <h3 className="text-sm sm:text-base font-bold mt-0.5">
            3 книги с максимальным совпадением
          </h3>
          {adjustmentNote && (
            <p className="text-[11px] sm:text-xs opacity-60 mt-0.5">{adjustmentNote}</p>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenBukstrazh}
          className={`px-3.5 py-2 rounded-lg text-xs font-bold text-white shadow-sm transition-all cursor-pointer inline-flex items-center gap-1.5 ${
            isDark
              ? "bg-[#8a2433] hover:bg-[#a32b3d]"
              : "bg-[#b3412f] hover:bg-[#c94935]"
          }`}
        >
          <Sparkles size={13} />
          <span>Обсудить ДНК с Букстражем</span>
        </button>
      </div>

      {isLoading ? (
        <div data-loading className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-24 rounded-lg bg-current/10 animate-pulse"
            />
          ))}
        </div>
      ) : matchedBooks && matchedBooks.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {matchedBooks.map((book) => {
            const bookKey = String(book.id);
            const shelfStatus =
              bookshelf?.shelf[bookKey] ??
              (book.slug ? bookshelf?.slugShelf[book.slug] : undefined) ??
              null;
            const isOnShelf = shelfStatus !== null;

            return (
              <div
                key={book.id}
                className={`flex flex-col justify-between gap-2.5 p-2.5 rounded-lg border transition-all ${
                  isDark
                    ? "bg-[#1e130c]/70 border-[rgba(201,163,91,0.22)] hover:border-[rgba(201,163,91,0.55)]"
                    : "bg-[#fbf8f2] border-[rgba(59,110,168,0.22)] hover:border-[rgba(59,110,168,0.55)]"
                }`}
              >
                <Link
                  to={`/books/${book.slug}`}
                  className="group flex items-center gap-3 min-w-0"
                >
                  <div className="w-12 h-18 shrink-0 rounded-md overflow-hidden bg-black/20 flex items-center justify-center">
                    {book.coverImageUrl ? (
                      <img
                        src={proxyImageUrl(book.coverImageUrl, 200)}
                        alt={book.title}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <BookOpen size={18} className="opacity-40" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span
                      className={`inline-block text-[10px] font-mono font-bold px-1.5 py-0.5 rounded mb-1 ${
                        isDark
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-[#b3412f]/10 text-[#b3412f]"
                      }`}
                    >
                      {book.score}% совпадение
                    </span>
                    <div className="text-xs font-bold leading-snug line-clamp-2 group-hover:underline">
                      {book.title}
                    </div>
                    {book.author && (
                      <div className="text-[11px] opacity-65 truncate mt-0.5">
                        {book.author}
                      </div>
                    )}
                  </div>
                </Link>

                {bookshelf && (
                  <button
                    type="button"
                    disabled={isOnShelf || bookshelf.isLoading}
                    onClick={() =>
                      bookshelf.toggleStatus(bookKey, "want_to_read", {
                        title: book.title,
                        author: book.author ?? undefined,
                        coverImageUrl: book.coverImageUrl ?? undefined,
                        slug: book.slug,
                      }, { source: "reading_dna" })
                    }
                    className={`w-full inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-semibold border transition-colors cursor-pointer ${
                      isOnShelf
                        ? isDark
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                          : "border-emerald-600/40 bg-emerald-500/10 text-emerald-800"
                        : isDark
                          ? "border-[rgba(201,163,91,0.3)] bg-black/25 text-[#efe3cc] hover:bg-[rgba(201,163,91,0.15)]"
                          : "border-[rgba(59,110,168,0.28)] bg-white/80 text-[#2e2a24] hover:bg-[#3b6ea8]/10"
                    }`}
                  >
                    {isOnShelf ? (
                      <>
                        <Check size={12} />
                        <span>На полке — {SHELF_STATUS_LABELS[shelfStatus]}</span>
                      </>
                    ) : (
                      <>
                        <Plus size={12} />
                        <span>+ На полку</span>
                      </>
                    )}
                  </button>
                )}
              </div>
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
    </div>
  );
}

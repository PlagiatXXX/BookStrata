import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuthContext";
import {
  useBookRatings,
  useMyBookRating,
  useRateBook,
} from "@/hooks/useBookRating";
import { Icon } from "@/components/Icon";
import { pluralize } from "@/lib/plural";
import type { ExternalRatingSummary } from "@/lib/bookApi";
import { ComicButton, ComicPanel } from "../ui/ComicPrimitives";

interface ComicRatingPanelProps {
  bookId: number;
  /** Внешний рейтинг площадок (§3.3); null/undefined — строку не показываем */
  externalRating?: ExternalRatingSummary | null;
}

const LS_PREFIX = "book-rating:";

function readLocalRating(bookId: number): number | null {
  try {
    const raw = localStorage.getItem(`${LS_PREFIX}${bookId}`);
    const value = raw === null ? null : Number(raw);
    return value !== null && Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

export function ComicRatingPanel({
  bookId,
  externalRating = null,
}: ComicRatingPanelProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const isAuthed = Boolean(user);

  const ratingsQuery = useBookRatings(bookId);
  const myQuery = useMyBookRating(bookId, isAuthed);
  const rateMutation = useRateBook(bookId);

  const myValue = myQuery.data?.ratings?.overall ?? null;
  const localValue = readLocalRating(bookId);

  // Слайдер стартует с 5,0 (позиция не считается оценкой) — §4.3
  const [value, setValue] = useState<number>(() => localValue ?? 5);

  const [prevMyValue, setPrevMyValue] = useState(myValue);
  if (myValue !== null && myValue !== prevMyValue) {
    setPrevMyValue(myValue);
    setValue(myValue);
  }

  const average = ratingsQuery.data?.overall ?? null;
  const votes = ratingsQuery.data?.count ?? 0;
  const hasVoted = isAuthed && (myValue !== null || localValue !== null);
  // Каталожная Book.rating в расчёт не входит (§3): пока читатели
  // не голосовали — честное «Пока нет оценок».
  const displayRating = average !== null && votes > 0 ? average : null;
  const hasVotes = displayRating !== null;

  const handleSubmit = () => {
    if (!isAuthed) {
      navigate(`/auth?redirect=${encodeURIComponent(location.pathname)}`);
      return;
    }
    try {
      localStorage.setItem(`${LS_PREFIX}${bookId}`, String(value));
    } catch {
      // localStorage недоступен — оценка всё равно уйдёт в БД
    }
    rateMutation.mutate(value);
  };

  const pct = Math.min(Math.max((value / 10) * 100, 0), 100);

  return (
    <ComicPanel accent="magenta" hoverable={false} className="!p-4 space-y-3.5">
      {/* Внешний рейтинг площадок — над рейтингом сообщества (§3.3) */}
      {externalRating && (
        <details className="pb-3 border-b-2 border-dashed border-white/20">
          <summary className="flex items-center justify-between gap-2 cursor-pointer list-none">
            <span className="bpc-font-comic text-[10px] text-(--bpc-muted)">
              Внешний рейтинг
            </span>
            <Icon
              name="expand_more"
              className="text-base text-(--bpc-muted)"
            />
          </summary>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5">
            <strong className="bpc-font-comic text-xl text-white leading-none">
              {externalRating.value.toFixed(1)}
            </strong>
            <span className="bpc-font-comic text-[10px] text-(--bpc-faint)">
              /10
            </span>
            <span aria-hidden="true" className="text-[10px] text-(--bpc-faint)">
              ·
            </span>
            <span className="text-[10px] text-(--bpc-muted)">
              {externalRating.votes}{" "}
              {pluralize(externalRating.votes, ["оценка", "оценки", "оценок"])}
            </span>
          </div>
          <ul className="mt-2 space-y-1">
            {externalRating.platforms.map((platform) => (
              <li
                key={platform.key}
                className="flex items-baseline justify-between gap-2 text-[10.5px] text-(--bpc-muted)"
              >
                <span>{platform.label}</span>
                <span>
                  {platform.score} / {platform.scale} · {platform.votes}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {/* Единый рейтинг книги (без дубля в правой колонке) */}
      {!hasVotes && (
        <div className="pb-3 border-b-2 border-dashed border-white/20">
          <span className="bpc-font-comic block text-[10px] text-(--bpc-muted)">
            Рейтинг BookStrata
          </span>
          <span className="bpc-font-comic text-sm text-white">
            Пока нет оценок
          </span>
        </div>
      )}
      {displayRating !== null && displayRating !== undefined && (
        <div className="flex items-center justify-between gap-2 pb-3 border-b-2 border-dashed border-white/20">
          <div>
            <span className="bpc-font-comic block text-[10px] text-(--bpc-muted)">
              Рейтинг
            </span>
            <ComicStars rating={displayRating} />
            {average !== null && votes > 0 && (
              <span className="block text-[11px] text-(--bpc-faint) mt-0.5">
                {votes} {pluralize(votes, ["голос", "голоса", "голосов"])}
              </span>
            )}
          </div>
          <div className="text-right leading-none">
            <strong className="bpc-font-comic bpc-shadow-sm text-2xl sm:text-[26px] text-(--bpc-yellow)">
              {displayRating.toFixed(1)}
            </strong>
            <span className="bpc-font-comic text-[11px] text-(--bpc-faint) ml-0.5">
              /10
            </span>
          </div>
        </div>
      )}

      {/* Слайдер оценки читателя */}
      <div>
        <div className="flex items-baseline justify-between gap-2 mb-2">
          <span className="bpc-font-comic text-[10px] text-(--bpc-muted)">
            {hasVoted ? "Ваша оценка" : "Оценить книгу"}
          </span>
          <span className="bpc-font-comic text-lg text-white leading-none">
            {value.toFixed(1)}
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={10}
          step={0.1}
          value={value}
          onChange={(e) => setValue(Number(e.target.value))}
          aria-label="Оценка книги от 0 до 10"
          className="bpc-range w-full"
          style={{
            background: `linear-gradient(to right, var(--bpc-yellow) 0%, var(--bpc-yellow) ${pct}%, rgba(255,255,255,0.14) ${pct}%, rgba(255,255,255,0.14) 100%)`,
          }}
        />
      </div>

      <ComicButton
        variant={isAuthed ? "primary" : "ghost"}
        onClick={handleSubmit}
        disabled={rateMutation.isPending}
        aria-disabled={!isAuthed}
        className="w-full py-2.5! px-3! text-[11px]! disabled:opacity-60"
      >
        {!isAuthed && <Icon name="lock" className="text-sm" />}
        {rateMutation.isPending
          ? "Сохраняем..."
          : isAuthed
            ? hasVoted
              ? "Изменить оценку"
              : "Поставить оценку"
            : "Сначала войти"}
      </ComicButton>
    </ComicPanel>
  );
}

function ComicStars({ rating }: { rating: number }) {
  const filled = Math.round(Math.min(Math.max(rating / 2, 0), 5));
  return (
    <div
      role="img"
      aria-label={`Рейтинг ${rating.toFixed(1)} из 10`}
      className="text-(--bpc-yellow) text-xs tracking-[2px] mt-0.5 select-none"
    >
      <span aria-hidden="true">
        {"★".repeat(filled)}
        {"☆".repeat(5 - filled)}
      </span>
    </div>
  );
}

// src/pages/BookPage/BookRatingPanel.tsx
// «Оценить книгу»: слайдер 0–10 (шаг 0.1), дефолт — редакционная оценка,
// одна оценка на пользователя (upsert), память в localStorage, среднее читателей.
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuthContext";
import { useBookRatings, useMyBookRating, useRateBook } from "@/hooks/useBookRating";
import { Icon } from "@/components/Icon";

interface BookRatingPanelProps {
  bookId: number;
  /** Рейтинг каталога (редакционный) — стартовое значение слайдера */
  defaultRating: number | null;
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

export function BookRatingPanel({ bookId, defaultRating }: BookRatingPanelProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const isAuthed = Boolean(user);

  const ratingsQuery = useBookRatings(bookId);
  const myQuery = useMyBookRating(bookId, isAuthed);
  const rateMutation = useRateBook(bookId);

  const myValue = myQuery.data?.ratings?.overall ?? null;
  const localValue = readLocalRating(bookId);

  // Стартовое значение: моя оценка из БД > localStorage > редакционная > 5
  const [value, setValue] = useState<number>(() => localValue ?? defaultRating ?? 5);

  // Когда подгрузилась моя оценка из БД — она приоритетнее localStorage.
  // Паттерн «adjust state during render» (react.dev/learn/you-might-not-need-an-effect)
  // вместо useEffect: без каскадных ре-рендеров.
  const [prevMyValue, setPrevMyValue] = useState(myValue);
  if (myValue !== null && myValue !== prevMyValue) {
    setPrevMyValue(myValue);
    setValue(myValue);
  }

  const average = ratingsQuery.data?.overall ?? null;
  const votes = ratingsQuery.data?.count ?? 0;
  const hasVoted = isAuthed && (myValue !== null || localValue !== null);

  const handleSubmit = () => {
    if (!isAuthed) {
      // Вернуть на ту же страницу после входа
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

  return (
    <div className="flex flex-col gap-3">
      <h3 className="bp-font-label text-[12px] font-bold uppercase tracking-[0.04em] text-(--bp-on-surface-variant)">
        Оценить книгу
      </h3>

      <div className="flex items-baseline justify-between">
        <span className="bp-font-body text-[13px] leading-[18px] text-(--bp-on-surface-variant)">
          Ваша оценка
        </span>
        <span className="bp-font-mono text-[20px] font-bold leading-7 text-(--bp-primary)">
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
        className="w-full accent-(--bp-primary) cursor-pointer"
      />

      <button
        type="button"
        onClick={handleSubmit}
        disabled={rateMutation.isPending}
        aria-disabled={!isAuthed}
        className={`flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-[12px] px-4 bp-font-label text-[14px] font-bold leading-5 transition-colors ${
          isAuthed
            ? "bg-(--bp-surface-container-high)/85 text-(--bp-on-surface) border border-(--bp-outline-variant)/60 hover:border-(--bp-primary)"
            : "border border-(--bp-outline-variant)/60 bg-(--bp-surface-container-low) text-(--bp-on-surface-variant)/60 cursor-not-allowed"
        }`}
      >
        {!isAuthed && <Icon name="lock" className="text-sm" />}
        {rateMutation.isPending
          ? "Сохраняем..."
          : isAuthed
            ? hasVoted
              ? "Изменить оценку"
              : "Поставить оценку"
            : "Сначала войти"}
      </button>

      {average !== null && votes > 0 && (
        <p className="text-center bp-font-body text-[12px] leading-4 text-(--bp-on-surface-variant) tabular-nums">
          Средняя оценка:{" "}
          <strong className="text-(--bp-on-surface)">{average.toFixed(1)}</strong>
          <span>
            {" "}· {votes} {votes === 1 ? "голос" : votes < 5 ? "голоса" : "голосов"}
          </span>
        </p>
      )}
    </div>
  );
}
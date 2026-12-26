// src/pages/BookPage/BookRatingPanel.tsx
// «Рейтинг BookStrata» (спецификация §3): средний балл только по оценкам
// читателей, «Пока нет оценок» при нуле, своя оценка — прочерк до голосования.
// Слайдер стоит на 5,0 и не считается оценкой, пока его не сдвинули; после
// сохранения он скрывается, показываются число и «Изменить оценку».
// Гость видит балл и приглашение войти — без слайдера.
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

interface BookRatingPanelProps {
  bookId: number;
  /** Внешний рейтинг площадок (§3.3); null/undefined — строку не показываем */
  externalRating?: ExternalRatingSummary | null;
}

/** Позиция слайдера по умолчанию (не оценка — пока не сдвинули) */
const SLIDER_START = 5;

export function BookRatingPanel({
  bookId,
  externalRating = null,
}: BookRatingPanelProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const isAuthed = Boolean(user);

  const ratingsQuery = useBookRatings(bookId);
  const myQuery = useMyBookRating(bookId, isAuthed);
  const rateMutation = useRateBook(bookId);

  const myValue = myQuery.data?.ratings?.overall ?? null;
  const [value, setValue] = useState<number>(myValue ?? SLIDER_START);
  /** Пользователь двигал слайдер — только тогда позиция считается оценкой */
  const [touched, setTouched] = useState(myValue !== null);
  /** После сохранения слайдер скрыт; «Изменить оценку» возвращает его */
  const [editing, setEditing] = useState(false);
  /** Оценка отправлена в этом сеансе — до перезапроса показываем число, не прочерк */
  const [justSaved, setJustSaved] = useState<number | null>(null);

  // Когда подгрузилась моя оценка из БД — она приоритетнее локальной позиции.
  // Паттерн «adjust state during render» вместо useEffect: без каскадных ре-рендеров.
  const [prevMyValue, setPrevMyValue] = useState(myValue);
  if (myValue !== null && myValue !== prevMyValue) {
    setPrevMyValue(myValue);
    setValue(myValue);
    setTouched(true);
    setEditing(false);
  }

  const average = ratingsQuery.data?.overall ?? null;
  const votes = ratingsQuery.data?.count ?? 0;
  const hasVoted = myValue !== null || justSaved !== null;
  const showSlider = isAuthed && (!hasVoted || editing);
  // До голосования — прочерк; после — своё число
  const myDisplay = myValue ?? justSaved ?? (touched ? value : null);

  const handleSubmit = () => {
    if (!isAuthed) return;
    setJustSaved(value);
    setEditing(false);
    rateMutation.mutate(value, {
      onSuccess: () => setJustSaved(value),
      onError: () => setJustSaved(null),
    });
  };

  const votesLabel = `${votes} ${pluralize(votes, ["оценка", "оценки", "оценок"])}`;

  return (
    <div className="flex flex-col gap-3">
      {/* Внешний рейтинг — над рейтингом сообщества, отдельные подпись и число оценок (§3.3) */}
      {externalRating && <ExternalRatingRow summary={externalRating} />}

      <div className="flex items-baseline justify-between gap-2">
        <h3 className="bp-font-label text-[12px] font-bold uppercase tracking-[0.04em] text-(--bp-on-surface-variant)">
          Рейтинг BookStrata
        </h3>
        {votes > 0 && average !== null && (
          <span className="bp-font-body text-[12px] leading-4 text-(--bp-on-surface-variant) tabular-nums">
            {votesLabel}
          </span>
        )}
      </div>

      {votes > 0 && average !== null ? (
        <div className="flex items-baseline gap-1">
          <span className="bp-font-mono text-[28px] font-bold leading-8 tracking-[-0.5px] text-(--bp-primary) tabular-nums">
            {average.toFixed(1)}
          </span>
          <span className="bp-font-body text-[13px] text-(--bp-on-surface-variant)">
            из 10
          </span>
        </div>
      ) : (
        <div className="flex flex-col gap-0.5">
          <span className="bp-font-body text-[15px] font-semibold leading-5 text-(--bp-on-surface)">
            Пока нет оценок
          </span>
          <span className="bp-font-body text-[12px] leading-4 text-(--bp-on-surface-variant)">
            Станьте первым, кто оценит книгу
          </span>
        </div>
      )}

      {isAuthed ? (
        <>
          <div className="flex items-baseline justify-between">
            <span className="bp-font-body text-[13px] leading-[18px] text-(--bp-on-surface-variant)">
              Ваша оценка
            </span>
            <span
              className={`bp-font-mono text-[20px] font-bold leading-7 tabular-nums ${
                myDisplay === null
                  ? "text-(--bp-on-surface-variant)"
                  : "text-(--bp-primary)"
              }`}
              aria-label={
                myDisplay === null
                  ? "Вы ещё не поставили оценку"
                  : `Ваша оценка ${myDisplay.toFixed(1)} из 10`
              }
            >
              {myDisplay === null ? "—" : myDisplay.toFixed(1)}
            </span>
          </div>

          {showSlider && (
            <input
              type="range"
              min={0}
              max={10}
              step={0.1}
              value={value}
              onChange={(e) => {
                setValue(Number(e.target.value));
                setTouched(true);
              }}
              aria-label="Оценка книги от 0 до 10"
              className="w-full accent-(--bp-primary) cursor-pointer"
            />
          )}

          <button
            type="button"
            onClick={() => {
              if (hasVoted && !editing) {
                setEditing(true);
                return;
              }
              handleSubmit();
            }}
            disabled={rateMutation.isPending || (showSlider && !touched)}
            className="flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-[12px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container-high)/85 px-4 bp-font-label text-[14px] font-bold leading-5 text-(--bp-on-surface) transition-colors hover:border-(--bp-primary) disabled:cursor-not-allowed disabled:opacity-60"
          >
            {rateMutation.isPending
              ? "Сохраняем..."
              : hasVoted && !editing
                ? "Изменить оценку"
                : "Поставить оценку"}
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() =>
            navigate(`/auth?redirect=${encodeURIComponent(location.pathname)}`)
          }
          className="flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-[12px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container-low) px-4 bp-font-label text-[14px] font-bold leading-5 text-(--bp-on-surface-variant) transition-colors hover:border-(--bp-primary) hover:text-(--bp-on-surface)"
        >
          <Icon name="lock" className="text-sm" />
          Войдите, чтобы оценить
        </button>
      )}
    </div>
  );
}

/**
 * Строка «Внешний рейтинг»: балл 0–10 и число учтённых оценок под подписью,
 * при раскрытии — какие площадки учтены (§3.3). Нет внешних данных — строки нет.
 */
function ExternalRatingRow({ summary }: { summary: ExternalRatingSummary }) {
  const votesLabel = `${summary.votes} ${pluralize(summary.votes, ["оценка", "оценки", "оценок"])}`;
  return (
    <details className="border-b border-(--bp-outline-variant)/40 pb-3">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
        <span className="bp-font-label text-[12px] font-bold uppercase tracking-[0.04em] text-(--bp-on-surface-variant)">
          Внешний рейтинг
        </span>
        <Icon
          name="expand_more"
          className="text-[16px] text-(--bp-on-surface-variant)"
        />
      </summary>
      <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        <span className="bp-font-mono text-[24px] font-bold leading-7 tracking-[-0.3px] text-(--bp-on-surface) tabular-nums">
          {summary.value.toFixed(1)}
        </span>
        <span className="bp-font-body text-[13px] text-(--bp-on-surface-variant)">
          из 10
        </span>
        <span aria-hidden="true" className="bp-font-body text-[13px] text-(--bp-outline)">
          ·
        </span>
        <span className="bp-font-body text-[12px] text-(--bp-on-surface-variant)">
          {votesLabel}
        </span>
      </div>
      <ul className="mt-2 flex flex-col gap-1">
        {summary.platforms.map((platform) => (
          <li
            key={platform.key}
            className="flex items-baseline justify-between gap-2 bp-font-body text-[12px] leading-4 text-(--bp-on-surface-variant)"
          >
            <span>{platform.label}</span>
            <span className="tabular-nums">
              {platform.score} / {platform.scale} · {platform.votes}{" "}
              {pluralize(platform.votes, ["оценка", "оценки", "оценок"])}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

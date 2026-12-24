// src/components/BookQuestion/BookQuestion.tsx
// Необязательный инлайн-вопрос на странице книги (§9.4) вместо всплывающего
// опроса о цели визита. Показывается только при наличии своего раздела:
// после фактов — «Узнали что-то новое о книге?»,
// после гида — «Помогли определиться с книгой?».
import { Icon } from "@/components/Icon";
import {
  BOOK_QUESTIONS,
  useBookQuestion,
  type BookQuestionId,
  type BookQuestionMeta,
} from "./useBookQuestion";

interface BookQuestionProps extends BookQuestionMeta {
  id: BookQuestionId;
  className?: string;
}

export function BookQuestion({
  id,
  className = "",
  ...meta
}: BookQuestionProps) {
  const { question, answer, answerQuestion, containerRef } = useBookQuestion(
    id,
    meta,
  );
  const config = BOOK_QUESTIONS[question];
  const comic = meta.variant === "B";

  const wrapClass = comic
    ? "border-2 border-white/70 bg-black/40 px-4 py-3"
    : "rounded-[16px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container-low)/60 px-4 py-3";
  const textClass = comic
    ? "text-[13px] font-bold text-white"
    : "bp-font-body text-[13px] font-medium text-(--bp-on-surface)";
  const buttonClass = comic
    ? "min-h-9 border-2 border-(--bpc-yellow) px-3 text-[12px] font-bold uppercase tracking-wide text-(--bpc-yellow) hover:bg-(--bpc-yellow) hover:text-(--bpc-grape)"
    : "min-h-9 rounded-[10px] border border-(--bp-outline-variant) px-3 bp-font-label text-[12px] font-bold text-(--bp-on-surface-variant) transition-colors hover:border-(--bp-primary) hover:text-(--bp-primary)";
  const thanksClass = comic
    ? "text-[12px] text-(--bpc-yellow)"
    : "bp-font-body text-[12px] text-(--bp-on-surface-variant)";

  return (
    <div
      ref={containerRef}
      className={`${wrapClass} ${className}`}
      data-book-question={question}
    >
      {answer ? (
        <p role="status" className={`flex items-center gap-1.5 ${thanksClass}`}>
          <Icon name="check_circle" className="text-[14px]" />
          Спасибо за ответ
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className={textClass}>{config.text}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {config.answers.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => answerQuestion(option.value)}
                className={buttonClass}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

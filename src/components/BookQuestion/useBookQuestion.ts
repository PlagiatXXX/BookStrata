// src/components/BookQuestion/useBookQuestion.ts
// Два инлайн-вопроса на странице книги (§9.4): ответ запоминается на
// устройстве, показ засчитывается только когда вопрос реально виден.
// «Уже читал» учитывается отдельно от «Нет» (§9.4, §9.5).
import { useCallback, useEffect, useRef, useState } from "react";
import { apiTrackEvent } from "@/lib/analyticsApi";

export type BookQuestionId = "facts_value" | "guide_value";

export type BookQuestionAnswer = "yes" | "no" | "already_read";

export interface BookQuestionMeta {
  bookId: number | string;
  bookSlug?: string | null;
  variant?: "A" | "B";
}

interface QuestionConfig {
  text: string;
  answers: Array<{ value: BookQuestionAnswer; label: string }>;
}

export const BOOK_QUESTIONS: Record<BookQuestionId, QuestionConfig> = {
  facts_value: {
    text: "Узнали что-то новое о книге?",
    answers: [
      { value: "yes", label: "Да" },
      { value: "no", label: "Нет" },
    ],
  },
  guide_value: {
    text: "Помогли определиться с книгой?",
    answers: [
      { value: "yes", label: "Да" },
      { value: "no", label: "Нет" },
      { value: "already_read", label: "Уже читал" },
    ],
  },
};

/** Ключ ответа на устройстве: свой для каждой книги и вопроса */
export function answerStorageKey(
  question: BookQuestionId,
  bookId: number | string,
): string {
  return `bs:book-question:${question}:${bookId}`;
}

function readStoredAnswer(
  question: BookQuestionId,
  bookId: number | string,
): BookQuestionAnswer | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(answerStorageKey(question, bookId));
    if (raw === "yes" || raw === "no" || raw === "already_read") return raw;
    return null;
  } catch {
    return null;
  }
}

export function useBookQuestion(
  question: BookQuestionId,
  meta: BookQuestionMeta,
) {
  const [answer, setAnswer] = useState<BookQuestionAnswer | null>(() =>
    readStoredAnswer(question, meta.bookId),
  );
  const shownRef = useRef(false);

  const metaPayload = useCallback(
    () => ({
      question,
      bookId: meta.bookId,
      ...(meta.bookSlug ? { bookSlug: meta.bookSlug } : {}),
      ...(meta.variant ? { variant: meta.variant } : {}),
    }),
    [question, meta.bookId, meta.bookSlug, meta.variant],
  );

  /** Показ засчитывается, когда вопрос виден читателю, и только один раз */
  const markShown = useCallback(() => {
    if (shownRef.current) return;
    shownRef.current = true;
    void apiTrackEvent("book_question_shown", metaPayload());
  }, [metaPayload]);

  const answerQuestion = useCallback(
    (value: BookQuestionAnswer) => {
      setAnswer(value);
      try {
        window.localStorage.setItem(
          answerStorageKey(question, meta.bookId),
          value,
        );
      } catch {
        // Приватный режим может запрещать localStorage — ответ всё равно уходит
      }
      void apiTrackEvent("book_question_answered", {
        ...metaPayload(),
        answer: value,
      });
    },
    [question, meta.bookId, metaPayload],
  );

  // Наблюдаем за блоком: показ не должен считаться при загрузке страницы
  const containerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const node = containerRef.current;
    if (!node || answer) return;

    if (typeof IntersectionObserver === "undefined") {
      markShown();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          markShown();
          observer.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [answer, markShown]);

  return { question, answer, answerQuestion, containerRef };
}

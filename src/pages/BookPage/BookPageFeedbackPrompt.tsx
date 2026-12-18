// src/pages/BookPage/BookPageFeedbackPrompt.tsx
// В конце страницы книги: аккуратный вопрос «что ещё хотите видеть».
// Отправляет пожелание через существующий POST /api/feedback (type: "feature"),
// поэтому заявка попадает в общую админку обратной связи.
import { useState } from "react";
import { CheckCircle2, MessageSquarePlus, Send } from "lucide-react";
import { sendFeedback } from "@/lib/feedbackApi";

interface BookPageFeedbackPromptProps {
  pageUrl: string;
}

type SubmitState = "idle" | "pending" | "success" | "error";

export function BookPageFeedbackPrompt({ pageUrl }: BookPageFeedbackPromptProps) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [state, setState] = useState<SubmitState>("idle");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (!trimmed || state === "pending") return;

    setState("pending");
    try {
      await sendFeedback({
        type: "feature",
        message: trimmed,
        pageUrl,
      });
      setState("success");
      setMessage("");
    } catch {
      setState("error");
    }
  };

  return (
    <section
      aria-labelledby="book-feedback-heading"
      className="rounded-[24px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container)/60 p-4 backdrop-blur-xl md:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2
            id="book-feedback-heading"
            className="bp-font-headline text-[24px] font-semibold leading-[30px] text-(--bp-on-surface) md:text-[28px] md:leading-[34px]"
          >
            Что бы вы хотели видеть на странице книги ещё?
          </h2>
          <p className="mt-1 bp-font-body text-[14px] leading-[20px] text-(--bp-on-surface-variant)">
            Поделитесь идеей — мы читаем все пожелания и учитываем их в развитии страницы.
          </p>
        </div>

        {state !== "success" && !open && (
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setState("idle");
            }}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-[12px] border border-(--bp-primary)/40 bg-(--bp-primary)/10 px-4 py-2.5 bp-font-label text-[13px] font-bold text-(--bp-primary) transition-colors hover:bg-(--bp-primary)/20"
          >
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
            Оставить пожелание
          </button>
        )}
      </div>

      {state === "success" ? (
        <p className="mt-4 flex items-center gap-2 rounded-[16px] border border-(--bp-success)/35 bg-(--bp-success)/10 px-4 py-3 bp-font-body text-[14px] leading-[20px] text-(--bp-success)">
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
          Спасибо! Пожелание отправлено — мы обязательно его посмотрим.
        </p>
      ) : (
        open && (
          <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
            <textarea
              autoFocus
              aria-label="Ваше пожелание"
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                if (state === "error") setState("idle");
              }}
              maxLength={2000}
              rows={3}
              placeholder="Например: добавить цитаты, заметки о героях, подборки похожих книг..."
              className="w-full resize-y rounded-[12px] border border-(--bp-outline-variant) bg-(--bp-surface-container-low)/80 p-3 bp-font-body text-[15px] leading-[22px] text-(--bp-on-surface) placeholder-(--bp-outline) outline-none transition-colors focus:border-(--bp-primary)"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="bp-font-mono text-[12px] font-semibold text-(--bp-on-surface-variant) tabular-nums">
                {message.length}/2000
              </span>
              <button
                type="submit"
                disabled={!message.trim() || state === "pending"}
                className="inline-flex items-center gap-2 rounded-[12px] bg-(--bp-primary) px-5 py-2.5 bp-font-label text-[14px] font-bold text-(--bp-on-primary) transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                {state === "pending" ? "Отправка..." : "Отправить пожелание"}
              </button>
            </div>
            {state === "error" && (
              <p className="bp-font-body text-[13px] leading-[18px] text-(--bp-error)">
                Не удалось отправить пожелание. Попробуйте ещё раз.
              </p>
            )}
          </form>
        )
      )}
    </section>
  );
}

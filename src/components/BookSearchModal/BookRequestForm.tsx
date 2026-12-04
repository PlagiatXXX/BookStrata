import { useState, type FormEvent } from "react";
import { sendFeedback } from "@/lib/feedbackApi";

interface BookRequestFormProps {
  /** Закрыть/скрыть форму (кнопка «Отмена» или «Закрыть» после успеха) */
  onCancel: () => void;
}

type SubmitStatus = "idle" | "submitting" | "success";

/**
 * Форма «Предложить книгу» из пустого состояния поиска.
 * Отправляет заявку через существующий модуль feedback (type = "book").
 */
export function BookRequestForm({ onCancel }: BookRequestFormProps) {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState<SubmitStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Укажите название книги");
      return;
    }

    setStatus("submitting");
    setError(null);

    const lines = [`Название: ${title.trim()}`];
    if (author.trim()) lines.push(`Автор: ${author.trim()}`);
    if (comment.trim()) lines.push(`Комментарий: ${comment.trim()}`);

    try {
      await sendFeedback({
        type: "book",
        message: lines.join("\n"),
        pageUrl:
          typeof window !== "undefined"
            ? window.location.pathname + window.location.search
            : undefined,
      });
      setStatus("success");
    } catch {
      setStatus("idle");
      setError("Не удалось отправить заявку. Попробуйте ещё раз.");
    }
  };

  if (status === "success") {
    return (
      <div className="mx-auto mt-4 max-w-md text-center" role="status">
        <p className="font-bold text-(--theme-text)">
          Спасибо! Заявка отправлена.
        </p>
        <p className="mt-1 text-sm text-(--theme-text-muted)">
          Модератор проверит книгу и добавит её в каталог.
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="mt-4 cursor-pointer nb-heavy-border bg-(--theme-surface-4) px-5 py-2 text-sm font-semibold text-(--theme-text) transition-colors hover:border-(--theme-accent-primary) hover:bg-(--theme-surface-2) focus-visible:ring-2 focus-visible:ring-(--theme-focus) focus:outline-none"
        >
          Закрыть
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto mt-4 max-w-md text-left"
      noValidate
    >
      <p className="mb-3 text-sm font-semibold text-(--theme-text)">
        Предложить книгу
      </p>

      <label
        htmlFor="book-request-title"
        className="mb-1 block text-xs font-bold uppercase tracking-wider text-(--theme-text-muted)"
      >
        Название книги
      </label>
      <input
        id="book-request-title"
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={200}
        className="mb-3 w-full nb-heavy-border bg-(--theme-surface-4) px-3 py-2 text-sm text-(--theme-text) placeholder:text-(--theme-text-muted) outline-none transition-colors focus:border-(--theme-accent-primary) focus:ring-2 focus:ring-(--theme-focus)"
        placeholder="Например, «Белая полоса»"
      />

      <label
        htmlFor="book-request-author"
        className="mb-1 block text-xs font-bold uppercase tracking-wider text-(--theme-text-muted)"
      >
        Автор
      </label>
      <input
        id="book-request-author"
        type="text"
        value={author}
        onChange={(e) => setAuthor(e.target.value)}
        maxLength={200}
        className="mb-3 w-full nb-heavy-border bg-(--theme-surface-4) px-3 py-2 text-sm text-(--theme-text) placeholder:text-(--theme-text-muted) outline-none transition-colors focus:border-(--theme-accent-primary) focus:ring-2 focus:ring-(--theme-focus)"
        placeholder="Необязательно"
      />

      <label
        htmlFor="book-request-comment"
        className="mb-1 block text-xs font-bold uppercase tracking-wider text-(--theme-text-muted)"
      >
        Комментарий
      </label>
      <textarea
        id="book-request-comment"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        maxLength={1000}
        rows={3}
        className="mb-3 w-full resize-y nb-heavy-border bg-(--theme-surface-4) px-3 py-2 text-sm text-(--theme-text) placeholder:text-(--theme-text-muted) outline-none transition-colors focus:border-(--theme-accent-primary) focus:ring-2 focus:ring-(--theme-focus)"
        placeholder="Почему книгу стоит добавить"
      />

      {error && (
        <p role="alert" className="mb-3 text-sm text-(--theme-danger)">
          {error}
        </p>
      )}

      <div className="flex justify-center gap-2">
        <button
          type="submit"
          disabled={status === "submitting"}
          className="cursor-pointer nb-heavy-border bg-(--theme-accent-primary) px-5 py-2 text-sm font-black text-(--theme-on-accent) transition-colors hover:bg-(--theme-accent-primary)/85 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-(--theme-focus) focus:outline-none"
        >
          {status === "submitting" ? "Отправка…" : "Отправить заявку"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="cursor-pointer nb-heavy-border bg-(--theme-surface-4) px-5 py-2 text-sm font-semibold text-(--theme-text) transition-colors hover:border-(--theme-accent-primary) hover:bg-(--theme-surface-2) focus-visible:ring-2 focus-visible:ring-(--theme-focus) focus:outline-none"
        >
          Отмена
        </button>
      </div>
    </form>
  );
}

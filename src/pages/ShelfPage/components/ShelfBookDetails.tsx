import { useState, type FormEvent } from "react";
import { BookOpen, Check, Flame, Heart, LoaderCircle, Save, Trash2 } from "lucide-react";
import { sileo } from "sileo";
import { Link } from "react-router-dom";
import { proxyImageUrl } from "@/utils/imageProxy";
import { pluralize } from "@/utils/pluralize";
import type {
  ShelfBookEntry,
  ShelfReadingSession,
  ShelfReadingSessionUpdate,
  ShelfStatus,
} from "@/lib/shelfApi";

interface ShelfBookDetailsProps {
  entry: ShelfBookEntry;
  onSetStatus: (bookId: string, status: ShelfStatus) => void;
  onCreateSession: (
    bookId: string,
    updates: ShelfReadingSessionUpdate,
  ) => Promise<void>;
  onUpdateSession: (
    bookId: string,
    sessionId: string | number,
    updates: ShelfReadingSessionUpdate,
  ) => Promise<void>;
  onUpdatePlannedStartDate: (
    bookId: string,
    plannedStartAt: string | null,
  ) => Promise<void>;
  onUpdateReason?: (bookId: string, reason: string) => Promise<void>;
  onDeleteSession: (bookId: string, sessionId: string | number) => Promise<void>;
  /** Запрос подтверждения очистки: модалка живёт на уровне страницы (внутри панели она клиппится) */
  onRequestClearHistory: () => void;
  /** Запрос подтверждения удаления книги с полки (модалка — на уровне страницы) */
  onRequestRemoveFromShelf: () => void;
  /** Публичный вид: без редактирования, статусов и удаления */
  readOnly?: boolean;
  isSaving: boolean;
}

function getLatestSession(sessions: ShelfReadingSession[]) {
  const active = sessions.find((session) => !session.finishedAt);
  if (active) return active;
  return [...sessions].sort((left, right) => {
    const leftDate = left.finishedAt ?? left.startedAt ?? "";
    const rightDate = right.finishedAt ?? right.startedAt ?? "";
    return rightDate.localeCompare(leftDate);
  })[0];
}

function toDateInput(value: string | null) {
  return value ? value.slice(0, 10) : "";
}

function fromDateInput(value: string) {
  return value ? new Date(`${value}T12:00:00`).toISOString() : null;
}

function formatDate(value: string | null) {
  if (!value) return "Не указана";
  return new Intl.DateTimeFormat("ru-RU", { dateStyle: "long" }).format(
    new Date(value),
  );
}

const STATUS_OPTIONS: Array<{
  status: ShelfStatus;
  label: string;
  icon: typeof BookOpen;
}> = [
  { status: "want_to_read", label: "Хочу прочитать", icon: Heart },
  { status: "reading", label: "Читаю", icon: BookOpen },
  { status: "read", label: "Прочитано", icon: Check },
  { status: "anhol", label: "Анхол", icon: Flame },
];

export function ShelfBookDetails({
  entry,
  onSetStatus,
  onCreateSession,
  onUpdateSession,
  onUpdatePlannedStartDate,
  onUpdateReason,
  onDeleteSession,
  onRequestClearHistory,
  onRequestRemoveFromShelf,
  readOnly = false,
  isSaving,
}: ShelfBookDetailsProps) {
  const session = getLatestSession(entry.readingSessions);
  const [currentPage, setCurrentPage] = useState(
    session?.currentPage?.toString() ?? "",
  );
  const [startedAt, setStartedAt] = useState(
    toDateInput(session?.startedAt ?? null),
  );
  const [finishedAt, setFinishedAt] = useState(
    toDateInput(session?.finishedAt ?? null),
  );
  const [rating, setRating] = useState(session?.rating?.toString() ?? "");
  const [plannedStartAt, setPlannedStartAt] = useState(
    toDateInput(entry.plannedStartAt),
  );
  const [reasonText, setReasonText] = useState(entry.reason ?? "");
  const [isEditing, setIsEditing] = useState(false);
  const isComplete =
    entry.status === "anhol"
      ? Boolean(entry.reason?.trim())
      : entry.status === "want_to_read"
      ? Boolean(entry.plannedStartAt)
      : entry.status === "reading"
        ? Boolean(session?.startedAt && session.currentPage !== null)
        : Boolean(
            session?.startedAt &&
              session.finishedAt &&
              session.rating !== null,
          );

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (entry.status === "reading" && currentPage !== "") {
      const page = Number(currentPage);
      if (
        !Number.isInteger(page) ||
        page < 0 ||
        (entry.book.pageCount !== null && page > entry.book.pageCount)
      ) {
        sileo.error({
          title: "Проверьте номер страницы",
          description: "Страница должна быть в пределах количества страниц книги.",
          duration: 3000,
        });
        return;
      }
    }
    if (entry.status === "read" && rating !== "") {
      const personalRating = Number(rating);
      if (
        !Number.isFinite(personalRating) ||
        personalRating < 1 ||
        personalRating > 10
      ) {
        sileo.error({
          title: "Проверьте личную оценку",
          description: "Оценка должна быть от 1 до 10.",
          duration: 3000,
        });
        return;
      }
    }

    try {
      const bookId = entry.bookId.toString();
      if (entry.status === "anhol") {
        await onUpdateReason?.(bookId, reasonText.trim());
        sileo.success({ title: "Причина сохранена", duration: 2000 });
        setIsEditing(false);
        return;
      }
      if (entry.status === "want_to_read") {
        await onUpdatePlannedStartDate(
          bookId,
          fromDateInput(plannedStartAt),
        );
      } else {
        const updates: ShelfReadingSessionUpdate =
          entry.status === "reading"
            ? {
                currentPage: currentPage === "" ? null : Number(currentPage),
                startedAt: fromDateInput(startedAt),
              }
            : {
                startedAt: fromDateInput(startedAt),
                finishedAt: fromDateInput(finishedAt),
                rating: rating === "" ? null : Number(rating),
              };

        if (session) {
          await onUpdateSession(bookId, session.id, updates);
        } else {
          await onCreateSession(bookId, updates);
        }
      }
      sileo.success({ title: "Данные чтения сохранены", duration: 2000 });
      setIsEditing(false);
    } catch (error) {
      sileo.error({
        title: "Не удалось сохранить данные чтения",
        description:
          error instanceof Error ? error.message : "Попробуйте ещё раз",
        duration: 4000,
      });
    }
  };

  const progress =
    entry.status === "reading" &&
    session?.currentPage !== null &&
    session?.currentPage !== undefined &&
    entry.book.pageCount
      ? Math.min(
          100,
          Math.round((session.currentPage / entry.book.pageCount) * 100),
        )
      : null;

  const handleDeleteSession = async (sessionId: string | number) => {
    try {
      await onDeleteSession(String(entry.bookId), sessionId);
      sileo.success({ title: "Запись чтения удалена", duration: 2000 });
    } catch {
      sileo.error({
        title: "Не удалось удалить запись чтения",
        duration: 3000,
      });
    }
  };

  return (
    <section
      className="bookcase-details clay-card"
      aria-label={`Информация о книге «${entry.book.title}»`}
    >
      <div className="bookcase-details__book">
        {entry.book.coverImageUrl ? (
          <img src={proxyImageUrl(entry.book.coverImageUrl)} alt="" />
        ) : (
          <div className="bookcase-details__cover-fallback">
            <BookOpen size={24} aria-hidden="true" />
          </div>
        )}
        <div className="min-w-0">
          <h2>
            {entry.book.slug ? (
              <Link to={`/books/${entry.book.slug}`}>{entry.book.title}</Link>
            ) : (
              entry.book.title
            )}
          </h2>
          {entry.book.author && (
            <p>
              {entry.book.authorSlug ? (
                <Link to={`/authors/${entry.book.authorSlug}`}>
                  {entry.book.author}
                </Link>
              ) : (
                entry.book.author
              )}
            </p>
          )}
          {entry.book.pageCount && (
            <p>
              {entry.book.pageCount}{" "}
              {pluralize(entry.book.pageCount, "страница", "страницы", "страниц")}
            </p>
          )}
          {entry.book.series && (
            <p>
              Цикл:{" "}
              <Link to={`/series/${entry.book.series.slug}`}>
                {entry.book.series.name}
              </Link>
              {entry.book.series.order != null && (
                <> · книга {entry.book.series.order}</>
              )}
            </p>
          )}
        </div>
      </div>

      {!readOnly && (
      <div className="bookcase-details__statuses" aria-label="Статус книги">
        {STATUS_OPTIONS.map(({ status, label, icon: Icon }) => (
          <button
            type="button"
            key={status}
            className={`clay-btn clay-btn-sm ${
              entry.status === status ? "clay-btn-primary" : "clay-btn-soft"
            }`}
            aria-pressed={entry.status === status}
            onClick={() => onSetStatus(String(entry.bookId), status)}
          >
            <Icon size={14} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      )}

      {!readOnly && (
      <button
        type="button"
        className="clay-btn clay-btn-soft clay-btn-sm bookcase-details__remove-book"
        onClick={onRequestRemoveFromShelf}
      >
        <Trash2 size={14} aria-hidden="true" />
        Убрать с полки
      </button>
      )}

      <div className="bookcase-details__reading">
        <h3>
          {entry.status === "anhol"
            ? "Причина"
            : entry.status === "want_to_read"
            ? "План чтения"
            : entry.status === "reading"
              ? "Прогресс чтения"
              : "Данные о прочтении"}
        </h3>
        {!isEditing ? (
          <>
            <div className="bookcase-details__summary">
              {entry.status === "anhol" ? (
                <p>
                  <span>Причина</span>
                  <strong>{entry.reason || "Не указана"}</strong>
                </p>
              ) : entry.status === "want_to_read" ? (
                <p>
                  <span>Планируемая дата</span>
                  <strong>
                    {entry.plannedStartAt
                      ? formatDate(entry.plannedStartAt)
                      : "Ещё не выбрана"}
                  </strong>
                </p>
              ) : (
                <>
                  {entry.status === "reading" && (
                    <>
                      {progress !== null && (
                        <div className="bookcase-details__progress">
                          <div
                            className="bookcase-details__progress-track"
                            role="progressbar"
                            aria-label="Прогресс чтения"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={progress}
                          >
                            <span style={{ width: `${progress}%` }} />
                          </div>
                          <span>{progress}%</span>
                        </div>
                      )}
                      <p>
                        <span>Текущая страница</span>
                        <strong>
                          {session?.currentPage ?? "Ещё не указана"}
                          {session?.currentPage !== null &&
                            session?.currentPage !== undefined &&
                            entry.book.pageCount &&
                            ` из ${entry.book.pageCount}`}
                        </strong>
                      </p>
                    </>
                  )}
                  <p>
                    <span>Начал читать</span>
                    <strong>
                      {session?.startedAt
                        ? formatDate(session.startedAt)
                        : "Дата не указана"}
                    </strong>
                  </p>
                  {entry.status === "read" && (
                    <>
                      <p>
                        <span>Закончил читать</span>
                        <strong>
                          {session?.finishedAt
                            ? formatDate(session.finishedAt)
                            : "Дата не указана"}
                        </strong>
                      </p>
                      <p>
                        <span>Личная оценка</span>
                        <strong>
                          {session?.rating !== null &&
                          session?.rating !== undefined
                            ? `${session.rating}/10`
                            : "Ещё не поставлена"}
                        </strong>
                      </p>
                    </>
                  )}
                </>
              )}
            </div>
            {!readOnly && (
              <button
                type="button"
                className="clay-btn clay-btn-soft clay-btn-sm self-start"
                onClick={() => setIsEditing(true)}
              >
                {isComplete ? "Изменить данные" : "Заполнить пропуски"}
              </button>
            )}
          </>
        ) : (
          <form onSubmit={handleSave}>
            <div className="bookcase-details__fields">
              {entry.status === "anhol" ? (
                <label>
                  Причина
                  <textarea
                    value={reasonText}
                    onChange={(event) => setReasonText(event.target.value)}
                    placeholder="Пара слов, за что книга попала в анхол…"
                    rows={3}
                    maxLength={500}
                  />
                </label>
              ) : entry.status === "want_to_read" ? (
                <label>
                  Планируемая дата начала
                  <input
                    type="date"
                    value={plannedStartAt}
                    onChange={(event) => setPlannedStartAt(event.target.value)}
                  />
                </label>
              ) : (
                <>
                  {entry.status === "reading" && (
                    <label>
                      Текущая страница
                      <input
                        type="number"
                        min={0}
                        max={entry.book.pageCount ?? undefined}
                        value={currentPage}
                        onChange={(event) => setCurrentPage(event.target.value)}
                        placeholder="Не указана"
                      />
                    </label>
                  )}
                  <label>
                    Начал читать
                    <input
                      type="date"
                      value={startedAt}
                      onChange={(event) => setStartedAt(event.target.value)}
                    />
                  </label>
                  {entry.status === "read" && (
                    <>
                      <label>
                        Закончил читать
                        <input
                          type="date"
                          value={finishedAt}
                          onChange={(event) => setFinishedAt(event.target.value)}
                        />
                      </label>
                      <label>
                        Моя оценка (1–10)
                        <input
                          type="number"
                          min={1}
                          max={10}
                          step={0.5}
                          value={rating}
                          onChange={(event) => setRating(event.target.value)}
                          placeholder="Без оценки"
                        />
                      </label>
                    </>
                  )}
                </>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="clay-btn clay-btn-primary clay-btn-sm"
                disabled={isSaving}
              >
                {isSaving ? (
                  <LoaderCircle size={14} className="animate-spin" />
                ) : (
                  <Save size={14} />
                )}
                Сохранить
              </button>
              <button
                type="button"
                className="clay-btn clay-btn-soft clay-btn-sm"
                onClick={() => setIsEditing(false)}
                disabled={isSaving}
              >
                Отмена
              </button>
            </div>
          </form>
        )}
      </div>

      {entry.readingSessions.length > 0 && (
        <>
          {entry.readingSessions.length > 1 && (
            <details className="bookcase-details__history">
              <summary>История чтения ({entry.readingSessions.length})</summary>
              <ul>
                {entry.readingSessions.map((item) => (
                  <li key={item.id}>
                    <span>
                      {formatDate(item.startedAt)} — {formatDate(item.finishedAt)}
                    </span>
                    {item.rating !== null && <strong>{item.rating}/10</strong>}
                    {!readOnly && (
                    <button
                      type="button"
                      className="bookcase-details__history-delete"
                      aria-label="Удалить запись чтения"
                      disabled={isSaving}
                      onClick={() => void handleDeleteSession(item.id)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {!readOnly && (
          <button
            type="button"
            className="clay-btn clay-btn-soft clay-btn-sm bookcase-details__clear-history"
            disabled={isSaving}
            onClick={onRequestClearHistory}
          >
            <Trash2 size={14} aria-hidden="true" />
            Очистить историю ({entry.readingSessions.length})
          </button>
          )}
        </>
      )}
    </section>
  );
}

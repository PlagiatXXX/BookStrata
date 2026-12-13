import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useBookshelf } from "@/hooks/useBookshelf";
import { apiTrackEvent } from "@/lib/analyticsApi";
import type { ShelfBookData } from "@/lib/shelfApi";
import { SHELF_STATUS_LABELS } from "@/lib/shelfStatusMeta";
import { usePromptOrchestrator } from "@/prompts/PromptProvider";

const actionClass = "inline-flex min-h-11 items-center justify-center bg-[#a9472d] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#913b25] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#192a32]";

export function ReadingIntentAction({
  intent,
  bookId,
  bookData,
}: {
  intent: "download" | "read_online";
  bookId: string;
  bookData: ShelfBookData;
}) {
  const { activePrompt, dismissActive } = usePromptOrchestrator();
  const { shelf, slugShelf, saveGuestPlan } = useBookshelf();
  const status = shelf[bookId] ?? (bookData.slug ? slugShelf[bookData.slug] : undefined);
  const [error, setError] = useState<"failed" | "stale" | null>(null);
  const shown = useRef(false);
  const openLink = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (status) openLink.current?.focus();
  }, [status]);
  const surveyInstanceId = activePrompt?.instanceId;

  useEffect(() => {
    if (shown.current || !saveGuestPlan) return;
    shown.current = true;
    void apiTrackEvent("intent_shelf_shown", {
      surveyInstanceId, bookId, intent, alreadyOnShelf: Boolean(status),
    });
  }, [surveyInstanceId, bookId, intent, status, saveGuestPlan]);

  // Если во время опроса гость вошёл в аккаунт, не меняем серверную полку.
  if (status || !saveGuestPlan || error === "stale") {
    return (
      <>
        {status ? (
          <p role="status" className="text-sm font-semibold">
            {status === "want_to_read" && saveGuestPlan
              ? "В планах на этом устройстве"
              : `На полке: ${SHELF_STATUS_LABELS[status]}`}
          </p>
        ) : error === "stale" ? (
          <p role="alert">Полка изменилась. Обновите страницу, чтобы увидеть изменения.</p>
        ) : null}
        <Link ref={openLink} to="/shelf" className={actionClass} onClick={dismissActive}>
          Открыть полку
        </Link>
      </>
    );
  }

  const save = () => {
    const meta = { surveyInstanceId, bookId, intent };
    void apiTrackEvent("intent_shelf_requested", meta);
    const result = saveGuestPlan(bookId, bookData);
    if (result === "saved") {
      setError(null);
      void apiTrackEvent("intent_shelf_saved", meta);
    } else {
      setError(result);
      void apiTrackEvent("intent_shelf_error", { ...meta, reason: result });
    }
  };

  return (
    <>
      {error ? (
        <p role="alert" className="text-sm">
          Не удалось сохранить. Проверьте настройки хранения данных в браузере.
        </p>
      ) : (
        <p className="text-sm">Сохраните книгу на полке в этом браузере без регистрации.</p>
      )}
      <button type="button" className={actionClass} onClick={save}>
        {error ? "Повторить" : "Хочу прочитать"}
      </button>
    </>
  );
}

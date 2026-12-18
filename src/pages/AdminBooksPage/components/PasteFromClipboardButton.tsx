import { useEffect, useState } from "react";
import { Check, ClipboardPaste } from "lucide-react";

type PasteStatus = "idle" | "success" | "error";

interface PasteFromClipboardButtonProps {
  /** Вызывается с текстом из буфера обмена; пустой буфер не вставляется. */
  onText: (text: string) => void;
  /** Название поля для aria-label и подсказки. */
  fieldName: string;
  className?: string;
}

const defaultClass =
  "flex shrink-0 items-center gap-1 rounded-lg border border-(--ink-3) px-2.5 py-1.5 text-xs text-(--ink-0) transition-colors hover:bg-(--ink-3) cursor-pointer";

export function PasteFromClipboardButton({
  onText,
  fieldName,
  className,
}: PasteFromClipboardButtonProps) {
  const [status, setStatus] = useState<PasteStatus>("idle");

  useEffect(() => {
    if (status === "idle") return;
    const timer = window.setTimeout(() => setStatus("idle"), 2000);
    return () => window.clearTimeout(timer);
  }, [status]);

  const handlePaste = async () => {
    try {
      const clipboard = navigator.clipboard;
      if (!clipboard || typeof clipboard.readText !== "function") {
        throw new Error("clipboard unavailable");
      }
      const text = await clipboard.readText();
      if (!text.trim()) {
        setStatus("error");
        return;
      }
      onText(text);
      setStatus("success");
    } catch {
      setStatus("error");
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handlePaste()}
      aria-label={`Вставить из буфера в поле «${fieldName}»`}
      title={
        status === "error"
          ? "Не удалось прочитать буфер обмена. Разрешите браузеру доступ к буферу."
          : `Вставить содержимое буфера обмена в поле «${fieldName}»`
      }
      className={className ?? defaultClass}
    >
      {status === "success" ? (
        <Check size={13} className="text-emerald-400" />
      ) : (
        <ClipboardPaste size={13} />
      )}
      <span aria-live="polite">
        {status === "success"
          ? "Вставлено"
          : status === "error"
            ? "Нет доступа к буферу"
            : "Вставить из буфера"}
      </span>
    </button>
  );
}

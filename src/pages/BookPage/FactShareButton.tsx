// src/pages/BookPage/FactShareButton.tsx
// «Поделиться фактом» (§9.3): копирует прямую ссылку на факт (#fact-N),
// чтобы получатель попал к нужному факту, а не в начало страницы.
// Нажатие учитывается в аналитике как «поделились фактом» (§10.3).
import { useCallback, useState } from "react";
import { Icon } from "@/components/Icon";
import { apiTrackEvent } from "@/lib/analyticsApi";
import type { SourcesVariant } from "./ContextSources";
import { buildFactUrl } from "./factLinks";

interface FactShareButtonProps {
  /** Номер факта на странице, начиная с 1 */
  factNumber: number;
  /** Якорь факта без решётки, например fact-3 */
  anchorId: string;
  variant?: SourcesVariant;
  className?: string;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Резервный способ для браузеров без Clipboard API
    const el = document.createElement("textarea");
    el.value = text;
    el.style.position = "fixed";
    el.style.opacity = "0";
    try {
      document.body.appendChild(el);
      el.select();
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      el.remove();
    }
  }
}

export function FactShareButton({
  factNumber,
  anchorId,
  variant = "classic",
  className = "",
}: FactShareButtonProps) {
  const [copied, setCopied] = useState(false);

  const share = useCallback(async () => {
    const ok = await copyText(buildFactUrl(anchorId));
    if (!ok) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    apiTrackEvent("fact_share_clicked", {
      fact: factNumber,
      method: "copy",
    });
  }, [anchorId, factNumber]);

  const comic = variant === "comic";
  const buttonClass = comic
    ? "inline-flex items-center gap-1 border-2 border-white/70 bg-black/40 px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-(--bpc-yellow) hover:bg-(--bpc-yellow) hover:text-(--bpc-grape)"
    : "inline-flex items-center gap-1 rounded-[10px] border border-(--bp-outline-variant)/70 px-2.5 py-1 bp-font-label text-[11px] font-bold text-(--bp-on-surface-variant) transition-colors hover:border-(--bp-primary) hover:text-(--bp-primary)";

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <button
        type="button"
        onClick={() => void share()}
        aria-label={`Поделиться фактом ${factNumber}`}
        className={buttonClass}
      >
        <Icon name={copied ? "check_circle" : "link"} className="text-[13px]" />
        {copied ? "Ссылка скопирована" : "Поделиться"}
      </button>
      <span aria-live="polite" className="sr-only">
        {copied ? `Ссылка на факт ${factNumber} скопирована` : ""}
      </span>
    </span>
  );
}

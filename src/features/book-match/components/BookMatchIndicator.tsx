// src/features/book-match/components/BookMatchIndicator.tsx
// Компактный индикатор совместимости наверху страницы книги (§5):
// работает при любом результате — ДНК, ручная настройка или «не рассчитано».
// Клик ведёт к блоку BookMatch (#book-match), текст — на «вы».
import { Icon } from "@/components/Icon";
import { useBookMatchResult } from "../hooks/useBookMatchResult";
import type { MatchLevel, ReadingProfile } from "../domain/types";

interface BookMatchIndicatorProps {
  book: ReadingProfile | null | undefined;
  className?: string;
}

const MATCH_BLOCK_ID = "book-match";

const COLOR_CLASSES: Record<
  MatchLevel["color"],
  { chip: string; dot: string; score: string }
> = {
  emerald: {
    chip: "border-(--bp-success)/50 bg-(--bp-surface-container)/75 text-(--bp-on-surface) hover:border-(--bp-success)",
    dot: "bg-(--bp-success)",
    score: "text-(--bp-success)",
  },
  amber: {
    chip: "border-amber-400/50 bg-(--bp-surface-container)/75 text-(--bp-on-surface) hover:border-amber-400",
    dot: "bg-amber-400",
    score: "text-amber-400",
  },
  rose: {
    chip: "border-white/15 bg-(--bp-surface-container)/60 text-(--bp-on-surface-variant) hover:border-(--bp-outline)",
    dot: "bg-white/40",
    score: "text-(--bp-on-surface-variant)",
  },
  // Нижний диапазон на странице книги (§5): нейтральный, без красного
  neutral: {
    chip: "border-white/15 bg-(--bp-surface-container)/60 text-(--bp-on-surface-variant) hover:border-(--bp-outline-variant)",
    dot: "bg-white/30",
    score: "text-(--bp-on-surface-variant)",
  },
};

function scrollToMatchBlock() {
  const target = document.getElementById(MATCH_BLOCK_ID);
  if (!target) return;
  const reduce =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({
    behavior: reduce ? "auto" : "smooth",
    block: "start",
  });
}

export function BookMatchIndicator({
  book,
  className = "",
}: BookMatchIndicatorProps) {
  const result = useBookMatchResult(book);

  // Книга без профиля — показывать нечего
  if (!book) return null;

  if (result.state === "none") {
    return (
      <button
        type="button"
        onClick={scrollToMatchBlock}
        aria-controls={MATCH_BLOCK_ID}
        className={`inline-flex items-center gap-2 rounded-full border border-white/15 bg-(--bp-surface-container)/60 px-3.5 py-2 bp-font-label text-[12px] font-bold leading-4 text-(--bp-on-surface-variant) backdrop-blur-md transition-colors hover:border-(--bp-primary) hover:text-(--bp-on-surface) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--bp-primary) ${className}`}
      >
        <Icon name="dna" className="text-[16px] text-(--bp-primary)" />
        Узнать совместимость с вашим ДНК
        <Icon name="south" className="text-[14px]" />
      </button>
    );
  }

  const colors = COLOR_CLASSES[result.level.color];
  const isDna = result.state === "dna";
  const sourceLabel = isDna
    ? result.archetypeName
      ? `Совместимость с ДНК «${result.archetypeName}»`
      : "Совместимость с вашим ДНК"
    : "Совместимость по вашей настройке";

  return (
    <button
      type="button"
      onClick={scrollToMatchBlock}
      aria-controls={MATCH_BLOCK_ID}
      aria-label={`${sourceLabel}: ${result.score} из 100, ${result.level.label}. Перейти к блоку совместимости`}
      className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-left backdrop-blur-md transition-colors bp-font-label text-[12px] font-bold leading-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--bp-primary) ${colors.chip} ${className}`}
    >
      <span
        className={`h-2 w-2 shrink-0 rounded-full ${colors.dot}`}
        aria-hidden="true"
      />
      <span aria-hidden="true" className="text-(--bp-on-surface)">
        {sourceLabel} ·{" "}
        <strong className={`bp-font-mono ${colors.score}`}>
          {result.score}%
        </strong>
      </span>
      <span
        aria-hidden="true"
        className={`rounded-full bg-(--bp-surface-container-high)/70 px-2 py-0.5 text-[11px] font-semibold ${colors.score}`}
      >
        {result.level.label}
      </span>
    </button>
  );
}

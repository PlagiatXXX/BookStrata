import { useEffect, useRef } from "react";
import type { DailyStateData } from "@/lib/readingDnaApi";
import { apiTrackEvent } from "@/lib/analyticsQueue";
import type { DnaTheme } from "../ReadingDnaPage";

interface DailyDnaCardProps {
  state: DailyStateData;
  onAnswer: (templateId: string, optionIndex: number) => void;
  onReplace: () => void;
  isAnswering?: boolean;
  isReplacing?: boolean;
  theme?: DnaTheme;
}

export function DailyDnaCard({
  state,
  onAnswer,
  onReplace,
  isAnswering,
  isReplacing,
  theme = "craft",
}: DailyDnaCardProps) {
  const isDark = theme === "dark";
  const shownForRef = useRef<string | null>(null);

  useEffect(() => {
    if (state.status !== "pending") return;
    if (shownForRef.current === state.question.templateId) return;
    shownForRef.current = state.question.templateId;
    void apiTrackEvent("dna_daily_shown", { templateId: state.question.templateId });
  }, [state]);

  if (state.status === "unavailable") return null;

  const sectionClassName = `rounded-xl border p-4 ${
    isDark
      ? "bg-[#2b1d14]/70 border-[rgba(201,163,91,0.3)] text-[#efe3cc]"
      : "bg-white/85 border-[rgba(59,110,168,0.28)] text-[#2e2a24]"
  }`;

  if (state.status === "cooldown") {
    return (
      <section aria-label="Срез дня" className={sectionClassName}>
        <p className="text-xs uppercase opacity-60">Срез дня · отвечено</p>
        <p className="mt-1 font-semibold">{state.lastOption.label}</p>
        <p className="mt-1 text-sm opacity-80">{state.lastOption.effectText}</p>
        <p className="mt-2 text-xs opacity-60">Следующий срез — завтра.</p>
      </section>
    );
  }

  const { question } = state;
  return (
    <section aria-label="Срез дня" className={sectionClassName}>
      <p className="text-xs uppercase opacity-60">Срез дня</p>
      <p className="mt-1 font-semibold">{question.text}</p>
      <div className="mt-3 flex flex-col gap-2">
        {question.options.map((option, index) => (
          <button
            key={option.label}
            type="button"
            disabled={isAnswering}
            onClick={() => {
              void apiTrackEvent("dna_daily_answered", { templateId: question.templateId, optionIndex: index });
              onAnswer(question.templateId, index);
            }}
            className={`rounded-lg border px-3 py-2 text-left text-sm cursor-pointer disabled:opacity-50 ${
              isDark
                ? "border-[rgba(201,163,91,0.3)] bg-black/25 hover:bg-[rgba(201,163,91,0.15)]"
                : "border-[rgba(59,110,168,0.28)] bg-white/80 hover:bg-[#3b6ea8]/10"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        disabled={isReplacing}
        onClick={() => {
          void apiTrackEvent("dna_daily_replaced", { templateId: question.templateId });
          onReplace();
        }}
        className="mt-2 text-xs underline opacity-60 hover:opacity-100 cursor-pointer disabled:opacity-50"
      >
        Другой вариант
      </button>
    </section>
  );
}

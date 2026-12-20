import { useEffect, useRef } from "react";
import { Check } from "lucide-react";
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
      ? "bg-[#211A14] border-[rgba(201,163,91,0.3)] text-[#EEE0D6]"
      : "bg-[#fffdf7] border-[rgba(59,110,168,0.28)] text-[#2e2a24]"
  }`;

  if (state.status === "cooldown") {
    const hasAdjustment = Object.keys(state.adjustment ?? {}).length > 0;
    return (
      <section aria-label="Срез дня" className={sectionClassName}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs uppercase opacity-60">Срез дня · сегодня отвечено</p>
          <Check size={14} aria-hidden className="opacity-60" />
        </div>
        <p className="mt-2 font-semibold">«{state.lastOption.label}»</p>
        <p className="mt-1 text-sm opacity-80">{state.lastOption.effectText}</p>
        <div className="mt-3 border-t border-current/10 pt-3 space-y-1">
          <p className="text-xs opacity-70">
            Зачем это: каждый срез уточняет ваш профиль вкуса — подборка книг и
            книжные близнецы становятся точнее.
          </p>
          <p className="text-xs opacity-60">
            {hasAdjustment
              ? "Ваши срезы уже подстроили подборку книг ниже."
              : "Подборка подстроится после нескольких ответов."}
          </p>
          <p className="text-xs opacity-60">Следующий вопрос откроется завтра.</p>
        </div>
      </section>
    );
  }

  const { question } = state;
  const optionTone = (index: number): "positive" | "negative" | "neutral" => {
    if (question.options.length !== 3) return "neutral";
    if (index === 0) return "positive";
    if (index === 1) return "negative";
    return "neutral";
  };
  const optionClass = (index: number) => {
    const tone = optionTone(index);
    if (tone === "positive") {
      return isDark
        ? "border-[#3E8E63]/60 bg-[#1E3B2B]/60 text-[#A7E8C3] hover:bg-[#3E8E63] hover:text-[#161616]"
        : "border-[#2f7a52]/50 bg-[#2f7a52]/10 text-[#1e5c3a] hover:bg-[#2f7a52] hover:text-white";
    }
    if (tone === "negative") {
      return isDark
        ? "border-[#C44554]/60 bg-[#85212F]/40 text-[#FFDADA] hover:bg-[#C44554] hover:text-white"
        : "border-[#b3412f]/40 bg-[#b3412f]/10 text-[#b3412f] hover:bg-[#b3412f] hover:text-white";
    }
    return isDark
      ? "border-[rgba(201,163,91,0.3)] bg-[#302922] text-[#EEE0D6] hover:border-[#F2CA7B]"
      : "border-[rgba(59,110,168,0.28)] bg-[#fbf8f2] text-[#2e2a24] hover:border-[#3b6ea8]";
  };
  return (
    <section aria-label="Срез дня" className={sectionClassName}>
      <p className="text-xs uppercase opacity-60">Срез дня</p>
      <p className="mt-1 font-semibold">{question.text}</p>
      <p className="mt-1 text-xs opacity-60">
        Один короткий вопрос в день уточняет подборку книг и ваших книжных
        близнецов.
      </p>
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
            data-tone={optionTone(index)}
            className={`rounded-lg border px-3 py-2 text-left text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 ${optionClass(index)}`}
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

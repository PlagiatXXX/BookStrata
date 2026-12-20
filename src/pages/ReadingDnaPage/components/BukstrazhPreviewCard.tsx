import { ArrowRight, MessageCircle } from "lucide-react";
import type { DnaTheme } from "../ReadingDnaPage";

interface BukstrazhPreviewCardProps {
  theme: DnaTheme;
  onOpen: () => void;
}

const QUICK_QUESTIONS = [
  "Почему Дадзай — криптонит?",
  "Книга на выходные",
  "Спор с классиком",
] as const;

export function BukstrazhPreviewCard({ theme, onOpen }: BukstrazhPreviewCardProps) {
  const isDark = theme === "dark";

  return (
    <section
      aria-label="Букстраж"
      onClick={onOpen}
      className={`rounded-xl border p-4 cursor-pointer transition-colors ${
        isDark
          ? "bg-[#211A14] border-[rgba(201,163,91,0.3)] text-[#EEE0D6] hover:border-[rgba(201,163,91,0.55)]"
          : "bg-[#fffdf7] border-[rgba(59,110,168,0.28)] text-[#2e2a24] hover:border-[rgba(59,110,168,0.55)]"
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm sm:text-base font-bold leading-snug">
            Букстраж · Диалог о вашем ДНК
          </h3>
          <p
            className={`mt-1 text-xs leading-relaxed ${
              isDark ? "text-[#D1C5B3]" : "text-[#6f6553]"
            }`}
          >
            Ваш книжный собеседник готов обсудить вкус, любимых авторов и
            литературные парадоксы. Выберите вопрос или начните диалог.
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {QUICK_QUESTIONS.map((question) => (
          <button
            key={question}
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onOpen();
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
              isDark
                ? "border-[rgba(201,163,91,0.3)] bg-black/25 text-[#F2CA7B] hover:bg-[rgba(201,163,91,0.15)]"
                : "border-[rgba(59,110,168,0.28)] bg-white/80 text-[#8a5717] hover:bg-[rgba(59,110,168,0.1)]"
            }`}
          >
            <MessageCircle size={12} aria-hidden />
            <span>{question}</span>
          </button>
        ))}
      </div>

      <div
        className={`mt-3 inline-flex items-center gap-1.5 text-xs font-semibold ${
          isDark ? "text-[#F2CA7B]" : "text-[#8a5717]"
        }`}
      >
        <span>Открыть диалог</span>
        <ArrowRight size={12} aria-hidden />
      </div>
    </section>
  );
}

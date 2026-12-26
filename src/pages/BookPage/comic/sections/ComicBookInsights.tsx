// Смысловые блоки книги (Book.bookInsights) в стиле Pulp-Comic:
// глоссарий, модели и схемы, практикум, доказательная база, вопросы.
// Пустые секции не рендерятся; если пусто всё — компонент возвращает null.
import { useEffect, useRef, useState } from "react";
import { BookOpen, Check, Copy, ExternalLink, Lightbulb, ListChecks, Scale } from "lucide-react";
import {
  hasBookInsightEvidence,
  hasBookInsights,
  type BookInsights as BookInsightsData,
} from "@/lib/bookApi";
import { ComicButton, ComicPanel, ComicSectionTitle } from "../ui/ComicPrimitives";

export interface ComicBookInsightsProps {
  insights: BookInsightsData | null | undefined;
}

const PRACTICES_NOTE =
  "Упражнения — ориентир и повод попробовать, а не предписание: подстраивайте шаги под себя, а если вопрос касается здоровья, обсудите его со специалистом.";
const EVIDENCE_NOTE =
  "Здесь собрано, что подтверждает выводы книги и что их ограничивает. Оценка опирается на перечисленные источники — при сомнениях смотрите первоисточники.";

export function ComicBookInsights({ insights }: ComicBookInsightsProps) {
  const [copied, setCopied] = useState(false);
  const [copiedQuestion, setCopiedQuestion] = useState<number | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  if (!hasBookInsights(insights)) return null;

  const terms = insights.terms ?? [];
  const frameworks = insights.frameworks ?? [];
  const practices = insights.practices ?? [];
  const evidence = hasBookInsightEvidence(insights.evidence) ? insights.evidence : null;
  const questions = (insights.questions ?? []).slice(0, 3);

  const scheduleReset = (callback: () => void) => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(callback, 2000);
  };

  const handleCopyQuestions = async () => {
    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(questions.map((q, i) => `${i + 1}. ${q}`).join("\n"));
      setCopied(true);
      scheduleReset(() => setCopied(false));
    } catch {
      // Доступ к буферу может быть запрещён браузером — молча игнорируем
    }
  };

  const handleCopyQuestion = async (idx: number, question: string) => {
    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(question);
      setCopiedQuestion(idx);
      scheduleReset(() => setCopiedQuestion(null));
    } catch {
      // Доступ к буферу может быть запрещён браузером — молча игнорируем
    }
  };

  return (
    <section aria-label="Смысловые блоки книги" className="py-8 md:py-11">
      <div className="bpc-wrap space-y-10">
        {terms.length > 0 && (
          <div id="terms" className="scroll-mt-24">
            <ComicSectionTitle title="Глоссарий книги" />
            <div className="space-y-3 pt-1">
              {terms.map((item, idx) => (
                <details
                  key={`${item.term}-${idx}`}
                  className="group border-[3px] border-white/25 bg-(--bpc-ink)/80 p-4 transition-colors hover:border-(--bpc-yellow)"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 bpc-font-comic text-xs sm:text-[13px] text-(--bpc-yellow)">
                    <span className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {item.term}
                    </span>
                    <span
                      className="text-sm text-(--bpc-muted) transition-transform group-open:rotate-45"
                      aria-hidden="true"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-[13.5px] leading-relaxed text-(--bpc-body)">
                    {item.definition}
                  </p>
                  {item.context && (
                    <p className="mt-2 text-xs text-(--bpc-muted)">Контекст: {item.context}</p>
                  )}
                </details>
              ))}
            </div>
          </div>
        )}

        {frameworks.length > 0 && (
          <div id="frameworks" className="scroll-mt-24">
            <ComicSectionTitle title="Модели и схемы" />
            <div className="grid grid-cols-1 gap-6 pt-2 md:grid-cols-2">
              {frameworks.map((fw, idx) => (
                <ComicPanel key={`${fw.name}-${idx}`} num={idx + 1} accent="violet" tilt="nth">
                  <h3 className="mb-2 flex items-center gap-2 bpc-font-comic text-xs sm:text-[13px] text-(--bpc-yellow)">
                    <Lightbulb className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {fw.name}
                  </h3>
                  <p className="mb-3 text-[13.5px] leading-relaxed text-(--bpc-body)">
                    {fw.essence}
                  </p>
                  {fw.steps?.length > 0 && (
                    <ol className="list-decimal space-y-1.5 pl-5 text-[13.5px] text-(--bpc-body)">
                      {fw.steps.map((step, stepIdx) => (
                        <li key={stepIdx}>{step}</li>
                      ))}
                    </ol>
                  )}
                  {fw.useCase && (
                    <p className="mt-3 text-xs text-(--bpc-muted)">
                      Когда применить: {fw.useCase}
                    </p>
                  )}
                </ComicPanel>
              ))}
            </div>
          </div>
        )}

        {practices.length > 0 && (
          <div id="practices" className="scroll-mt-24">
            <ComicSectionTitle title="Практикум" />
            <div className="space-y-4 pt-1">
              {practices.map((practice, idx) => (
                <ComicPanel key={`${practice.title}-${idx}`} accent="magenta" tilt="nth">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 bpc-font-comic text-xs sm:text-[13px] text-(--bpc-yellow)">
                      <ListChecks className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {practice.title}
                    </h3>
                    {practice.duration && (
                      <span className="border-2 border-white/30 bg-black/35 px-2.5 py-0.5 bpc-font-comic text-[10px] text-(--bpc-body)">
                        {practice.duration}
                      </span>
                    )}
                  </div>
                  {practice.steps?.length > 0 && (
                    <ol className="list-decimal space-y-1.5 pl-5 text-[13.5px] text-(--bpc-body)">
                      {practice.steps.map((step, stepIdx) => (
                        <li key={stepIdx}>{step}</li>
                      ))}
                    </ol>
                  )}
                  {practice.effect && (
                    <p className="mt-3 text-[13.5px] text-(--bpc-muted)">
                      Эффект: {practice.effect}
                    </p>
                  )}
                </ComicPanel>
              ))}
            </div>
            <p className="mt-3 text-xs text-(--bpc-muted)">{PRACTICES_NOTE}</p>
          </div>
        )}

        {evidence && (
          <div id="evidence" className="scroll-mt-24">
            <ComicSectionTitle title="Насколько это доказательно" />
            <ComicPanel accent="yellow" hoverable={false} className="mt-2">
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <Scale className="h-4 w-4 shrink-0 text-(--bpc-yellow)" aria-hidden="true" />
                {evidence.strength && (
                  <span className="border-2 border-(--bpc-yellow) bg-(--bpc-yellow)/15 px-2.5 py-0.5 bpc-font-comic text-[10px] text-(--bpc-yellow)">
                    {evidence.strength}
                  </span>
                )}
                {evidence.checkedAt && (
                  <span className="text-xs text-(--bpc-muted)">Проверено: {evidence.checkedAt}</span>
                )}
              </div>
              {evidence.summary && (
                <p className="mb-4 text-[13.5px] leading-relaxed text-(--bpc-body)">
                  {evidence.summary}
                </p>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {evidence.supports?.length > 0 && (
                  <div>
                    <h3 className="mb-2 bpc-font-comic text-[11px] text-[#7fe0ac]">
                      Подтверждает
                    </h3>
                    <ul className="list-disc space-y-1 pl-4 text-[13.5px] text-(--bpc-body)">
                      {evidence.supports.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {evidence.limitations?.length > 0 && (
                  <div>
                    <h3 className="mb-2 bpc-font-comic text-[11px] text-(--bpc-yellow)">
                      Ограничения
                    </h3>
                    <ul className="list-disc space-y-1 pl-4 text-[13.5px] text-(--bpc-body)">
                      {evidence.limitations.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {evidence.critique?.length > 0 && (
                  <div>
                    <h3 className="mb-2 bpc-font-comic text-[11px] text-[#ff7aa2]">Критика</h3>
                    <ul className="list-disc space-y-1 pl-4 text-[13.5px] text-(--bpc-body)">
                      {evidence.critique.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {evidence.sources?.length > 0 && (
                <div className="mt-4 border-t-2 border-dashed border-white/20 pt-4">
                  <h3 className="mb-2 bpc-font-comic text-[11px] text-(--bpc-muted)">
                    Источники
                  </h3>
                  <ul className="space-y-1.5">
                    {evidence.sources.map((source, idx) => (
                      <li key={idx}>
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-[13.5px] text-(--bpc-yellow) underline-offset-4 hover:underline"
                        >
                          {source.title}
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </ComicPanel>
            <p className="mt-3 text-xs text-(--bpc-muted)">{EVIDENCE_NOTE}</p>
          </div>
        )}

        {questions.length > 0 && (
          <div id="questions" className="scroll-mt-24">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <ComicSectionTitle
                title="Вопросы для размышления"
                sub="Три главных вопроса для обсуждения"
              />
              <ComicButton variant="mini" onClick={handleCopyQuestions} className="mb-4">
                {copied ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {copied ? "Скопировано" : "Скопировать все"}
              </ComicButton>
            </div>

            <div className="grid gap-5 pt-2 md:grid-cols-3">
              {questions.map((question, idx) => {
                const isCopied = copiedQuestion === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => void handleCopyQuestion(idx, question)}
                    aria-label={`Скопировать вопрос ${idx + 1}: ${question}`}
                    className={`group relative flex h-full flex-col justify-between overflow-hidden border-[3px] p-5 text-left transition-transform duration-200 hover:-translate-y-1 ${
                      isCopied
                        ? "border-(--bpc-yellow) bg-(--bpc-yellow)/10"
                        : "border-white/25 bg-(--bpc-ink)/80 hover:border-(--bpc-yellow)"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-2 -top-4 bpc-font-comic text-[5rem] leading-none text-white/5"
                    >
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="relative z-10 text-[13.5px] leading-relaxed text-(--bpc-body)">
                      {question}
                    </span>
                    <span className="relative z-10 mt-5 inline-flex items-center gap-1.5 bpc-font-comic text-[10px] text-(--bpc-muted) group-hover:text-(--bpc-yellow)">
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Скопировано
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Нажми, чтобы скопировать
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

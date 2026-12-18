// src/pages/BookPage/BookInsights.tsx
// Публичный рендер смысловых блоков книги (Book.bookInsights):
// глоссарий, модели и схемы, практикум, доказательная база, вопросы.
// Пустые секции не рендерятся; если пусто всё — компонент возвращает null.
import { useEffect, useRef, useState } from "react";
import { BookOpen, Check, Copy, ExternalLink, Lightbulb, ListChecks, Scale } from "lucide-react";
import {
  hasBookInsightEvidence,
  hasBookInsights,
  type BookInsights as BookInsightsData,
} from "@/lib/bookApi";

export interface BookInsightsProps {
  insights: BookInsightsData | null | undefined;
  className?: string;
}

const DISCLAIMER =
  "Материал носит информационный характер и не заменяет консультацию специалиста.";

export function BookInsights({ insights, className }: BookInsightsProps) {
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
    <div className={`space-y-8 ${className ?? ""}`}>
      {terms.length > 0 && (
        <section id="terms" aria-labelledby="book-insights-terms-heading">
          <h2
            id="book-insights-terms-heading"
            className="mb-4 flex items-center gap-2 bp-display text-white tracking-[0.15em] uppercase text-lg md:text-xl"
          >
            <BookOpen className="h-4 w-4 text-(--bp-primary)" aria-hidden="true" />
            Глоссарий книги
          </h2>
          <div className="space-y-3">
            {terms.map((item, idx) => (
              <details
                key={`${item.term}-${idx}`}
                className="group rounded-xl border border-white/8 bg-black/40 p-4 backdrop-blur-xl transition-colors hover:border-white/20"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-white/90">
                  <span>{item.term}</span>
                  <span className="text-xs text-white/40 transition-transform group-open:rotate-45" aria-hidden="true">
                    +
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-white/75">{item.definition}</p>
                {item.context && (
                  <p className="mt-2 text-xs text-white/50">Контекст: {item.context}</p>
                )}
              </details>
            ))}
          </div>
        </section>
      )}

      {frameworks.length > 0 && (
        <section id="frameworks" aria-labelledby="book-insights-frameworks-heading">
          <h2
            id="book-insights-frameworks-heading"
            className="mb-4 flex items-center gap-2 bp-display text-white tracking-[0.15em] uppercase text-lg md:text-xl"
          >
            <Lightbulb className="h-4 w-4 text-(--bp-primary)" aria-hidden="true" />
            Модели и схемы
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {frameworks.map((fw, idx) => (
              <div
                key={`${fw.name}-${idx}`}
                className="rounded-xl border border-white/8 bg-black/40 p-5 backdrop-blur-xl transition-colors hover:border-white/20"
              >
                <div className="mb-2 flex items-start gap-3">
                  <span className="text-xs font-semibold text-(--bp-primary)">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <h3 className="text-sm font-semibold text-white/90">{fw.name}</h3>
                </div>
                <p className="mb-3 text-sm leading-relaxed text-white/75">{fw.essence}</p>
                {fw.steps?.length > 0 && (
                  <ol className="list-decimal space-y-1.5 pl-5 text-sm text-white/70">
                    {fw.steps.map((step, stepIdx) => (
                      <li key={stepIdx}>{step}</li>
                    ))}
                  </ol>
                )}
                {fw.useCase && (
                  <p className="mt-3 text-xs text-white/50">Когда применить: {fw.useCase}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {practices.length > 0 && (
        <section id="practices" aria-labelledby="book-insights-practices-heading">
          <h2
            id="book-insights-practices-heading"
            className="mb-4 flex items-center gap-2 bp-display text-white tracking-[0.15em] uppercase text-lg md:text-xl"
          >
            <ListChecks className="h-4 w-4 text-(--bp-primary)" aria-hidden="true" />
            Практикум
          </h2>
          <div className="space-y-4">
            {practices.map((practice, idx) => (
              <div
                key={`${practice.title}-${idx}`}
                className="rounded-xl border border-white/8 bg-black/40 p-5 backdrop-blur-xl transition-colors hover:border-white/20"
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white/90">{practice.title}</h3>
                  {practice.duration && (
                    <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/70">
                      {practice.duration}
                    </span>
                  )}
                </div>
                {practice.steps?.length > 0 && (
                  <ol className="list-decimal space-y-1.5 pl-5 text-sm text-white/70">
                    {practice.steps.map((step, stepIdx) => (
                      <li key={stepIdx}>{step}</li>
                    ))}
                  </ol>
                )}
                {practice.effect && (
                  <p className="mt-3 text-sm text-white/60">Эффект: {practice.effect}</p>
                )}
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-white/45">{DISCLAIMER}</p>
        </section>
      )}

      {evidence && (
        <section id="evidence" aria-labelledby="book-insights-evidence-heading">
          <h2
            id="book-insights-evidence-heading"
            className="mb-4 flex items-center gap-2 bp-display text-white tracking-[0.15em] uppercase text-lg md:text-xl"
          >
            <Scale className="h-4 w-4 text-(--bp-primary)" aria-hidden="true" />
            Насколько это доказательно
          </h2>
          <div className="rounded-xl border border-white/8 bg-black/40 p-5 backdrop-blur-xl">
            <div className="mb-3 flex flex-wrap items-center gap-3">
              {evidence.strength && (
                <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs font-medium text-amber-300">
                  {evidence.strength}
                </span>
              )}
              {evidence.checkedAt && (
                <span className="text-xs text-white/50">Проверено: {evidence.checkedAt}</span>
              )}
            </div>
            {evidence.summary && (
              <p className="mb-4 text-sm leading-relaxed text-white/80">{evidence.summary}</p>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {evidence.supports?.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                    Подтверждает
                  </h3>
                  <ul className="list-disc space-y-1 pl-4 text-sm text-white/70">
                    {evidence.supports.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
              {evidence.limitations?.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
                    Ограничения
                  </h3>
                  <ul className="list-disc space-y-1 pl-4 text-sm text-white/70">
                    {evidence.limitations.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
              {evidence.critique?.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-rose-400">
                    Критика
                  </h3>
                  <ul className="list-disc space-y-1 pl-4 text-sm text-white/70">
                    {evidence.critique.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {evidence.sources?.length > 0 && (
              <div className="mt-4 border-t border-white/5 pt-4">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-white/50">
                  Источники
                </h3>
                <ul className="space-y-1.5">
                  {evidence.sources.map((source, idx) => (
                    <li key={idx}>
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm text-(--bp-primary) underline-offset-4 hover:underline"
                      >
                        {source.title}
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <p className="mt-3 text-xs text-white/45">{DISCLAIMER}</p>
        </section>
      )}

      {questions.length > 0 && (
        <section id="questions" aria-labelledby="book-insights-questions-heading">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                id="book-insights-questions-heading"
                className="flex items-center gap-2 bp-display text-white tracking-[0.15em] uppercase text-lg md:text-xl"
              >
                Вопросы для размышления
              </h2>
              <p className="mt-1 text-xs text-white/50">
                Три главных вопроса для обсуждения
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyQuestions}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/75 transition-colors hover:border-white/25 hover:text-white cursor-pointer"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copied ? "Скопировано" : "Скопировать все"}
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {questions.map((question, idx) => {
              const isCopied = copiedQuestion === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => void handleCopyQuestion(idx, question)}
                  aria-label={`Скопировать вопрос ${idx + 1}: ${question}`}
                  className={`group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border p-5 text-left backdrop-blur-xl transition-all duration-300 cursor-pointer ${
                    isCopied
                      ? "border-(--bp-primary)/60 bg-(--bp-primary)/10 shadow-[0_0_30px_-10px_var(--bp-primary)]"
                      : "border-white/8 bg-black/40 hover:-translate-y-1 hover:border-(--bp-primary)/40 hover:bg-white/[0.04]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-2 -top-4 text-[5.5rem] font-black leading-none text-white/5 transition-colors group-hover:text-(--bp-primary)/10"
                  >
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span
                    aria-hidden="true"
                    className="mb-3 text-2xl leading-none text-(--bp-primary)/70"
                  >
                    «
                  </span>
                  <span className="relative z-10 text-sm leading-relaxed text-white/85">
                    {question}
                  </span>
                  <span className="relative z-10 mt-5 inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-white/45 transition-colors group-hover:text-white/70">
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
        </section>
      )}
    </div>
  );
}

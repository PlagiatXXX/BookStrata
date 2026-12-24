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

/**
 * Примечания по смыслу блока, а не одна универсальная заглушка: практикум —
 * это упражнения, доказательность — про источники. Обе фразы не обещают
 * медицинских или научных гарантий.
 */
const PRACTICES_NOTE =
  "Упражнения — ориентир и повод попробовать, а не предписание: подстраивайте шаги под себя, а если вопрос касается здоровья, обсудите его со специалистом.";
const EVIDENCE_NOTE =
  "Здесь собрано, что подтверждает выводы книги и что их ограничивает. Оценка опирается на перечисленные источники — при сомнениях смотрите первоисточники.";

const CARD =
  "rounded-[24px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container)/60 backdrop-blur-xl";
const INNER =
  "rounded-[16px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container-low)/75 p-4";

/** Суммарная длина текста колонок доказательности, после которой блок сворачивается. */
const EVIDENCE_COLLAPSE_THRESHOLD = 300;

export function BookInsights({ insights, className }: BookInsightsProps) {
  const [copied, setCopied] = useState(false);
  const [copiedQuestion, setCopiedQuestion] = useState<number | null>(null);
  const [evidenceExpanded, setEvidenceExpanded] = useState(false);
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

  const evidenceColumns = evidence
    ? [
        { key: "supports", title: "Подтверждает", tone: "text-(--bp-success)", items: evidence.supports ?? [] },
        { key: "limitations", title: "Ограничения", tone: "text-(--bp-warning)", items: evidence.limitations ?? [] },
        { key: "critique", title: "Критика", tone: "text-(--bp-error)", items: evidence.critique ?? [] },
      ].filter((column) => column.items.length > 0)
    : [];
  const evidenceCharCount = evidenceColumns.reduce(
    (sum, column) => sum + column.items.reduce((acc, item) => acc + item.length, 0),
    0,
  );
  const canCollapseEvidence = evidenceCharCount > EVIDENCE_COLLAPSE_THRESHOLD;
  const isEvidenceCollapsed = canCollapseEvidence && !evidenceExpanded;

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
    <div className={`flex flex-col gap-5 ${className ?? ""}`}>
      {terms.length > 0 && (
        <section
          id="terms"
          aria-labelledby="book-insights-terms-heading"
          className={`${CARD} flex flex-col gap-4 p-4 md:p-6`}
        >
          <h2
            id="book-insights-terms-heading"
            className="bp-font-headline text-[28px] font-semibold leading-[34px] text-(--bp-on-surface)"
          >
            Глоссарий книги
          </h2>
          <div
            className="grid items-start gap-2.5"
            style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))" }}
          >
            {terms.map((item, idx) => (
              <details key={`${item.term}-${idx}`} className={INNER}>
                <summary className="cursor-pointer bp-font-title text-[16px] font-bold leading-6 text-(--bp-primary)">
                  {item.term}
                </summary>
                <p className="mt-2 bp-font-body text-[14px] leading-[21px] text-(--bp-on-surface)">
                  {item.definition}
                </p>
              </details>
            ))}
          </div>
        </section>
      )}

      {frameworks.length > 0 && (
        <section
          id="frameworks"
          aria-labelledby="book-insights-frameworks-heading"
          className={`${CARD} flex flex-col gap-4 p-4 md:p-6`}
        >
          <h2
            id="book-insights-frameworks-heading"
            className="flex items-center gap-2 bp-font-headline text-[28px] font-semibold leading-[34px] text-(--bp-on-surface)"
          >
            <Lightbulb className="h-5 w-5 text-(--bp-primary)" aria-hidden="true" />
            Модели и схемы
          </h2>
          <div
            className="grid gap-3"
            style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))" }}
          >
            {frameworks.map((fw, idx) => (
              <div key={`${fw.name}-${idx}`} className={`${INNER} flex flex-col gap-2.5`}>
                <span className="bp-font-mono text-[12px] font-semibold text-(--bp-primary)">
                  МОДЕЛЬ #{String(idx + 1).padStart(2, "0")}
                </span>
                <h3 className="bp-font-title text-[16px] font-bold leading-6 text-(--bp-on-surface)">
                  {fw.name}
                </h3>
                <p className="bp-font-body text-[14px] leading-[21px] text-(--bp-on-surface-variant)">
                  {fw.essence}
                </p>
                {fw.steps?.length > 0 && (
                  <ul className="list-disc space-y-1 pl-4 bp-font-body text-[14px] leading-[21px] text-(--bp-on-surface-variant)">
                    {fw.steps.map((step, stepIdx) => (
                      <li key={stepIdx}>{step}</li>
                    ))}
                  </ul>
                )}
                {fw.useCase && (
                  <p className="pt-1 bp-font-body text-[12px] leading-4 text-(--bp-primary)">
                    Когда применить: {fw.useCase}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {(practices.length > 0 || evidence) && (
        <div
          className={`grid grid-cols-1 gap-5 ${
            practices.length > 0 && evidence ? "lg:grid-cols-2" : ""
          }`}
        >
          {practices.length > 0 && (
            <section id="practices" aria-labelledby="book-insights-practices-heading" className={`${CARD} flex flex-col gap-3 p-4 md:p-6`}>
              <h2
                id="book-insights-practices-heading"
                className="flex items-center gap-2 bp-font-headline text-[28px] font-semibold leading-[34px] text-(--bp-on-surface)"
              >
                <ListChecks className="h-5 w-5 text-(--bp-primary)" aria-hidden="true" />
                Практикум
              </h2>
              {practices.map((practice, idx) => (
                <div key={`${practice.title}-${idx}`} className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="bp-font-title text-[16px] font-bold leading-6 text-(--bp-primary)">
                      {practice.title}
                    </h3>
                    {practice.duration && (
                      <span className="rounded-full bg-(--bp-primary-container) px-2.5 py-0.5 bp-font-mono text-[12px] font-semibold text-(--bp-on-primary-container)">
                        {practice.duration}
                      </span>
                    )}
                  </div>
                  {practice.steps?.length > 0 && (
                    <ol className="list-decimal space-y-1.5 pl-5 bp-font-body text-[14px] leading-[21px] text-(--bp-on-surface-variant)">
                      {practice.steps.map((step, stepIdx) => (
                        <li key={stepIdx}>{step}</li>
                      ))}
                    </ol>
                  )}
                  {practice.effect && (
                    <p className="bp-font-body text-[14px] leading-[21px] text-(--bp-success)">
                      Эффект: {practice.effect}
                    </p>
                  )}
                </div>
              ))}
              <p className="bp-font-body text-[12px] leading-4 text-(--bp-outline)">
                {PRACTICES_NOTE}
              </p>
            </section>
          )}

          {evidence && (
            <section id="evidence" aria-labelledby="book-insights-evidence-heading" className={`${CARD} flex flex-col gap-3 p-4 md:p-6`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2
                  id="book-insights-evidence-heading"
                  className="flex items-center gap-2 bp-font-headline text-[28px] font-semibold leading-[34px] text-(--bp-on-surface)"
                >
                  <Scale className="h-5 w-5 text-(--bp-primary)" aria-hidden="true" />
                  Насколько это доказательно
                </h2>
                {evidence.strength && (
                  <span className="rounded-full bg-(--bp-surface-container-high) px-2.5 py-0.5 bp-font-label text-[12px] font-bold text-(--bp-warning)">
                    {evidence.strength}
                  </span>
                )}
              </div>
              {evidence.checkedAt && (
                <p className="bp-font-body text-[13px] leading-[18px] text-(--bp-on-surface-variant)">
                  Дата проверки: {evidence.checkedAt}
                </p>
              )}
              {evidence.summary && (
                <p className="bp-font-body max-w-[76ch] text-[15px] leading-[23px] text-(--bp-on-surface-variant) md:text-[16px] md:leading-[24px]">
                  {evidence.summary}
                </p>
              )}

              {evidenceColumns.length > 0 && (
                <div>
                  <div className="relative">
                    <div
                      id="book-insights-evidence-columns"
                      className={`grid grid-cols-1 gap-2 text-[14px] sm:grid-cols-3 md:gap-3 md:text-[15px] ${
                        isEvidenceCollapsed ? "max-h-[200px] overflow-hidden" : ""
                      }`}
                    >
                      {evidenceColumns.map((column) => (
                        <div
                          key={column.key}
                          className="rounded-[12px] bg-(--bp-surface-container-low)/70 p-3"
                        >
                          <strong className={`mb-1.5 block ${column.tone}`}>{column.title}</strong>
                          <ul className="list-disc space-y-1 pl-4 bp-font-body leading-[21px] text-(--bp-on-surface-variant) md:leading-[22px]">
                            {column.items.map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                    {isEvidenceCollapsed && (
                      <div
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-(--bp-surface-container) to-transparent"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  {canCollapseEvidence && (
                    <button
                      type="button"
                      aria-expanded={evidenceExpanded}
                      aria-controls="book-insights-evidence-columns"
                      onClick={() => setEvidenceExpanded((value) => !value)}
                      className="mt-2 bp-font-label text-[12px] font-semibold text-(--bp-primary) underline-offset-4 hover:underline focus-visible:underline"
                    >
                      {evidenceExpanded ? "Свернуть" : "Показать полностью"}
                    </button>
                  )}
                </div>
              )}

              {evidence.sources?.length > 0 && (
                <div className="border-t border-(--bp-outline-variant)/60 pt-3">
                  <h3 className="mb-2 bp-font-label text-[12px] font-bold uppercase tracking-[0.04em] text-(--bp-on-surface-variant)">
                    Источники
                  </h3>
                  <ul className="space-y-1.5">
                    {evidence.sources.map((source, idx) => (
                      <li key={idx}>
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 bp-font-body text-[14px] leading-[20px] text-(--bp-primary) underline-offset-4 hover:underline"
                        >
                          {source.title}
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="bp-font-body text-[12px] leading-4 text-(--bp-outline)">
                {EVIDENCE_NOTE}
              </p>
            </section>
          )}
        </div>
      )}

      {questions.length > 0 && (
        <section id="questions" aria-labelledby="book-insights-questions-heading" className={`${CARD} flex flex-col gap-4 p-4 md:p-6`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              id="book-insights-questions-heading"
              className="flex items-center gap-2 bp-font-headline text-[28px] font-semibold leading-[34px] text-(--bp-on-surface)"
            >
              <BookOpen className="h-5 w-5 text-(--bp-primary)" aria-hidden="true" />
              Вопросы для размышления
            </h2>
            <button
              type="button"
              onClick={handleCopyQuestions}
              className="inline-flex items-center gap-1.5 rounded-[12px] border border-(--bp-outline-variant) bg-(--bp-surface-container-high) px-3 py-1.5 bp-font-label text-[12px] font-bold text-(--bp-on-surface) transition-colors hover:border-(--bp-primary)"
            >
              {copied ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              {copied ? "Скопировано" : "Скопировать все"}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {questions.map((question, idx) => {
              const isCopied = copiedQuestion === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => void handleCopyQuestion(idx, question)}
                  aria-label={`Скопировать вопрос ${idx + 1}: ${question}`}
                  className={`flex h-full flex-col justify-between gap-3 rounded-[16px] border p-4 text-left transition-colors cursor-pointer ${
                    isCopied
                      ? "border-(--bp-primary) bg-(--bp-primary)/10"
                      : "border-(--bp-outline-variant)/60 bg-(--bp-surface-container-low)/75 hover:border-(--bp-primary)"
                  }`}
                >
                  <span className="bp-font-body text-[14px] leading-[21px] text-(--bp-on-surface)">
                    {question}
                  </span>
                  <span className="inline-flex items-center gap-1 self-end bp-font-label text-[12px] font-bold text-(--bp-primary)">
                    {isCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Скопировано
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Копировать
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

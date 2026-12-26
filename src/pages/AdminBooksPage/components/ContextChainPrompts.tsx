// src/pages/AdminBooksPage/components/ContextChainPrompts.tsx
// Три шага работы с рубрикой «За страницами книги»: генерация фактов с
// источниками → независимый фактчек → итоговое ревью. Каждый шаг даёт готовый
// промпт по кнопке «Копировать» и поле, куда редактор вставляет JSON модели.
// Промпты для описания и лонгрида сюда не входят — они живут отдельно.
import { useState } from "react";
import { Check, ChevronDown, ChevronUp, Copy, Sparkles, Wand2 } from "lucide-react";
import type {
  ContextChainItem,
  ContextReviewConclusion,
} from "@/lib/adminBooksApi";
import { PasteFromClipboardButton } from "./PasteFromClipboardButton";
import {
  buildFactCheckPrompt,
  buildFactsPrompt,
  buildFinalReviewPrompt,
  factsToJson,
  parseFactsJson,
  parseReviewJson,
  reviewConclusion,
} from "./contextPrompts";

const CONCLUSION_LABELS: Record<string, string> = {
  ready: "готово к утверждению",
  attention_needed: "требует внимания",
  fix_required: "требует исправлений",
  unverified: "не удалось проверить",
};

export interface ContextChainPromptsProps {
  bookTitle: string;
  bookAuthor: string | null;
  genre: string | null;
  tags: string[];
  description: string | null;
  /** Текущая рубрика в редакторе — источник для подстановки и применения */
  items: ContextChainItem[];
  /** Применить разобранный JSON к редактору рубрики */
  onApply: (items: ContextChainItem[]) => void;
  /** Сообщить редактору об ошибке проверки (показывается и в редакторе) */
  onError: (error: string | null) => void;
  /** Заключение ревью из ответа этапа 3 — сохраняется вместе с карточкой */
  onConclusion?: (conclusion: ContextReviewConclusion | null) => void;
}

const COPY_CLASS =
  "flex shrink-0 items-center gap-1 rounded px-2 py-1 text-xs text-(--accent-main) hover:bg-(--accent-main)/10 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed";
const TEXTAREA_CLASS =
  "w-full resize-y rounded-lg border border-(--ink-3) bg-(--bg-0) px-3 py-2 font-mono text-xs text-(--ink-0) outline-none focus:border-(--accent-main)";

export function ContextChainPrompts({
  bookTitle,
  bookAuthor,
  genre,
  tags,
  description,
  items,
  onApply,
  onError,
  onConclusion,
}: ContextChainPromptsProps) {
  const [expanded, setExpanded] = useState(false);
  const [showPrompt, setShowPrompt] = useState<1 | 2 | 3 | null>(null);
  const [copiedStep, setCopiedStep] = useState<1 | 2 | 3 | null>(null);
  const [factsInput, setFactsInput] = useState("");
  const [reportInput, setReportInput] = useState("");
  const [reviewInput, setReviewInput] = useState("");
  const [factsError, setFactsError] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const book = { title: bookTitle, author: bookAuthor, genre, tags, description };

  // Для шагов 2–3 нужен разобранный массив: иначе промпт нечего проверять
  const parsedFacts = factsInput.trim() ? parseFactsJson(factsInput) : null;
  const factsParseError =
    parsedFacts && "error" in parsedFacts ? parsedFacts.error : null;
  const currentItems = items.filter(
    (item) => item.title.trim() || item.text.trim(),
  );
  // Вставленный JSON важнее редактора: если он битый — не подменяем его
  // текущей рубрикой молча, иначе проверять будем не то, что просили.
  const factsForPrompt =
    parsedFacts && "items" in parsedFacts
      ? parsedFacts.items
      : factsParseError
        ? []
        : currentItems;

  const factsPrompt = buildFactsPrompt(book);
  const factCheckPrompt = buildFactCheckPrompt(book, factsForPrompt);
  const reviewPrompt = buildFinalReviewPrompt(book, factsForPrompt, reportInput);

  const copy = async (step: 1 | 2 | 3, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedStep(step);
      window.setTimeout(() => setCopiedStep(null), 2000);
    } catch {
      // приватный режим / нет доступа к буферу — текст виден в раскрытом промпте
    }
  };

  const applyFacts = () => {
    const result = parseFactsJson(factsInput);
    if ("error" in result) {
      setFactsError(result.error);
      onError(result.error);
      return;
    }
    setFactsError(null);
    onError(null);
    onApply(result.items);
  };

  const applyReview = () => {
    const result = parseReviewJson(reviewInput);
    if ("error" in result) {
      setReviewError(result.error);
      onError(result.error);
      return;
    }
    setReviewError(null);
    onError(null);
    onApply(result.items);
    const parsedConclusion = reviewConclusion(reviewInput);
    if (
      parsedConclusion === "ready" ||
      parsedConclusion === "attention_needed" ||
      parsedConclusion === "fix_required" ||
      parsedConclusion === "unverified"
    ) {
      onConclusion?.(parsedConclusion);
    }
  };

  const conclusion = reviewInput.trim() ? reviewConclusion(reviewInput) : null;

  return (
    <div className="mt-3 rounded-lg border border-(--ink-3) bg-(--bg-0)">
      <div className="flex items-center gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          className="flex flex-1 items-center gap-2 rounded px-1 py-0.5 -ml-1 text-left text-sm font-medium text-(--ink-0) transition-colors hover:bg-(--ink-3)/30 cursor-pointer"
        >
          <Sparkles className="h-4 w-4 text-amber-400" />
          <span>Промпты рубрики: факты → фактчек → ревью</span>
          <span className="ml-auto text-(--ink-2)">
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
        </button>
      </div>

      {expanded && (
        <div className="space-y-4 border-t border-(--ink-3) px-3 py-3">
          {/* ── Шаг 1. Факты со источниками ── */}
          <section aria-label="Шаг 1. Факты со источниками" className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-(--ink-0)">
                1. Факты со источниками
              </h4>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowPrompt(showPrompt === 1 ? null : 1)}
                  className="rounded px-2 py-1 text-[11px] text-(--ink-1) hover:bg-(--ink-3) cursor-pointer"
                >
                  {showPrompt === 1 ? "Скрыть промпт" : "Показать промпт"}
                </button>
                <button
                  type="button"
                  onClick={() => void copy(1, factsPrompt)}
                  className={COPY_CLASS}
                >
                  {copiedStep === 1 ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Скопировано
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Копировать промпт
                    </>
                  )}
                </button>
              </div>
            </div>
            <p className="text-[11px] text-(--ink-2)">
              Промпт просит у модели до 6 фактов и одну цитату с источниками.
              Вставь её ответ в поле ниже и нажми «Применить».
            </p>
            {showPrompt === 1 && (
              <pre className="max-h-60 overflow-auto rounded-md border border-(--ink-3) bg-black/30 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-(--ink-1)">
                {factsPrompt}
              </pre>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="context-facts-json" className="text-[11px] font-semibold text-(--ink-0)">
                JSON фактов от модели
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFactsInput(factsToJson(items));
                    setFactsError(null);
                  }}
                  className="rounded px-1.5 py-1 text-[11px] text-(--ink-1) hover:bg-(--ink-3) cursor-pointer"
                >
                  Взять текущую рубрику
                </button>
                <PasteFromClipboardButton
                  fieldName="JSON фактов"
                  onText={(text) => {
                    setFactsInput(text);
                    setFactsError(null);
                  }}
                />
              </div>
            </div>
            <textarea
              id="context-facts-json"
              rows={6}
              value={factsInput}
              onChange={(event) => {
                setFactsInput(event.target.value);
                setFactsError(null);
              }}
              placeholder={'[\n  { "icon": "history_edu", "title": "…", "text": "…", "sources": [{ "title": "…", "url": "https://…" }] }\n]'}
              className={TEXTAREA_CLASS}
            />
            {factsError && (
              <p role="alert" className="text-[11px] text-red-400">
                {factsError}
              </p>
            )}
            <button
              type="button"
              onClick={applyFacts}
              disabled={!factsInput.trim()}
              className="flex items-center gap-1 rounded-lg bg-(--accent-main) px-2.5 py-1.5 text-xs font-medium text-(--bg-0) hover:opacity-90 disabled:opacity-40 cursor-pointer"
            >
              <Wand2 className="h-3.5 w-3.5" /> Применить к рубрике
            </button>
          </section>

          {/* ── Шаг 2. Независимый фактчек ── */}
          <section
            aria-label="Шаг 2. Проверка фактов"
            className="space-y-2 border-t border-(--ink-3) pt-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-(--ink-0)">
                2. Проверка фактов (фактчекер)
              </h4>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowPrompt(showPrompt === 2 ? null : 2)}
                  className="rounded px-2 py-1 text-[11px] text-(--ink-1) hover:bg-(--ink-3) cursor-pointer"
                >
                  {showPrompt === 2 ? "Скрыть промпт" : "Показать промпт"}
                </button>
                <button
                  type="button"
                  onClick={() => void copy(2, factCheckPrompt)}
                  disabled={factsForPrompt.length === 0}
                  className={COPY_CLASS}
                >
                  {copiedStep === 2 ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Скопировано
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Копировать промпт
                    </>
                  )}
                </button>
              </div>
            </div>
            <p className="text-[11px] text-(--ink-2)">
              {factsParseError
                ? "В JSON фактов ошибка — поправь его на шаге 1, иначе проверять нечего."
                : factsForPrompt.length === 0
                  ? "Сначала вставь или собери факты на шаге 1 — проверять пока нечего."
                  : `В промпт автоматически подставлены ${factsForPrompt.length} блок(а) рубрики и список источников.`}
            </p>
            {showPrompt === 2 && (
              <pre className="max-h-60 overflow-auto rounded-md border border-(--ink-3) bg-black/30 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-(--ink-1)">
                {factCheckPrompt}
              </pre>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="context-factcheck-json"
                className="text-[11px] font-semibold text-(--ink-0)"
              >
                Отчёт фактчекера (JSON)
              </label>
              <PasteFromClipboardButton
                fieldName="Отчёт фактчекера"
                onText={(text) => setReportInput(text)}
              />
            </div>
            <textarea
              id="context-factcheck-json"
              rows={5}
              value={reportInput}
              onChange={(event) => setReportInput(event.target.value)}
              placeholder={'{ "summary": "…", "issues": [ … ], "sections": [ … ] }'}
              className={TEXTAREA_CLASS}
            />
          </section>

          {/* ── Шаг 3. Итоговое ревью ── */}
          <section
            aria-label="Шаг 3. Итоговое ревью"
            className="space-y-2 border-t border-(--ink-3) pt-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-(--ink-0)">
                3. Итоговое ревью
              </h4>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowPrompt(showPrompt === 3 ? null : 3)}
                  className="rounded px-2 py-1 text-[11px] text-(--ink-1) hover:bg-(--ink-3) cursor-pointer"
                >
                  {showPrompt === 3 ? "Скрыть промпт" : "Показать промпт"}
                </button>
                <button
                  type="button"
                  onClick={() => void copy(3, reviewPrompt)}
                  disabled={!reportInput.trim() || factsForPrompt.length === 0}
                  className={COPY_CLASS}
                >
                  {copiedStep === 3 ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Скопировано
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Копировать промпт
                    </>
                  )}
                </button>
              </div>
            </div>
            <p className="text-[11px] text-(--ink-2)">
              Главред видит факты и отчёт фактчекера, вносит только подтверждённые
              правки и возвращает исправленный массив в поле «facts».
            </p>
            {showPrompt === 3 && (
              <pre className="max-h-60 overflow-auto rounded-md border border-(--ink-3) bg-black/30 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-(--ink-1)">
                {reviewPrompt}
              </pre>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="context-review-json"
                className="text-[11px] font-semibold text-(--ink-0)"
              >
                Итоговый JSON после ревью
              </label>
              <div className="flex items-center gap-2">
                {conclusion && (
                  <span className="rounded bg-(--ink-3) px-1.5 py-0.5 text-[10px] text-(--ink-0)">
                    заключение: {CONCLUSION_LABELS[conclusion] ?? conclusion}
                  </span>
                )}
                <PasteFromClipboardButton
                  fieldName="Итоговый JSON ревью"
                  onText={(text) => {
                    setReviewInput(text);
                    setReviewError(null);
                  }}
                />
              </div>
            </div>
            <textarea
              id="context-review-json"
              rows={5}
              value={reviewInput}
              onChange={(event) => {
                setReviewInput(event.target.value);
                setReviewError(null);
              }}
              placeholder={'{ "verdicts": [ … ], "remainingIssues": [ … ], "facts": [ … ], "conclusion": "ready" }'}
              className={TEXTAREA_CLASS}
            />
            {reviewError && (
              <p role="alert" className="text-[11px] text-red-400">
                {reviewError}
              </p>
            )}
            <button
              type="button"
              onClick={applyReview}
              disabled={!reviewInput.trim()}
              className="flex items-center gap-1 rounded-lg bg-(--accent-main) px-2.5 py-1.5 text-xs font-medium text-(--bg-0) hover:opacity-90 disabled:opacity-40 cursor-pointer"
            >
              <Wand2 className="h-3.5 w-3.5" /> Применить итоговые факты
            </button>
          </section>
        </div>
      )}
    </div>
  );
}

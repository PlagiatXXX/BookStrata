// src/pages/AdminBooksPage/components/BookInsightsEditor.tsx
// Редактор смысловых блоков книги (BookInsights) для админки:
// обзор секций с количеством элементов, импорт JSON из ИИ и очистка.

import { useState } from "react";
import { ChevronDown, ChevronUp, Sparkles, Trash2 } from "lucide-react";
import type { BookInsights } from "@/lib/bookApi";
import { parseBookInsightsJson } from "./bookInsightsUtils";
import { PasteFromClipboardButton } from "./PasteFromClipboardButton";

export interface BookInsightsEditorProps {
  value: BookInsights;
  onChange: (next: BookInsights) => void;
  /** Внешняя ошибка валидации (например, перед сохранением формы) */
  error?: string | null;
  onErrorChange?: (error: string | null) => void;
}

export function BookInsightsEditor({
  value,
  onChange,
  error: externalError,
  onErrorChange,
}: BookInsightsEditorProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [jsonOpen, setJsonOpen] = useState(false);
  const [jsonInput, setJsonInput] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);

  const error = externalError ?? jsonError;
  const setError = (message: string | null) => {
    setJsonError(message);
    onErrorChange?.(null);
  };

  const terms = value.terms ?? [];
  const frameworks = value.frameworks ?? [];
  const practices = value.practices ?? [];
  const evidence = value.evidence ?? null;
  const questions = value.questions ?? [];
  const total =
    terms.length +
    frameworks.length +
    practices.length +
    (evidence ? 1 : 0) +
    questions.length;

  const handleApplyJson = () => {
    const result = parseBookInsightsJson(jsonInput);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setJsonInput("");
    setJsonOpen(false);
    onChange(result.data);
  };

  const handleClear = () => {
    setError(null);
    setJsonInput("");
    setJsonOpen(false);
    onChange({});
  };

  return (
    <div className="mt-3 rounded-xl border border-(--ink-3) bg-(--bg-0)/60 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-expanded={!collapsed}
          className="flex items-center gap-1.5 rounded px-1 py-0.5 -ml-1 text-left text-sm font-semibold text-(--ink-0) hover:bg-(--ink-3)/30 transition-colors cursor-pointer"
        >
          <span>Смысловые блоки книги ({total})</span>
          {collapsed ? (
            <ChevronDown className="h-4 w-4 text-(--ink-2)" aria-hidden="true" />
          ) : (
            <ChevronUp className="h-4 w-4 text-(--ink-2)" aria-hidden="true" />
          )}
        </button>
        {!collapsed && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setJsonOpen((prev) => !prev);
                setError(null);
              }}
              className="flex whitespace-nowrap items-center gap-1 rounded-lg border border-(--ink-3) px-2.5 py-1.5 text-xs text-(--ink-0) hover:bg-(--ink-3) cursor-pointer"
            >
              <Sparkles size={13} className="text-amber-400" />
              Вставить JSON смысловых блоков
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={total === 0}
              className="flex whitespace-nowrap items-center gap-1 rounded-lg border border-red-500/40 px-2.5 py-1.5 text-xs text-red-300 hover:bg-red-500/10 disabled:opacity-50 cursor-pointer"
            >
              <Trash2 size={13} />
              Очистить
            </button>
          </div>
        )}
      </div>

      {!collapsed && (
        <>
      {jsonOpen && (
        <div className="mb-3 rounded-xl border border-(--ink-3) bg-(--bg-0) p-3 space-y-2">
          <textarea
            aria-label="JSON смысловых блоков из ИИ"
            rows={6}
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            placeholder='{"terms": [...], "frameworks": [...], "practices": [...], "evidence": {...}, "questions": [...]}'
            className={`w-full resize-y rounded-lg border bg-(--bg-1) px-3 py-2 font-mono text-xs text-(--ink-0) outline-none ${
              error
                ? "border-red-500 text-red-200"
                : "border-(--ink-3) focus:border-(--accent-main)"
            }`}
          />
          {error && (
            <p role="alert" className="text-xs text-red-400">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <PasteFromClipboardButton
              fieldName="JSON смысловых блоков"
              onText={(text) => {
                setJsonInput(text);
                setError(null);
              }}
            />
            <button
              type="button"
              onClick={handleApplyJson}
              className="whitespace-nowrap rounded-lg bg-(--accent-main) px-3 py-1.5 text-xs font-semibold text-(--bg-0) hover:opacity-90 cursor-pointer"
            >
              Применить JSON
            </button>
            <button
              type="button"
              onClick={() => {
                setJsonOpen(false);
                setError(null);
              }}
              className="whitespace-nowrap rounded-lg border border-(--ink-3) px-3 py-1.5 text-xs text-(--ink-1) hover:bg-(--ink-3) cursor-pointer"
            >
              Отмена
            </button>
          </div>
        </div>
      )}

      {!jsonOpen && error && (
        <p role="alert" className="mb-2 text-xs text-red-400">
          {error}
        </p>
      )}

      <InsightsOverview value={value} />
        </>
      )}
    </div>
  );
}

type Overview = {
  terms?: { term?: string; definition?: string }[];
  frameworks?: { name?: string; essence?: string }[];
  practices?: { title?: string; duration?: string | null }[];
  evidence?: { strength?: string; summary?: string } | null;
  questions?: string[];
};

export function InsightsOverview({ value }: { value: Overview }) {
  const { terms = [], frameworks = [], practices = [], questions = [], evidence } = value;
  return (
      <div className="space-y-3 text-sm">
        <section>
          <h4 className="mb-1 font-semibold text-(--ink-0)">
            Термины ({terms.length})
          </h4>
          {terms.length === 0 ? (
            <p className="text-(--ink-2)">Пусто</p>
          ) : (
            <ul className="list-disc space-y-0.5 pl-4 text-(--ink-1)">
              {terms.map((item, idx) => (
                <li key={`${item.term}-${idx}`}>
                  <span className="font-medium text-(--ink-0)">{item.term}</span>
                  {item.definition ? ` — ${item.definition}` : ""}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h4 className="mb-1 font-semibold text-(--ink-0)">
            Модели и схемы ({frameworks.length})
          </h4>
          {frameworks.length === 0 ? (
            <p className="text-(--ink-2)">Пусто</p>
          ) : (
            <ul className="list-disc space-y-0.5 pl-4 text-(--ink-1)">
              {frameworks.map((item, idx) => (
                <li key={`${item.name}-${idx}`}>
                  <span className="font-medium text-(--ink-0)">{item.name}</span>
                  {item.essence ? ` — ${item.essence}` : ""}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h4 className="mb-1 font-semibold text-(--ink-0)">
            Практикум ({practices.length})
          </h4>
          {practices.length === 0 ? (
            <p className="text-(--ink-2)">Пусто</p>
          ) : (
            <ul className="list-disc space-y-0.5 pl-4 text-(--ink-1)">
              {practices.map((item, idx) => (
                <li key={`${item.title}-${idx}`}>
                  <span className="font-medium text-(--ink-0)">{item.title}</span>
                  {item.duration ? ` · ${item.duration}` : ""}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h4 className="mb-1 font-semibold text-(--ink-0)">
            Доказательная база
          </h4>
          {!evidence ? (
            <p className="text-(--ink-2)">Не заполнено</p>
          ) : (
            <div className="space-y-0.5 text-(--ink-1)">
              {evidence.strength && (
                <p>
                  Сила доказательств:{" "}
                  <span className="font-medium text-(--ink-0)">
                    {evidence.strength}
                  </span>
                </p>
              )}
              {evidence.summary && <p>{evidence.summary}</p>}
            </div>
          )}
        </section>

        <section>
          <h4 className="mb-1 font-semibold text-(--ink-0)">
            Вопросы для размышления ({questions.length})
          </h4>
          {questions.length === 0 ? (
            <p className="text-(--ink-2)">Пусто</p>
          ) : (
            <ol className="list-decimal space-y-0.5 pl-4 text-(--ink-1)">
              {questions.map((question, idx) => (
                <li key={idx}>{question}</li>
              ))}
            </ol>
          )}
        </section>
      </div>
  );
}

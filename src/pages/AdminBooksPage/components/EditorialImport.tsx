import { useLayoutEffect, useRef, useState } from "react";
import { ClipboardCopy, Undo2 } from "lucide-react";
import type { EditorialDraft, EditorialPayload } from "@/lib/adminBooksApi";
import { validateInput } from "../../../../shared/editorial/validate";
import { buildInput } from "../editorial/buildInput";
import { buildPrompt } from "../editorial/prompts";
import { applyImport, compareResponse, fieldAt, missingSource, parseDocument, recheckedSelection, undoImport,
  type Comparison, type ImportSection, type ImportStep } from "../editorial/compare";
import { changeAnswer, explainError, repairPrompt, responseProblem } from "../editorial/repairPrompt";
import { sections, type Section } from "../editorial/progress";
import { control, primary, secondary } from "./EditorialControls";
import { PasteFromClipboardButton } from "./PasteFromClipboardButton";
import { ImportRows } from "./ImportRows";

interface Props {
  bookId: number;
  active: Section;
  data: EditorialPayload;
  savedVersion: EditorialDraft["version"];
  edit: (next: EditorialPayload) => void;
}

interface Attempt {
  original: string;
  raw: string;
  checked?: { data: EditorialPayload; result: Comparison; selected: string[] };
  correction?: { path: string; text: string };
  newDialog?: boolean;
  feedback?: string;
  open?: boolean;
}

interface Undo {
  section: ImportSection;
  version: EditorialDraft["version"];
  before: EditorialPayload;
  after: EditorialPayload;
}

const blank: Attempt = { original: "", raw: "" };
const prompts: Record<string, string> = {
  coverPage: "Укажите страницу издания с обложкой в паспорте книги.",
  title: "Укажите название в паспорте книги.", "work.title": "Укажите название в паспорте книги.",
  "edition.pages": "Уточните формат издания: число страниц указывают для печатной книги.",
};

export function EditorialImport({ bookId, active, data, savedVersion, edit }: Props) {
  // Незаконченная сверка остаётся доступной при переходе между разделами.
  const [attempts, setAttempts] = useState<Partial<Record<ImportSection, Attempt>>>({});
  const [history, setHistory] = useState<Undo[]>([]);
  const undo = history.at(-1);
  const current = useRef<{ data: EditorialPayload; active: Section } | null>(null);
  useLayoutEffect(() => {
    current.current = { data, active };
    return () => { current.current = null; };
  }, [data, active]);
  if (active === "review") return null;
  const section: ImportSection = active;
  const step = (sections.indexOf(section) + 1) as ImportStep;
  const attempt = attempts[section] ?? blank;
  const { original, raw, checked, correction, newDialog, feedback, open } = attempt;
  const input = buildInput(step, bookId, data);
  const task = buildPrompt(step, input);
  const invalid = validateInput(step, input);
  const result = checked?.result;
  const selected = checked?.selected ?? [];
  const problem = result && responseProblem(raw, result.errors);
  const stale = checked && checked.data !== data;
  const canUndo = undo?.version === savedVersion && undo.section === active;

  function update(patch: Partial<Attempt>) {
    setAttempts(prev => ({ ...prev, [section]: { ...prev[section] ?? blank, ...patch } }));
  }

  async function copy(text: string, start = false) {
    try {
      await navigator.clipboard.writeText(text);
      update({ feedback: "Запрос скопирован" });
      if (start && current.current?.data === data && current.current.active === section && data.progress[section] === "pending") {
        edit({ ...data, progress: { ...data.progress, [section]: "in_progress" } });
      }
    } catch {
      update({ feedback: "Нет доступа к буферу. Выделите текст запроса и скопируйте вручную." });
    }
  }

  function compare(text: string, reset = false) {
    if (invalid.length) return;
    const result = compareResponse(data, step, input, text);
    if (responseProblem(text, result.errors) === "unavailable" && data.progress[section] !== "in_progress"
      && current.current?.data === data && current.current.active === section) {
      edit({ ...data, progress: { ...data.progress, [section]: "in_progress" } });
    }
    const selected = checked && !reset ? recheckedSelection(result, checked) : result.selected;
    update({ open: true, raw: text, original: reset ? text : original || text,
      checked: { data, result, selected }, feedback: undefined, correction: undefined });
  }

  function recheck() {
    try {
      compare(correction ? changeAnswer(raw, correction.path, correction.text) : raw);
    } catch {
      update({ feedback: "Не удалось разобрать значение. Проверьте кавычки, запятые и скобки JSON." });
    }
  }

  function toggle(path: string) {
    if (!checked) return;
    const next = selected.includes(path) ? selected.filter(item => item !== path) : [...selected, path];
    update({ checked: { ...checked, selected: next.filter(key => !missingSource(checked.result, key, next)) } });
  }

  function keepProtected(paths: string[]) {
    try {
      let text = raw;
      for (const path of paths) text = changeAnswer(text, path, JSON.stringify(fieldAt(data, path) ?? null));
      compare(text);
    } catch {
      update({ feedback: "Структура ответа изменилась. Сверьте закреплённые поля вручную." });
    }
  }

  function apply() {
    if (!result || stale || correction || result.rejected) return;
    const after = applyImport(data, result, selected);
    setHistory(prev => [...prev.filter(item => item.version === savedVersion), { section, version: savedVersion, before: data, after }]);
    edit(after);
    update({ ...blank, checked: undefined, open: false, feedback: "Изменения внесены в форму" });
  }

  const fix = result?.errors.length && !problem ? repairPrompt(task, raw, result.errors, !!newDialog) : undefined;
  const help = [...new Set(invalid.map(error => prompts[error.path] ?? `${error.path}: ${explainError(error.message)}`))];
  return (
    <section aria-label={`Запрос №${step} и импорт`} className="min-w-0 space-y-3 border-y border-[var(--ink-1)]/20 py-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={secondary} disabled={!!invalid.length} onClick={() => void copy(task, true)}>
          <ClipboardCopy size={16} aria-hidden />Скопировать запрос №{step}
        </button>
        <PasteFromClipboardButton className={secondary} fieldName="Ответ модели" onText={text => {
          if (invalid.length) update({ open: true, raw: text, checked: undefined, original: text });
          else compare(text, true);
        }} />
        {!open && <button type="button" className={secondary} onClick={() => update({ open: true, feedback: undefined })}>Вставить ответ</button>}
        {canUndo && <button type="button" className={secondary} onClick={() => {
          edit(undoImport(undo.before, undo.after, data)); setHistory(prev => prev.slice(0, -1)); update({ feedback: "Применение отменено" });
        }}><Undo2 size={16} aria-hidden />Отменить применение</button>}
      </div>
      {feedback && <p role="status" className="text-sm text-[var(--collection-primary)]">{feedback}</p>}
      {help.length ? <ul className="text-sm text-[var(--ink-1)]">{help.map(line => <li key={line}>{line}</li>)}</ul>
        : <details>
          <summary className="cursor-pointer text-sm text-[var(--ink-1)]">Показать запрос и данные книги</summary>
          <textarea className={`${control} mt-3`} readOnly rows={8} aria-label="Текст запроса" value={task} />
        </details>}
      {open && <div className="min-w-0 space-y-4">
        <details open={!result || !!problem || !!result.rejected}>
          <summary className="cursor-pointer font-medium">Ответ модели</summary>
          <textarea aria-label="Ответ модели" rows={6} className={`${control} mt-2`} value={raw}
            placeholder="Вставьте полный ответ JSON" onChange={e => update({ raw: e.target.value, checked: undefined, correction: undefined, feedback: undefined })}
            onPaste={e => {
              const text = e.clipboardData?.getData("text/plain");
              if (!invalid.length && text && (!raw || e.currentTarget.selectionEnd - e.currentTarget.selectionStart === raw.length)) {
                e.preventDefault(); compare(text, true);
              }
            }} />
        </details>
        {original && <details><summary className="cursor-pointer text-sm text-[var(--ink-1)]">Исходный ответ</summary>
          <textarea aria-label="Исходный ответ" rows={5} className={`${control} mt-2`} value={original} readOnly />
        </details>}
        {!result && <button type="button" className={primary} disabled={!raw.trim() || !!invalid.length} onClick={recheck}>
          {original ? "Проверить повторно" : "Сравнить с черновиком"}
        </button>}
        {problem === "unavailable" && <p>Нет доступа к материалам. Раздел остаётся в работе. Передайте исходный запрос другой модели.</p>}
        {problem === "multiple" && <p>Получено несколько объектов. Оставьте один ответ для этого шага.</p>}
        {problem === "incomplete" && <p>Нужен один полный объект JSON. Запросите ответ целиком заново.</p>}
        {!!result?.errors.length && !["unavailable", "multiple", "incomplete"].includes(problem ?? "") && (
          <div className="space-y-2 border-l-2 border-[var(--collection-primary)] pl-3">
            {result.errors.map(({ path, message }, i) => <p key={i} className="text-sm">{path}: {explainError(message)}</p>)}
            {problem === "foreign" && <p>Скопируйте исходный запрос для этой книги и раздела.</p>}
          </div>
        )}
        {fix && <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!newDialog} onChange={e => update({ newDialog: e.target.checked })} />
            Для нового диалога: приложить задание, вход и ответ
          </label>
          <button type="button" className={`${secondary} whitespace-normal!`} onClick={() => void copy(fix)}>Скопировать запрос на исправление</button>
          <details><summary className="cursor-pointer text-sm text-[var(--ink-1)]">Текст запроса на исправление</summary>
            <textarea readOnly aria-label="Запрос на исправление" className={control} rows={5} value={fix} />
          </details>
        </div>}
        {result && !result.rejected && !stale && <ImportRows result={result} selected={selected} toggle={toggle} keepProtected={keepProtected}
          correct={path => update({ correction: { path, text: JSON.stringify(fieldAt(parseDocument(raw), path), null, 2) } })} />}
        {stale && !problem && <p>Данные формы изменились. Обновите сравнение перед применением.</p>}
        {correction && <div className="space-y-2">
          <label className="block text-sm">Исправление: {correction.path}
            <textarea className={control} rows={5} aria-label="Новое значение JSON" value={correction.text}
              onChange={e => update({ correction: { ...correction, text: e.target.value } })} />
          </label>
          <button type="button" className={secondary} onClick={() => update({ correction: undefined })}>Отменить исправление</button>
        </div>}
        <div className="flex flex-wrap gap-2">
          {result && (correction || (stale && !problem)) && <button type="button" className={primary} disabled={!!invalid.length} onClick={recheck}>Проверить повторно</button>}
          {result && !result.rejected && !stale && !correction && <button type="button" className={primary} onClick={apply}>
            {selected.length ? `Применить выбранное (${selected.length})` : "Завершить сравнение без замены"}
          </button>}
          <button type="button" className={secondary} onClick={() => update({ ...blank, checked: undefined, open: false, feedback: undefined, correction: undefined })}>Отменить</button>
        </div>
      </div>}
    </section>
  );
}

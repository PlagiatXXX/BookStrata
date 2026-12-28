import { useLayoutEffect, useRef, useState } from "react";
import { ClipboardCopy, Undo2 } from "lucide-react";
import type { EditorialDraft, EditorialPayload } from "@/lib/adminBooksApi";
import { parseResponseJson, validateInput } from "../../../../shared/editorial/validate";
import { buildInput } from "../editorial/buildInput";
import { buildPrompt } from "../editorial/prompts";
import { applyImport, compareResponse, equal, fieldAt, sectionServiceFields, listItems, missingSource, parseDocument, passportServiceFields, recheckedSelection, undoImport,
  type Comparison, type ImportSection, type ImportStep } from "../editorial/compare";
import { restoreCharacterRelations, visibleOmissions } from "../editorial/characterSelection";
import { changeAnswer, explainError, repairPrompt, responseProblem } from "../editorial/repairPrompt";
import { sections, type Section } from "../editorial/progress";
import { control, primary, secondary } from "./EditorialControls";
import { PasteFromClipboardButton } from "./PasteFromClipboardButton";
import { ImportRows } from "./ImportRows";
import { PassportSummary } from "./PassportSummary";
import { EditorialNotes } from "./EditorialNotes";
import { FactPreview } from "./EditorialFacts";
import { factLimitErrors } from "../../../../backend/src/shared/editorial/factLimits";
import { sourcePolicyIssue } from '@/lib/sourcePolicy';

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
  checked?: { data: EditorialPayload; result: Comparison; selected: string[]; skipped?: Map<string, unknown> };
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
  const choices = checked?.selected ?? [];
  const factRow = result?.rows.find(row => row.facts);
  // Подтверждения замены — не пункты. Не учитываем выбор до подтверждения,
  // но сохраняем галочки, если редактор включит замену повторно.
  const replacements = result?.rows.filter(row => listItems(row) && (row.kind === "conflict" || row.kind === "locked")) ?? [];
  const pending = replacements.filter(row => !choices.includes(row.path));
  const enabled = choices.filter(path => !pending.some(row => path.startsWith(`${row.path}[`)));
  const heroes = result?.rows.find(row => row.characters);
  const omissions = result?.rows.find(row => row.path === "omissions")?.value;
  const shownOmissions = section === "characters" && heroes?.kind !== "same" && Array.isArray(omissions)
    ? visibleOmissions(omissions, enabled) : undefined;
  const selected = shownOmissions?.length === 0 ? enabled.filter(path => path !== "omissions") : enabled;
  const serviceFields = selected.filter(path => {
    if (section === "chain") return !path.startsWith("contextChain");
    if (section === "guide" || section === "insights" || section === "characters") return sectionServiceFields.has(path);
    return section === "passport" && passportServiceFields.has(path);
  });
  const chosenFacts = factRow?.facts?.items.filter(item => selected.includes(item.path)).map(item => item.value) ?? [];
  const factNotices = new Set([
    ...factLimitErrors(chosenFacts),
    ...chosenFacts.flatMap(item => item.sources?.map(source => sourcePolicyIssue(source.url ?? '')) ?? []),
  ]);
  const selectedCount = selected.length - serviceFields.length - replacements.filter(row => selected.includes(row.path)).length;
  const applyLabel = selectedCount
    ? `Применить выбранное (${selectedCount})${serviceFields.length ? " и служебные данные" : ""}`
    : serviceFields.length ? "Применить только служебные данные" : "Завершить сравнение без замены";
  const problem = result?.rejected ? responseProblem(raw, result.errors) : undefined;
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
    const parsed = parseResponseJson(text);
    const raw = parsed.doc ? parsed.text : text;
    const result = compareResponse(data, step, input, raw);
    if (!parsed.doc && parsed.problem === "unavailable" && data.progress[section] !== "in_progress"
      && current.current?.data === data && current.current.active === section) {
      edit({ ...data, progress: { ...data.progress, [section]: "in_progress" } });
    }
    const previous = reset ? undefined : checked;
    // При ошибке одного пункта валидатор временно убирает весь список.
    // Помним снятые галочки, пока соответствующее значение не изменилось.
    const skipped = new Map(previous?.skipped);
    for (const row of result.rows) {
      for (const item of listItems(row) ?? []) {
        if (!equal(item.value, skipped.get(item.path)) || row.characters?.items.some(hero => hero.path === item.path && hero.required)) {
          skipped.delete(item.path);
        }
      }
    }
    const selected = recheckedSelection(result, previous).filter(path => !skipped.has(path));
    update({ open: true, raw, original: reset ? text : original || text,
      checked: { data, result, selected, skipped }, feedback: undefined, correction: undefined });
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
    const next = choices.includes(path) ? choices.filter(item => item !== path) : [...choices, path];
    const skipped = new Map(checked.skipped);
    const item = checked.result.rows.flatMap(row => listItems(row) ?? []).find(item => item.path === path);
    if (item && choices.includes(path)) skipped.set(path, item.value);
    else skipped.delete(path);
    update({ checked: { ...checked, skipped, selected: next.filter(key => !missingSource(checked.result, key, next)) } });
  }

  function changeIcon(path: string, icon: string) {
    if (!checked || stale || correction || !selected.includes(path)) return;
    const text = changeAnswer(raw, `${path}.icon`, JSON.stringify(icon));
    const next = compareResponse(data, step, input, text);
    // Даже если полный ответ снова совпал с черновиком, редактор мог снять часть галочек.
    // До применения оставляем открытой явно подтверждённую замену этого же списка.
    const row = next.rows.find(candidate => candidate.facts);
    if (row?.kind === "same" && (factRow?.kind === "locked" || factRow?.kind === "conflict")) {
      row.kind = factRow.kind;
    }
    update({ raw: text, checked: { data, result: next, selected: choices } });
  }

  function keepProtected(paths: string[]) {
    try {
      let text = raw;
      const characters = result?.rows.find(row => row.characters)?.characters;
      if (characters && paths.some(path => path.includes(".relations"))) {
        const doc = parseDocument(raw);
        if (!Array.isArray(doc?.characters)) return;
        const feedback = restoreCharacterRelations(paths, data.characters ?? [], characters.items, doc.characters);
        if (feedback) return update({ feedback });
        text = JSON.stringify(doc, null, 2);
      }
      for (const path of paths) {
        if (characters && path.includes(".relations")) continue;
        text = changeAnswer(text, path, JSON.stringify(fieldAt(data, path) ?? null));
      }
      compare(text);
    } catch {
      update({ feedback: "Структура ответа изменилась. Сверьте закреплённые поля вручную." });
    }
  }

  function apply(paths: string[]) {
    if (!result || stale || correction || result.rejected) return;
    const after = applyImport(data, result, paths);
    if (after === data) {
      update({ checked: undefined, feedback: "Не удалось применить выбранные пункты. Проверьте ответ повторно." });
      return;
    }
    setHistory(prev => [...prev.filter(item => item.version === savedVersion), { section, version: savedVersion, before: data, after }]);
    edit(after);
    update({ ...blank, checked: undefined, open: false, feedback: "Изменения внесены в форму" });
  }

  const fix = result?.errors.length && !problem ? repairPrompt(task, raw, result.errors, !!newDialog) : undefined;
  const help = [...new Set(invalid.map(error => prompts[error.path] ?? `${error.path}: ${explainError(error.message)}`))];
  const ready = result && !result.rejected && !stale && !correction;
  const preview = ready && (section === "passport" || section === "guide");
  const allGuideChanges = ready && section === "guide" && !result.errors.length
    ? result.rows.filter(row => row.kind === "new" || row.kind === "conflict").map(row => row.path) : [];
  const offerAll = allGuideChanges.some(path => !selected.includes(path));
  const actions = <div className="flex flex-wrap gap-2">
    {result && (correction || (stale && !problem)) && <button type="button" className={primary} disabled={!!invalid.length} onClick={recheck}>Проверить повторно</button>}
    {offerAll && <button type="button" className={`${primary} whitespace-normal!`} onClick={() => apply(allGuideChanges)}>Принять все изменения</button>}
    {ready && <button type="button" className={`${offerAll ? secondary : primary} whitespace-normal!`} onClick={() => apply(selected)}>
      {applyLabel}
    </button>}
    <button type="button" className={secondary} onClick={() => update({ ...blank, checked: undefined, open: false, feedback: undefined, correction: undefined })}>Отменить</button>
  </div>;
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
            placeholder={step === 4 ? "Вставьте ответ целиком или скопируйте только JSON" : "Вставьте полный ответ JSON"}
            onChange={e => update({ raw: e.target.value, checked: undefined, correction: undefined, feedback: undefined })}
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
        {!!result?.errors.length && problem !== "unavailable" && (
          <div className="space-y-2 border-l-2 border-[var(--collection-primary)] pl-3">
            {result.errors.map(({ path, message }, i) => <p key={i} className="text-sm">{path && `${path}: `}{explainError(message)}</p>)}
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
        {preview && section === "passport" && <PassportSummary book={data.book} result={result} />}
        {ready && (section === "guide" || section === "chain" || section === "insights" || section === "characters") && <EditorialNotes messages={result.incomingAlerts ?? []} />}
        {offerAll && result?.rows.some(row => row.kind === "locked") && <p className="text-sm text-[var(--ink-1)]">
          «Принять все изменения» не заменяет защищённые поля. Для их замены используйте ручной выбор.
        </p>}
        {preview && actions}
        {result && !result.rejected && !stale && <ImportRows result={result} selected={selected} shownOmissions={shownOmissions} toggle={toggle} keepProtected={keepProtected}
          changeIcon={ready && section === "chain" ? changeIcon : undefined}
          correct={path => update({ correction: { path, text: JSON.stringify(fieldAt(parseDocument(raw), path), null, 2) } })} />}
        {ready && section === "chain" && <>
          {[...factNotices].map(message => message && <p role="alert" key={message} className="text-sm font-medium">{message}</p>)}
          <FactPreview items={chosenFacts} selected />
        </>}
        {stale && !problem && <p>Данные формы изменились. Обновите сравнение перед применением.</p>}
        {correction && <div className="space-y-2">
          <label className="block text-sm">Исправление: {correction.path}
            <textarea className={control} rows={5} aria-label="Новое значение JSON" value={correction.text}
              onChange={e => update({ correction: { ...correction, text: e.target.value } })} />
          </label>
          <button type="button" className={secondary} onClick={() => update({ correction: undefined })}>Отменить исправление</button>
        </div>}
        {!preview && actions}
      </div>}
    </section>
  );
}

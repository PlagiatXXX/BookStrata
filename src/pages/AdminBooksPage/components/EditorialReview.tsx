import { useLayoutEffect, useRef, useState } from "react";
import type { EditorialDraft, EditorialPayload } from "@/lib/adminBooksApi";
import { reviewSections, validateInput, type Section } from "../../../../shared/editorial/validate";
import { importReview, reviewOverview, statuses, type ReviewRow } from "../editorial/review";
import { applyCorrections, confirmedRows, decide, linkedRows, undoCorrections, type Correction } from "../editorial/reviewActions";
import { buildReviewSnapshot, reviewPrompt } from "../editorial/reviewSnapshot";
import { explainError } from "../editorial/repairPrompt";
import { control, primary, secondary } from "./EditorialControls";
import { PasteFromClipboardButton } from "./PasteFromClipboardButton";
import { ReviewIssue } from "./ReviewIssue";

interface Props {
  bookId: number;
  data: EditorialPayload;
  edit: (next: EditorialPayload) => void;
  savedVersion: EditorialDraft["version"];
  active?: boolean;
}

const titles: Record<Section, string> = { book: "Паспорт и описание", guide: "Гид по чтению", dna: "Книжный ДНК",
  contextChain: "За страницами книги", insights: "Смысловые блоки", characters: "Персонажи и связи" };
type Undo = { version: Props["savedVersion"]; before: EditorialPayload; after: EditorialPayload };

function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter(key => key !== value) : [...list, value];
}

export function EditorialReview({ bookId, data, edit, savedVersion, active = true }: Props) {
  const [raw, setRaw] = useState("");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [focus, setFocus] = useState<string[]>([]);
  const [selection, setSelection] = useState<Correction[]>([]);
  const [history, setHistory] = useState<Undo[]>([]);
  const live = useRef<{ data: EditorialPayload; edit: Props["edit"] } | null>(null);
  useLayoutEffect(() => {
    live.current = active ? { data, edit } : null;
    return () => { live.current = null; };
  }, [active, data, edit]);
  if (!active) return null;
  const view = reviewOverview(data, bookId);
  const latest = data.reviews?.at(-1);
  const pending = latest && !latest.report ? latest.snapshot : undefined;
  const full = view.changes.full;
  const paths = full ? [] : focus;
  const selected = selection.filter(({ row }) => view.issues.some(item => item.key === row.key && !item.stale
    && (!item.decision || item.decision.action === "deferred")));
  const undo = history.at(-1);

  async function copy() {
    setError(""); setFeedback("");
    const snapshot = buildReviewSnapshot(bookId, data, paths);
    const invalid = validateInput(7, snapshot);
    if (invalid.length) {
      setError(invalid.slice(0, 8).map(item => item.path === "coverPage" ? "В паспорте укажите ссылку на страницу издания с обложкой."
        : `${item.path.replace(/^card\[\d+\]\./, "")}: ${explainError(item.message)}`).join("\n"));
      return;
    }
    edit({ ...data, reviews: [...data.reviews ?? [], { snapshot }], progress: { ...data.progress, review: "in_progress" } });
    setRaw(""); setFocus([]); setSelection([]);
    try {
      await navigator.clipboard.writeText(reviewPrompt(snapshot));
      setFeedback("Запрос скопирован. Передайте его в новый диалог.");
    } catch { setError("Нет доступа к буферу. Раскройте запрос и скопируйте его вручную."); }
  }

  function receive(text: string) {
    const current = live.current;
    if (!current || current.data.reviews?.at(-1)?.snapshot.revision !== pending?.revision) return;
    setRaw(text); setError(""); setFeedback("");
    try {
      const next = importReview(current.data, text);
      current.edit(next); setRaw(""); setSelection([]);
      setFeedback("Отчёт добавлен. Поля книги остались без изменений.");
    } catch (e) { setError((e as Error).message); }
  }

  function apply(changes: Correction[]) {
    const after = applyCorrections(data, bookId, changes);
    setHistory(prev => [...prev.filter(item => item.version === savedVersion), { version: savedVersion, before: data, after }]);
    edit(after); setSelection([]); setError(""); setFeedback("Изменения внесены в черновик. Сверьте связанные источники и замечания.");
  }

  function prepare(change: Correction) {
    const linked = linkedRows(view.issues, change.row);
    if (!linked.length) return apply([change]);
    const next = [...selected.filter(item => item.row.key !== change.row.key), change];
    setSelection(next);
    setError("");
    setFeedback(`Правка подготовлена. Примените её вместе со связанными полями: ${linked.map(item => item.path).join(", ")}.`);
  }

  function selectConfirmed(root?: Section) {
    const chosen = confirmedRows(view.issues, root);
    setSelection(chosen.map(row => ({ row })));
    setFeedback(chosen.length ? "" : "Нет подтверждённых исправлений для массового применения.");
  }

  const counts = new Map<ReviewRow["status"], number>();
  for (const row of view.issues) counts.set(row.status, (counts.get(row.status) ?? 0) + 1);
  const verified = view.sections.filter(item => item.status === "verified").length;
  return <section className="min-w-0 space-y-5 [overflow-wrap:anywhere]" aria-label="Проверка №7">
    <p className="text-sm leading-relaxed text-[var(--ink-1)]">Передайте запрос в новый диалог с веб-поиском. В него войдут шесть разделов, источники и заметки редактора. Ответ вставьте сюда целиком.</p>
    {full && <p role="note">Изменилось произведение или автор. Нужна полная проверка всех разделов.</p>}
    {!full && <details open={!!view.changes.paths.length || !!focus.length}>
      <summary className="cursor-pointer font-medium">{paths.length ? `Перепроверка: ${paths.length}` : "Объём проверки: вся карточка"}</summary>
      <p className="my-2 text-sm text-[var(--ink-1)]">Для выборочной проверки отметьте разделы или отдельные поля. Без отметок проверяются все шесть разделов.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {[...new Set([...reviewSections, ...view.changes.paths, ...focus])].map(path => <label key={path} className="flex min-h-9 items-center gap-2 text-sm">
          <input type="checkbox" checked={focus.includes(path)} onChange={() => setFocus(toggle(focus, path))} />
          {titles[path as Section] ?? path}{view.changes.paths.includes(path) && " · требует внимания"}
        </label>)}
      </div>
      {focus.length > 0 && <button type="button" className={secondary} onClick={() => setFocus([])}>Проверить всю карточку</button>}
    </details>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className={`${primary} whitespace-normal!`} onClick={() => void copy()}>Скопировать промпт проверки</button>
    </div>
    {pending && <div className="space-y-3">
      <details>
        <summary className="cursor-pointer text-sm">Отправленный снимок · {pending.focus.length ? "Выборочная проверка" : "Полная проверка"}</summary>
        <textarea aria-label="Промпт проверки" className={control} rows={7} value={reviewPrompt(pending)} readOnly />
      </details>
      <p className="text-sm text-[var(--ink-1)]">Ожидается отчёт для версии {pending.revision}. Новое копирование создаст другой снимок.</p>
      <textarea aria-label="Отчёт проверки" rows={5} className={control} placeholder="Вставьте отчёт JSON" value={raw} onChange={e => setRaw(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <PasteFromClipboardButton fieldName="Отчёт проверки" className={secondary} onText={receive} />
        <button type="button" className={secondary} disabled={!raw.trim()} onClick={() => receive(raw)}>Разобрать отчёт</button>
      </div>
    </div>}
    {error && <p className="whitespace-pre-line border-l-2 border-[var(--collection-primary)] pl-3 text-sm" role="alert">{error}</p>}
    {feedback && <p role="status" className="text-sm text-[var(--collection-primary)]">{feedback}</p>}
    {!!view.sections.length && <>
      <div className="space-y-2 border-t border-[var(--ink-1)]/20 pt-5">
        <h2 className="text-xl font-semibold">Без замечаний: {verified} из {view.sections.length}</h2>
        <p className="text-sm text-[var(--ink-1)]">{view.hasFull ? "Полный отчёт" : "Выборочный отчёт"} · Замечаний: {view.issues.length} · Рассмотрено: {view.issues.filter(row => row.decision && row.decision.action !== "deferred").length}</p>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm tabular-nums">
          {[...counts].map(([key, count]) => <span key={key}>{statuses[key]}: {count}</span>)}
        </div>
        {view.alerts.map(message => <p key={message} className="text-sm" role="note">{message}</p>)}
      </div>
      {!!view.issues.length && <div className="flex flex-wrap gap-2">
        <button type="button" className={`${secondary} whitespace-normal!`} onClick={() => selectConfirmed()}>Выбрать подтверждённые исправления</button>
        {!!selection.length && <button type="button" className={secondary} onClick={() => setSelection([])}>Снять выделение</button>}
        <button type="button" disabled={!selected.length} className={primary} onClick={() => {
          try { apply(selected); } catch (e) { setError((e as Error).message); }
        }}>Применить выбранное ({selected.length})</button>
        {undo && undo.version === savedVersion && <button type="button" className={secondary} onClick={() => {
          edit(undoCorrections(undo.before, undo.after, data, bookId)); setHistory(history.slice(0, -1)); setFeedback("Исправления отменены"); setError("");
        }}>Отменить исправления</button>}
      </div>}
      {view.sections.map(({ root, checked, issues, status }) => <details key={root} open={issues.length > 0} className="min-w-0 border-t border-[var(--ink-1)]/20">
        <summary className="cursor-pointer py-4 font-semibold">{titles[root]} <span className="text-sm font-normal text-[var(--ink-1)]">· {statuses[status]} · {issues.length}</span></summary>
        <p className="mb-3 text-sm text-[var(--ink-1)]">Проверенные поля: {checked.join(", ") || "не указаны"}</p>
        {!!issues.length && <button type="button" className={`${secondary} mb-3 whitespace-normal!`} onClick={() => selectConfirmed(root)}>Выбрать исправления раздела</button>}
        {issues.map(row => <ReviewIssue key={row.key} row={row}
          prepared={selected.find(item => item.row.key === row.key)} toggle={() => setSelection(selected.some(item => item.row.key === row.key)
            ? selected.filter(item => item.row.key !== row.key) : [...selected, { row }])}
          focused={focus.includes(row.path)} focus={() => setFocus(toggle(focus, row.path))}
          apply={prepare} decide={(action, reason) => {
            edit(decide(data, bookId, row, action, reason)); setSelection(selected.filter(item => item.row.key !== row.key));
          }} />)}
      </details>)}
    </>}
  </section>;
}

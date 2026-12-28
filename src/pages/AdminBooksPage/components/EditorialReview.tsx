import { useLayoutEffect, useRef, useState } from "react";
import type { EditorialDraft, EditorialPayload } from "@/lib/adminBooksApi";
import { reviewSections, type Section } from "../../../../shared/editorial/validate";
import { importReview, intersects, reviewOverview, type ReviewRow } from "../editorial/review";
import { applyCorrections, confirmedRows, decide, deferFact, excludeFact, linkedRows, undoCorrections, type Correction } from "../editorial/reviewActions";
import { prepareReview, reviewPrompt } from "../editorial/reviewSnapshot";
import { reviewEntities, reviewLabel } from "../editorial/reviewFields";
import { decisionState, type ReviewFilter } from "../editorial/reviewList";
import { control, primary, secondary } from "./EditorialControls";
import { ReviewSummary } from "./ReviewSummary";
import { ReviewSection } from "./ReviewSection";
import { PasteFromClipboardButton } from "./PasteFromClipboardButton";
import { FactIssue, ReviewIssue } from "./ReviewIssue";

interface Props {
  bookId: number;
  data: EditorialPayload;
  edit: (next: EditorialPayload) => void;
  savedVersion: EditorialDraft["version"];
  active?: boolean;
}

type Undo = { version: Props["savedVersion"]; before: EditorialPayload; after: EditorialPayload };

function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter(key => key !== value) : [...list, value];
}

export function EditorialReview({ bookId, data, edit, savedVersion, active = true }: Props) {
  const [raw, setRaw] = useState("");
  const [original, setOriginal] = useState<{ revision: string; text: string }>();
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [focus, setFocus] = useState<string[]>([]);
  const [selectedFilter, setFilter] = useState<ReviewFilter>("all");
  const [selection, setSelection] = useState<Correction[]>([]);
  const [history, setHistory] = useState<Undo[]>([]);
  const live = useRef<{ data: EditorialPayload; edit: Props["edit"] } | null>(null);
  useLayoutEffect(() => {
    live.current = active ? { data, edit } : null;
    return () => { live.current = null; };
  }, [active, data, edit]);
  if (!active) return null;
  const view = reviewOverview(data, bookId);
  const currentFields = { ...data, book: { ...data.book, ratings: data.book.ratings?.filter(r => r.ref || r.date || r.method) } };
  const labelFor = (row: ReviewRow) => reviewLabel(row.path, reviewEntities(data, row.revision));
  const latest = data.reviews?.at(-1);
  const pending = latest && !latest.report ? latest.snapshot : undefined;
  const full = view.changes.full;
  const paths = full ? [] : focus;
  const pendingFacts = view.facts.filter(fact => !fact.verified);
  const ordinary = view.issues.filter(row => !pendingFacts.some(fact => fact.issues.includes(row)));
  const rows = [...view.issues, ...view.correctedFacts];
  const filter = rows.length ? selectedFilter : "all";
  const visible = (row: ReviewRow) => filter === "all" || decisionState(row) === filter;
  const shownFacts = pendingFacts.filter(fact => fact.issues.length ? fact.issues.some(visible) : filter === "all");
  const selected = selection.filter(({ row }) => ordinary.some(item => item.key === row.key && !item.stale
    && (!item.decision || item.decision.action === "deferred")));
  const hiddenSelection = selected.some(({ row }) => !visible(row));
  const undo = history.at(-1);

  async function copy() {
    setError(""); setFeedback("");
    const request = prepareReview(bookId, data, paths);
    if (!request.next) { setError(request.error); return; }
    edit(request.next);
    setRaw(""); setOriginal(undefined); setFocus([]); setSelection([]);
    try {
      await navigator.clipboard.writeText(reviewPrompt(request.snapshot));
      setFeedback("Запрос скопирован. Передайте его в новый диалог.");
    } catch { setError("Нет доступа к буферу. Раскройте запрос и скопируйте его вручную."); }
  }

  function receive(text: string, replace = false) {
    const current = live.current;
    if (!current || !pending || current.data.reviews?.at(-1)?.snapshot.revision !== pending.revision) return;
    if (replace || original?.revision !== pending.revision) setOriginal({ revision: pending.revision, text });
    setRaw(text); setError(""); setFeedback("");
    try {
      const next = importReview(current.data, text);
      current.edit(next); setRaw(""); setSelection([]); setFilter("all");
      setFeedback("Отчёт добавлен. Поля книги остались без изменений.");
    } catch (e) { setError((e as Error).message); }
  }

  function remember(after: EditorialPayload, message: string) {
    setHistory(prev => [...prev.filter(item => item.version === savedVersion), { version: savedVersion, before: data, after }]);
    edit(after); setSelection([]); setError(""); setFeedback(message);
  }

  function apply(changes: Correction[]) {
    remember(applyCorrections(data, bookId, changes), "Изменения внесены в черновик. Сверьте связанные источники и замечания.");
  }

  function prepare(change: Correction) {
    const linked = linkedRows(view.issues, change.row);
    if (!linked.length) return apply([change]);
    const next = [...selected.filter(item => item.row.key !== change.row.key), change];
    setSelection(next);
    setError("");
    setFeedback(`Правка подготовлена. Примените её вместе со связанными полями: ${linked.map(labelFor).join(", ")}.`);
  }

  function selectConfirmed(root?: Section) {
    const chosen = confirmedRows(ordinary, root);
    setSelection(chosen.map(row => ({ row })));
    setFeedback(chosen.length ? "" : "Нет подтверждённых исправлений для массового применения.");
  }

  const verified = view.sections.filter(item => item.status === "verified" || item.status === "na").length;
  return <section className="min-w-0 space-y-5 [overflow-wrap:anywhere]" aria-label="Проверка №7">
    <p className="text-sm leading-relaxed text-[var(--ink-1)]">Передайте запрос в новый диалог с веб-поиском. В него войдут шесть разделов, источники и заметки редактора. Ответ вставьте сюда целиком.</p>
    {full && <p role="note">Изменилось произведение или автор. Рекомендуем сверить все разделы, но карточку можно опубликовать без повторной проверки.</p>}
    {!full && <details open={!!view.changes.paths.length || !!focus.length}>
      <summary className="cursor-pointer font-medium">{paths.length ? `Перепроверка: ${paths.length}` : "Объём проверки: вся карточка"}</summary>
      <p className="my-2 text-sm text-[var(--ink-1)]">Для выборочной проверки отметьте разделы или отдельные поля. Без отметок проверяются все шесть разделов.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {[...new Set([...reviewSections, ...view.changes.paths, ...focus])].map(path => <label key={path} className="flex min-h-9 items-center gap-2 text-sm">
          <input type="checkbox" checked={focus.includes(path)} onChange={() => setFocus(toggle(focus, path))} />
          {reviewLabel(path, currentFields)}{view.changes.paths.includes(path) && " · требует внимания"}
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
      <textarea aria-label="Отчёт проверки" rows={5} className={control} placeholder="Вставьте отчёт JSON" value={raw}
        onChange={e => setRaw(e.target.value)}
        onPaste={e => {
          const { selectionEnd, selectionStart } = e.currentTarget;
          const text = e.clipboardData.getData("text/plain");
          if (text && selectionEnd - selectionStart === raw.length) setOriginal({ revision: pending.revision, text });
        }} />
      <div className="flex flex-wrap gap-2">
        <PasteFromClipboardButton fieldName="Отчёт проверки" className={secondary} onText={text => receive(text, true)} />
        <button type="button" className={secondary} disabled={!raw.trim()} onClick={() => receive(raw)}>Разобрать отчёт</button>
      </div>
    </div>}
    {original && latest?.snapshot.revision === original.revision && (
      <details><summary className="cursor-pointer text-sm text-[var(--ink-1)]">Исходный ответ</summary>
        <textarea aria-label="Исходный ответ" rows={5} className={`${control} mt-2`} value={original.text} readOnly />
      </details>
    )}
    {error && <p className="whitespace-pre-line border-l-2 border-[var(--collection-primary)] pl-3 text-sm" role="alert">{error}</p>}
    {feedback && <p role="status" className="text-sm text-[var(--collection-primary)]">{feedback}</p>}
    {!!view.sections.length && <>
      <ReviewSummary rows={rows} full={view.hasFull} verified={verified} total={view.sections.length}
        alerts={view.alerts} filter={filter} change={setFilter} />
      {filter !== "all" && !rows.some(visible) && <p className="text-sm text-[var(--ink-1)]">Нет замечаний по этому фильтру.</p>}
      {!!view.facts.length && (filter === "all" || !!shownFacts.length) && <div className="space-y-2">
        <h2 className="text-lg font-semibold tabular-nums">Подтверждено фактов: {view.facts.length - pendingFacts.length} из {view.facts.length}</h2>
        {!!pendingFacts.length && <p className="text-sm text-[var(--ink-1)]">Факты можно опубликовать без подтверждения №7. Выберите их на экране перед публикацией.</p>}
        {shownFacts.map(fact => <FactIssue key={`${fact.path}:${fact.issues[0]?.key ?? fact.item.title}`} fact={fact} shownIssues={fact.issues.filter(visible)}
          protectedItem={!!data.locks?.some(key => intersects(key, fact.path)) || !!data.omissions?.some(o => o.manual && intersects(o.path, fact.path))}
          focused={focus.includes(fact.path)} focus={() => setFocus(toggle(focus, fact.path))}
          defer={() => { edit(deferFact(data, bookId, fact)); setFeedback(""); setError(""); }}
          apply={change => {
            try {
              remember(applyCorrections(data, bookId, [change]), "Исправление принято вместе с источниками.");
              setFocus(focus.filter(key => !intersects(key, fact.path)));
            } catch (e) { setError((e as Error).message); }
          }}
          exclude={confirm => {
            try {
              remember(excludeFact(data, bookId, fact, confirm), "Факт исключён из черновика.");
              setFocus(focus.filter(key => !key.startsWith("contextChain[")));
            } catch (e) { setError((e as Error).message); }
          }} />)}
      </div>}
      {(!!selected.length || ordinary.some(row => visible(row) && decisionState(row) !== "done")) && <div className="flex flex-wrap gap-2">
        {ordinary.some(row => visible(row) && !row.decision) && <button type="button" className={`${secondary} whitespace-normal!`} onClick={() => selectConfirmed()}>Выбрать подтверждённые исправления</button>}
        {!!selection.length && <button type="button" className={secondary} onClick={() => setSelection([])}>Снять выделение</button>}
        <button type="button" disabled={!selected.length || hiddenSelection} className={primary} onClick={() => {
          try { apply(selected); } catch (e) { setError((e as Error).message); }
        }}>Применить выбранное ({selected.length})</button>
        {hiddenSelection && <p className="w-full text-sm text-[var(--ink-1)]">Часть выбранных исправлений скрыта. Перед применением выберите «Все».</p>}
      </div>}
      {undo && undo.version === savedVersion && <button type="button" className={secondary} onClick={() => {
        edit(undoCorrections(undo.before, undo.after, data, bookId)); setHistory(history.slice(0, -1)); setFeedback("Исправления отменены"); setError("");
        setFocus(focus.filter(key => !key.startsWith("contextChain[")));
      }}>Отменить исправления</button>}
      {view.sections.map(section => {
        const { root } = section;
        const issues = ordinary.filter(row => row.section === root);
        if (root === "contextChain") {
          issues.push(...view.correctedFacts);
          if (view.facts.length && !issues.length && !section.checked.length) return null;
        }
        return <ReviewSection key={root} data={data} section={section} rows={issues} filter={filter} select={() => selectConfirmed(root)}>
          {row => <ReviewIssue row={row} label={labelFor(row)}
          prepared={selected.find(item => item.row.key === row.key)} toggle={() => setSelection(selected.some(item => item.row.key === row.key)
            ? selected.filter(item => item.row.key !== row.key) : [...selected, { row }])}
          focused={focus.includes(row.path)} focus={() => setFocus(toggle(focus, row.path))}
          apply={prepare} decide={(action, reason) => {
            edit(decide(data, bookId, row, action, reason)); setSelection(selected.filter(item => item.row.key !== row.key));
          }} />}
        </ReviewSection>;
      })}
    </>}
  </section>;
}

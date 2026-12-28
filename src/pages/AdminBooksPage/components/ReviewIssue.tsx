import { useState } from "react";
import { isFactCorrection, statuses, type FactReview, type ReviewRow } from "../editorial/review";
import { removesValue, type Correction } from "../editorial/reviewActions";
import { decisionState } from "../editorial/reviewList";
import { control, primary, secondary } from "./EditorialControls";
import { Value } from "./ImportRows";
import { ReviewValueEditor } from "./ReviewValueEditor";

const actions = { accepted: "Принято", edited: "Исправлено вручную", confirmed: "Оставлено текущее значение",
  deferred: "Решение отложено", rejected: "Отклонено" };

interface FactProps {
  fact: FactReview;
  shownIssues: ReviewRow[];
  protectedItem: boolean;
  focused: boolean;
  focus: () => void;
  exclude: (confirm: boolean) => void;
  apply: (change: Correction) => void;
  defer: () => void;
}

export function FactIssue({ fact, shownIssues, protectedItem, focused, focus, exclude, apply, defer }: FactProps) {
  const [confirm, setConfirm] = useState<"exclude" | "apply">();
  const { item } = fact;
  const priority = ["error", "disputed", "unconfirmed", "unchecked", "suggestion"];
  const unresolved = shownIssues.filter(issue => !issue.decision);
  const row = unresolved.sort((a, b) => priority.indexOf(a.status) - priority.indexOf(b.status))[0] ?? shownIssues[0];
  const correction = fact.issues.length === 1 && row && !row.stale && !row.errors.length && isFactCorrection(row)
    ? row.proposed as FactReview["item"] : undefined;
  const deferred = !unresolved.length && shownIssues.some(issue => issue.decision?.action === "deferred");
  const title = item.title || `Факт ${fact.index + 1}`;
  return <article aria-label={title} className="space-y-3 border-t border-[var(--ink-1)]/20 py-4 text-sm leading-relaxed">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="text-base font-semibold">{title}</h3>
      <span className="font-medium text-[var(--collection-primary)]">{deferred ? "Отложено" : statuses[row?.status ?? "unchecked"]}</span>
    </div>
    {shownIssues.map(issue => <p key={issue.key}>{issue.problem}</p>)}
    {!row && <p>Для этой версии факта нет отдельного подтверждения.</p>}
    {correction && <div className="border-l-2 border-[var(--collection-primary)] pl-3">
      {correction.title !== title && <p className="font-medium">{correction.title}</p>}
      <p className="whitespace-pre-wrap">{correction.text}</p>
      {correction.sources?.map((source, i) => <a key={i} className="block text-[var(--collection-primary)] underline underline-offset-2"
        href={source.url} target="_blank" rel="noreferrer">{source.title}</a>)}
    </div>}
    <details>
      <summary className="cursor-pointer py-1 font-medium">Текст и источники</summary>
      <p className="my-2 whitespace-pre-wrap">{item.text}</p>
      {[...item.sources ?? [], ...shownIssues.flatMap(issue => issue.sources)].map((source, i) => <p key={i}>
        <a className="text-[var(--collection-primary)] underline underline-offset-2" href={source.url} target="_blank" rel="noreferrer">{source.title}</a>
        {source.place && ` · ${source.place}`}
      </p>)}
    </details>
    {confirm ? <div className="space-y-2">
      <p>Это действие затронет закреплённые данные или удалит часть сведений.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primary} onClick={() => {
          if (confirm === "exclude") exclude(true);
          else if (correction) apply({ row, confirm: true });
          setConfirm(undefined);
        }}>{confirm === "exclude" ? "Подтвердить исключение" : "Подтвердить замену"}</button>
        <button type="button" className={secondary} onClick={() => setConfirm(undefined)}>Отмена</button>
      </div>
    </div> : <div className="flex flex-wrap gap-2">
      {correction && <button type="button" className={primary} onClick={() => protectedItem || removesValue(row.live, correction)
        ? setConfirm("apply") : apply({ row })}>Принять исправление</button>}
      <button type="button" className={secondary} onClick={() => protectedItem ? setConfirm("exclude") : exclude(false)}>Исключить факт</button>
      {unresolved.some(issue => issue.path !== "contextChain") && <button type="button" className={secondary} onClick={defer}>Отложить</button>}
      <button type="button" className={secondary} aria-pressed={focused} onClick={focus}>{focused ? "Убрать из перепроверки" : "Перепроверить"}</button>
    </div>}
  </article>;
}

interface Props {
  row: ReviewRow;
  label: string;
  prepared?: Correction;
  toggle: () => void;
  focused: boolean;
  focus: () => void;
  apply: (item: Correction) => void;
  decide: (action: "confirmed" | "rejected" | "deferred", reason?: string) => void;
}

export function ReviewIssue(props: Props) {
  // При внешнем решении (массовом применении, отмене) старая форма больше недействительна.
  return <article aria-label={props.label} className="min-w-0 border-t border-[var(--ink-1)]/20 py-4 text-sm">
    <IssueContent key={`${decisionState(props.row)}:${props.row.stale}`} {...props} />
  </article>;
}

function IssueContent({ row, label, prepared, toggle, focused, focus, apply, decide }: Props) {
  const { path, decision, live, proposed, errors } = row;
  const field = path.split(".").at(-1);
  const [mode, setMode] = useState<"edit" | "reject" | "confirm">();
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState<Correction>();
  const closed = decision && decision.action !== "deferred";
  const restricted = row.locked || removesValue(live, proposed);
  const ready = !closed && proposed !== null && !errors.length && !row.stale;

  function submit(change: Correction) {
    setError("");
    if (!change.confirm && (row.locked || removesValue(live, change.value ?? proposed))) {
      setConfirmation(change); setMode("confirm"); return;
    }
    try { apply(change); setMode(undefined); }
    catch (e) { setError((e as Error).message); }
  }

  const body = <div className="space-y-3 pt-3">
    <div className="grid min-w-0 gap-4 leading-relaxed sm:grid-cols-2">
      <div className="min-w-0"><p className="mb-1 text-[var(--ink-1)]">В черновике</p><Value value={live} field={field} /></div>
      <div className="min-w-0"><p className="mb-1 text-[var(--ink-1)]">Предложение</p>
        {proposed === null ? "Готовой замены нет" : <Value value={proposed} field={field} />}
      </div>
    </div>
    <details>
      <summary className="cursor-pointer py-1 font-medium">Обоснование и источники</summary>
      <code className="text-xs text-[var(--ink-1)]">{path}</code>
      <p className="my-2 whitespace-pre-wrap leading-relaxed">{row.problem}</p>
      {row.sources.map(({ title, url, place }, i) => <p key={i}>
        <a className="text-[var(--collection-primary)] underline underline-offset-2" href={url} target="_blank" rel="noreferrer">{title}</a>{place && ` · ${place}`}
      </p>)}
      {!row.sources.length && <p className="text-[var(--ink-1)]">Источники не указаны</p>}
    </details>
    {row.stale && <div className="space-y-1 border-l-2 border-[var(--collection-primary)] pl-3">
      <p>После отправки изменились данные или связанные поля. Предложение могло устареть.</p>
      <details><summary className="cursor-pointer">В отправленном снимке</summary><Value value={row.current} field={field} /></details>
    </div>}
    {row.locked && <p>Поле закреплено. Для замены нужно отдельное подтверждение.</p>}
    {prepared?.value !== undefined && <div>Подготовленное значение: <Value value={prepared.value} field={field} /></div>}
    {!closed && errors.map((message, i) => <p key={i} className="text-[var(--collection-primary)]">{message.replace(`${path}: `, "Предложение: ")}</p>)}
    {decision?.comment && <p className="font-medium">Причина: {decision.comment}</p>}
    {decision?.action === "deferred" && <p className="font-medium">{actions.deferred}</p>}
    {!mode && <div className="flex flex-wrap gap-2">
      {ready && <button type="button" className={secondary} onClick={() => submit({ row })}>Принять исправление</button>}
      {!closed && !row.stale && <button type="button" className={secondary} onClick={() => {
        setMode("edit"); setError("");
      }}>Изменить вручную</button>}
      {!closed && <>
        <button type="button" className={secondary} onClick={() => decide("confirmed")}>Оставить текущее</button>
        <button type="button" className={secondary} onClick={() => setMode("reject")}>Отклонить</button>
        {!decision && <button type="button" className={secondary} onClick={() => decide("deferred")}>Отложить</button>}
      </>}
      <button type="button" className={secondary} aria-pressed={focused} onClick={focus}>{focused ? "Убрать из перепроверки" : "Перепроверить"}</button>
    </div>}
    {mode === "reject" && <div className="space-y-2">
      <label>Причина отклонения<textarea className={control} value={reason} maxLength={32768} onChange={e => setReason(e.target.value)} /></label>
      <button type="button" className={primary} disabled={!reason.trim()} onClick={() => { decide("rejected", reason); setMode(undefined); }}>Подтвердить отклонение</button>
    </div>}
    {mode === "edit" && <ReviewValueEditor row={row} prepared={prepared?.value} submit={value => submit({ row, value })} />}
    {mode === "confirm" && confirmation && <div className="space-y-2">
      <p>Правка заменит закреплённое значение или удалит часть заполненных данных. Подтвердите изменение.</p>
      <button type="button" className={primary} onClick={() => submit({ ...confirmation, confirm: true })}>Подтвердить замену</button>
    </div>}
    {mode && <button type="button" className={secondary} onClick={() => { setMode(undefined); setError(""); }}>Отмена</button>}
    {error && <p role="alert">{error}</p>}
  </div>;

  if (closed) return <details>
    <summary className="cursor-pointer font-medium">{label} <span className="text-[var(--ink-1)]">· {actions[decision.action]}</span></summary>
    {body}
  </details>;
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label className="flex min-w-0 items-center gap-2 font-medium">
        <input type="checkbox" aria-label={`Выбрать ${label}`} disabled={!prepared && (!ready || restricted)} checked={!!prepared} onChange={toggle} />
        <span className="[overflow-wrap:anywhere]">{label}</span>
      </label>
      <span className="font-medium text-[var(--collection-primary)]">{statuses[row.status]}</span>
    </div>
    {body}
  </>;
}

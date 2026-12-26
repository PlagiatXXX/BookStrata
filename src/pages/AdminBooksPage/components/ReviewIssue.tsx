import { useState } from "react";
import { statuses, type ReviewRow } from "../editorial/review";
import { removesValue, type Correction } from "../editorial/reviewActions";
import { control, primary, secondary } from "./EditorialControls";
import { Value } from "./ImportRows";

const actions = { accepted: "Принято", edited: "Исправлено вручную", confirmed: "Оставлено текущее значение",
  deferred: "Решение отложено", rejected: "Отклонено" };

interface Props {
  row: ReviewRow;
  prepared?: Correction;
  toggle: () => void;
  focused: boolean;
  focus: () => void;
  apply: (item: Correction) => void;
  decide: (action: "confirmed" | "rejected" | "deferred", reason?: string) => void;
}

export function ReviewIssue({ row, prepared, toggle, focused, focus, apply, decide }: Props) {
  const { path, decision, live, proposed, errors } = row;
  const [mode, setMode] = useState<"edit" | "reject" | "confirm">();
  const [reason, setReason] = useState("");
  const [text, setText] = useState("");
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

  return <article aria-label={path} className="min-w-0 space-y-3 border-t border-[var(--ink-1)]/20 py-5 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label className="flex min-w-0 items-center gap-2 font-medium">
        <input type="checkbox" aria-label={`Выбрать ${path}`} disabled={!prepared && (!ready || restricted)} checked={!!prepared} onChange={toggle} />
        <span className="[overflow-wrap:anywhere]">{path}</span>
      </label>
      <span className="font-medium text-[var(--collection-primary)]">{statuses[row.status]}</span>
    </div>
    <div className="grid min-w-0 gap-4 leading-relaxed sm:grid-cols-2">
      <div className="min-w-0"><p className="mb-1 text-[var(--ink-1)]">В черновике</p><Value value={live} /></div>
      <div className="min-w-0"><p className="mb-1 text-[var(--ink-1)]">Предложение</p>
        {proposed === null ? "Готовой замены нет" : <Value value={proposed} />}
      </div>
    </div>
    <details>
      <summary className="cursor-pointer py-1 font-medium">Обоснование и источники</summary>
      <p className="my-2 whitespace-pre-wrap leading-relaxed">{row.problem}</p>
      {row.sources.map(({ title, url, place }, i) => <p key={i}>
        <a className="text-[var(--collection-primary)] underline underline-offset-2" href={url} target="_blank" rel="noreferrer">{title}</a>{place && ` · ${place}`}
      </p>)}
      {!row.sources.length && <p className="text-[var(--ink-1)]">Источники не указаны</p>}
    </details>
    {row.stale && <div className="space-y-1 border-l-2 border-[var(--collection-primary)] pl-3">
      <p>После отправки изменились данные или связанные поля. Предложение могло устареть.</p>
      <details><summary className="cursor-pointer">В отправленном снимке</summary><Value value={row.current} /></details>
    </div>}
    {row.locked && <p>Поле закреплено. Для замены нужно отдельное подтверждение.</p>}
    {prepared?.value !== undefined && <div>Подготовленное значение: <Value value={prepared.value} /></div>}
    {!closed && errors.map((message, i) => <p key={i} className="text-[var(--collection-primary)]">{message}</p>)}
    {decision && <p className="font-medium">{actions[decision.action]}{decision.comment && `: ${decision.comment}`}</p>}
    {!mode && <div className="flex flex-wrap gap-2">
      {ready && <button type="button" className={secondary} onClick={() => submit({ row })}>Принять исправление</button>}
      {!closed && !row.stale && <button type="button" className={secondary} onClick={() => {
        setMode("edit"); setText(JSON.stringify(proposed ?? live ?? null, null, 2)); setError("");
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
    {mode === "edit" && <div className="space-y-2">
      <label>Новое значение JSON<textarea className={control} rows={5} value={text} onChange={e => setText(e.target.value)} /></label>
      <button type="button" className={primary} onClick={() => {
        try { submit({ row, value: JSON.parse(text) }); }
        catch { setError("Проверьте синтаксис JSON. Текст нужно заключить в двойные кавычки."); }
      }}>Проверить и применить</button>
    </div>}
    {mode === "confirm" && confirmation && <div className="space-y-2">
      <p>Правка заменит закреплённое значение или удалит часть заполненных данных. Подтвердите изменение.</p>
      <button type="button" className={primary} onClick={() => submit({ ...confirmation, confirm: true })}>Подтвердить замену</button>
    </div>}
    {mode && <button type="button" className={secondary} onClick={() => { setMode(undefined); setError(""); }}>Отмена</button>}
    {error && <p role="alert">{error}</p>}
  </article>;
}

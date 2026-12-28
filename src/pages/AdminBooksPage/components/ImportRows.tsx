import { fieldAt, sectionServiceFields, kinds, missingSource, passportServiceFields, type Comparison, type ImportRow } from "../editorial/compare";
import { FactIconPicker } from "./EditorialFacts";
import { CharacterRows } from "./CharacterRows";
import { labels, readable } from "../editorial/fieldLabels";
import type { EditorialPayload } from "@/lib/adminBooksApi";
import { Icon } from "@/components/Icon";
import { secondary } from "./EditorialControls";

function blank(value: unknown) {
  return value == null || value === "" || (Array.isArray(value) && !value.length);
}

export function Value({ value, field, compact, names }: {
  value: unknown; field?: string; compact?: boolean; names?: Map<string, string>;
}) {
  if (blank(value)) return compact ? null : <span className="text-[var(--ink-1)]">Пусто</span>;
  if (Array.isArray(value)) {
    // При ошибке сопоставления обе стороны показываются как исходные списки, у каждой свои ключи.
    if (field === "characters") {
      names = new Map();
      for (const hero of value) {
        if (typeof hero?.key === "string" && typeof hero.name === "string") {
          names.set(hero.key, names.has(hero.key) ? hero.key : hero.name);
        }
      }
    }
    return <ol className="list-decimal space-y-2 pl-5">{value.map((item, i) => <li key={i}><Value value={item} names={names} field={field} compact={compact} /></li>)}</ol>;
  }
  if (value && typeof value === "object") return <dl className="space-y-1">{Object.entries(value).filter(([, val]) => !compact || !blank(val)).map(([key, val]) => (
    <div key={key}><dt className="inline text-[var(--ink-1)]">{labels[key] ?? key}: </dt><dd className="inline"><Value value={val} names={names} field={key} compact={compact} /></dd></div>
  ))}</dl>;
  if (typeof value === "boolean") return <span>{value ? "Да" : "Нет"}</span>;
  const text = field === "to" ? names?.get(String(value)) ?? String(value) : String(value);
  const translated = field === "fields" ? labels[text.split(".").at(-1)!] : field && readable[field]?.[text];
  return <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">{typeof translated === "string" ? translated : text}</span>;
}

interface Props {
  result: Comparison;
  shownOmissions?: EditorialPayload["omissions"];
  selected: string[];
  toggle: (path: string) => void;
  correct: (path: string) => void;
  changeIcon?: (path: string, icon: string) => void;
  keepProtected: (paths: string[]) => void;
}

function FactRows({ row, selected, toggle, correct, changeIcon }: Pick<Props, "selected" | "toggle" | "correct" | "changeIcon"> & { row: ImportRow }) {
  const items = row.facts?.items ?? [];
  const replace = row.kind === "locked" || row.kind === "conflict";
  const enabled = !replace || selected.includes(row.path);
  return <div className="mb-3 space-y-3 rounded-lg bg-[var(--bg-1)] p-3 sm:p-4">
    {replace && <div className="space-y-2">
      <details className="text-sm">
        <summary className="cursor-pointer">Факты и цитата в черновике</summary>
        <Value value={row.current} />
      </details>
      {!!row.protectedPaths?.length && <p className="text-sm [overflow-wrap:anywhere]">Защищено: {row.protectedPaths.join(", ")}</p>}
      <label className="flex items-center gap-2 font-medium">
        <input type="checkbox" checked={enabled} onChange={() => toggle(row.path)} />
        {row.kind === "locked" ? "Заменить защищённый список выбранными пунктами" : "Заменить список выбранными пунктами"}
      </label>
      <p className="text-sm">При замене прежние пункты, которых нет в выборе, будут удалены вместе с их закреплениями и причинами пропусков. Без выбора список сохранится.</p>
    </div>}
    <p className="text-sm text-[var(--ink-1)]" aria-live="polite">Выбрано: {items.filter(item => selected.includes(item.path)).length} из {items.length}</p>
    <ol className="divide-y divide-[var(--ink-1)]/20">
      {items.map(({ path, value }, index) => <li key={path} className="space-y-1 py-2">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <label className="flex min-h-11 min-w-0 flex-[1_1_14rem] items-center gap-2 font-medium [overflow-wrap:anywhere]">
            <input type="checkbox" disabled={!enabled} checked={selected.includes(path)} onChange={() => toggle(path)} />
            {value.icon === "format_quote" ? <><Icon name="format_quote" aria-hidden="true" />Цитата: {value.title}</> : value.title}
          </label>
          {value.icon !== "format_quote" && <FactIconPicker item={value} index={index}
            onChange={enabled && changeIcon && selected.includes(path) ? icon => changeIcon(path, icon) : undefined} />}
        </div>
        <details className="space-y-2 pl-5 text-sm leading-relaxed">
          <summary className="cursor-pointer text-[var(--ink-1)]">Текст и источники</summary>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{value.text}</p>
          <Value value={value.sources} />
          <button type="button" className={secondary} aria-label={`Исправить ${path}`} onClick={() => correct(path)}>Исправить</button>
        </details>
      </li>)}
    </ol>
  </div>;
}

function InsightRows({ row, selected, toggle, correct }: Pick<Props, "selected" | "toggle" | "correct"> & { row: ImportRow }) {
  const items = row.insightItems ?? [];
  const terms = row.path === "insights.terms";
  const title = terms ? "Термины" : "Вопросы для обсуждения";
  const replace = row.kind !== "new";
  const locked = row.kind === "locked";
  const enabled = !replace || selected.includes(row.path);
  return <div className="mb-3 space-y-2 rounded-lg bg-[var(--bg-1)] p-3 sm:p-4">
    <p className="font-medium">{title} · {items.length}</p>
    {replace && <div className="space-y-2">
      {Array.isArray(row.current) && row.current.length > 0 && <details className="space-y-2 text-sm">
        <summary className="cursor-pointer">{title} в черновике</summary>
        <Value value={row.current} compact />
      </details>}
      <label className="flex min-h-11 items-center gap-2 font-medium">
        <input type="checkbox" checked={enabled} onChange={() => toggle(row.path)} />
        Заменить {locked && "защищённые "}{terms ? "термины" : "вопросы"} выбранными пунктами
      </label>
      <p className="text-sm text-[var(--ink-1)]">Без выбора черновик не изменится. При замене останутся только выбранные пункты.</p>
    </div>}
    <ul className="divide-y divide-[var(--ink-1)]/20">
      {items.map(({ path, value }, index) => {
        const term = typeof value !== "string";
        const label = term ? value.term : value;
        const editButton = <button type="button" className={secondary} onClick={() => correct(path)}
          aria-label={`Исправить ${term ? `термин «${label}»` : `вопрос ${index + 1}`}`}>Исправить</button>;
        return <li key={path} className="space-y-1 py-2">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 [overflow-wrap:anywhere]">
              <input type="checkbox" checked={selected.includes(path)} disabled={!enabled} onChange={() => toggle(path)} />
              {label}
            </label>
            {!term && editButton}
          </div>
          {term && <details className="space-y-2 pl-5 text-sm leading-relaxed">
            <summary className="cursor-pointer text-[var(--ink-1)]">Определение</summary>
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{value.definition}</p>
            {value.context?.trim() && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">Контекст: {value.context}</p>}
            {editButton}
          </details>}
        </li>;
      })}
    </ul>
  </div>;
}

function serviceExtra(result: Comparison, row: ImportRow) {
  if (result.section === "insights" || result.section === "characters") return sectionServiceFields.has(row.path) && row.kind !== "invalid";
  return (result.section === "guide" || result.section === "chain") && sectionServiceFields.has(row.path)
    && (row.kind === "new" || row.kind === "conflict" || (result.section === "chain" && row.kind === "same"));
}

function panels(result: Comparison, shownOmissions: Props["shownOmissions"]) {
  const passport = result.section === "passport";
  const compact = result.section === "insights" || result.section === "characters";
  const extras = result.rows.filter(row => serviceExtra(result, row));
  const groups = Object.entries(kinds).flatMap(([kind, title]) => {
    const rows = result.rows.filter(row => row.kind === kind && !extras.includes(row)
      && (!compact || kind !== "same" || !blank(row.value)));
    if (passport && kind === "new") {
      const sources = rows.filter(row => row.path === "sources");
      const fields = rows.filter(row => !passportServiceFields.has(row.path));
      const service = rows.filter(row => passportServiceFields.has(row.path) && row.path !== "sources");
      return [
        { title, rows: fields, count: fields.length, open: false },
        { title: "Источники", rows: sources, count: Array.isArray(sources[0]?.value) ? sources[0].value.length : 0, open: false },
        { title: "Служебная информация", rows: service, count: service.length, open: false },
      ].filter(panel => panel.rows.length);
    }
    if ((passport || compact || result.section === "chain") && !rows.length) return [];
    const count = rows.reduce((total, row) => total + (row.facts?.items.length ?? row.characters?.items.length ?? 1), 0);
    if (result.section === "chain" && !count) return [];
    return [{ title, rows, count, open: kind !== "same" && rows.length > 0 }];
  });
  for (const row of extras) {
    if (row.kind === "same" && (!Array.isArray(row.value) || !row.value.length)) continue;
    if (result.section === "characters" && row.path === "omissions" && Array.isArray(row.value)) {
      const items = result.rows.find(entry => entry.characters)?.characters?.items;
      const value = (shownOmissions ?? row.value).map(item => {
        const match = /^characters\[(\d+)\]\.(\w+)/.exec(item.path);
        const hero = match && items?.[Number(match[1])]?.value;
        const label = match && (match[2] === "quote" ? "реплика" : labels[match[2]]?.toLowerCase());
        return { ...item, path: hero && label ? `${hero.name}: ${label}` : "Персонажи" };
      });
      if (value.length) groups.push({ title: labels[row.path], rows: [{ ...row, value }], count: value.length, open: false });
      continue;
    }
    groups.push({ title: labels[row.path], rows: [row], count: Array.isArray(row.value) ? row.value.length : 1, open: false });
  }
  return groups;
}

export function ImportRows({ result, selected, shownOmissions, toggle, correct, keepProtected, changeIcon }: Props) {
  return <div className="divide-y divide-[var(--ink-1)]/20">
    {panels(result, shownOmissions).map(({ title, rows, count, open }) => {
      return <details key={title} open={open}>
        <summary className="cursor-pointer py-3 font-medium"><span>{title}</span> · {count}</summary>
        {rows.map(row => {
          const { kind, path, current, value, protectedPaths, replaceWhole } = row;
          if (row.facts && row.kind !== "same") return <FactRows key={path} row={row} selected={selected} toggle={toggle} correct={correct} changeIcon={changeIcon} />;
          if (row.insightItems && row.kind !== "same") return <InsightRows key={path} row={row} selected={selected} toggle={toggle} correct={correct} />;
          if (row.characters) return <CharacterRows key={path} row={row} selected={selected} toggle={toggle} correct={correct} keepProtected={keepProtected} />;
          if (result.section === "chain" && kind === "invalid") {
            const heading = fieldAt(value, "title");
            return <div key={path} className="mb-3 space-y-2 rounded-lg bg-[var(--bg-1)] p-3 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="[overflow-wrap:anywhere]">Пропущено: {typeof heading === "string" && heading.trim() ? heading : path}</span>
                <button type="button" className={secondary} aria-label={`Исправить ${path}`} onClick={() => correct(path)}>Исправить</button>
              </div>
              <details className="text-sm"><summary className="cursor-pointer">Данные пункта</summary><Value value={value} /></details>
            </div>;
          }
          const blocked = missingSource(result, path, selected);
          const label = labels[path.split(".").at(-1)!] ?? path;
          const extra = serviceExtra(result, row);
          const fresh = ((result.section === "passport" || result.section === "guide" || result.section === "insights") && kind === "new") || extra;
          const compact = result.section === "insights" || result.section === "characters";
          const field = path === "characters" ? path : undefined;
          const values = fresh || (compact && (kind === "same" || blank(current)))
            ? <div className="text-sm leading-relaxed"><Value value={value} field={field} compact={compact} /></div> : (
            <div className="grid min-w-0 gap-4 text-sm leading-relaxed sm:grid-cols-2">
              <div className="min-w-0"><div className="mb-1 text-[var(--ink-1)]">В черновике</div><Value value={current} field={field} compact={compact} /></div>
              {kind !== "same" && <div className="min-w-0"><div className="mb-1 text-[var(--ink-1)]">В ответе</div><Value value={value} field={field} compact={compact} /></div>}
            </div>
          );
          return <div key={path} className="mb-3 space-y-3 rounded-lg bg-[var(--bg-1)] p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex min-w-0 items-center gap-2 font-medium">
                {kind !== "invalid" && kind !== "same" && <input type="checkbox" checked={selected.includes(path)} disabled={blocked}
                  aria-label={kind === "locked" ? `Заменить защищённое поле ${path}` : `Применить ${path}`} onChange={() => toggle(path)} />}
                {kind === "locked" ? `Заменить защищённое поле: ${label}`
                  : extra && kind !== "same" ? `Применить: ${label.toLowerCase()}` : label}
              </label>
              {value !== undefined && kind !== "same" && <button type="button" className={secondary} aria-label={`Исправить ${path}`} onClick={() => correct(path)}>Исправить</button>}
            </div>
            {blocked && <p className="text-sm">Сначала выберите источники из этого ответа.</p>}
            {replaceWhole && <p className="text-sm">Издание отличается. Если выбрать его, все реквизиты прежнего выпуска будут заменены, включая пустые поля.</p>}
            {kind === "locked" && !!protectedPaths?.length && !protectedPaths.includes(path) && <div className="space-y-2">
              <p className="text-sm">Закреплено: {protectedPaths.join(", ")}</p>
              {!replaceWhole && !path.startsWith("dna.") && path !== "book.series" && <button type="button" className={`${secondary} whitespace-normal!`} onClick={() => keepProtected(protectedPaths)}>
                Оставить закреплённые значения
              </button>}
            </div>}
            {result.section === "passport" && passportServiceFields.has(path) && (kind === "locked" || kind === "conflict")
              ? <details><summary className="cursor-pointer text-sm">Сравнить записи</summary>{values}</details> : values}
          </div>;
        })}
      </details>;
    })}
  </div>;
}

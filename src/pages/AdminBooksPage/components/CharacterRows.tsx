import type { ImportRow } from "../editorial/compare";
import { selectedCharacters, type Character } from "../editorial/characterSelection";
import { secondary } from "./EditorialControls";

interface Props {
  row: ImportRow;
  selected: string[];
  toggle: (path: string) => void;
  correct: (path: string) => void;
  keepProtected: (paths: string[]) => void;
}

function Portrait({ hero, names }: { hero: Character; names: Map<string | undefined, string | undefined> }) {
  const aliases = [hero.originalName, ...hero.aliases ?? []].filter(name => name && name !== hero.name);
  const relations = hero.relations?.flatMap(edge => {
    const name = names.get(edge.to);
    return name && edge.label ? [`${name} — ${edge.label}`] : [];
  }) ?? [];
  const quote = hero.quote;
  return <div className="space-y-2 text-sm leading-relaxed">
    {!!aliases.length && <p className="text-[var(--ink-1)]">{aliases.join(" · ")}</p>}
    {hero.description && <p className="whitespace-pre-wrap">{hero.description}</p>}
    {!!hero.traits?.length && <ul className="flex flex-wrap gap-1.5" aria-label="Черты характера">
      {hero.traits.map(trait => <li key={trait} className="rounded-full bg-[var(--ink-1)]/10 px-2.5 py-0.5">{trait}</li>)}
    </ul>}
    {!!relations.length && <div>
      <p className="font-medium">Связи · {relations.length}</p>
      <ul>{relations.map((line, i) => <li key={i}>{line}</li>)}</ul>
    </div>}
    {quote?.text && <blockquote className="border-l-2 border-[var(--collection-primary)] pl-3">
      <p>{quote.text}</p>
      <footer className="text-[var(--ink-1)]">{[quote.edition, quote.translator, quote.source?.title, quote.source?.place].filter(Boolean).join(" · ")}</footer>
      {quote.source?.url && <p>{quote.source.url}</p>}
    </blockquote>}
    {!!hero.privateAliases?.length && <details>
      <summary className="cursor-pointer text-[var(--ink-1)]">Служебные имена · {hero.privateAliases.length}</summary>
      <p>{hero.privateAliases.join(" · ")}</p>
    </details>}
  </div>;
}

export function CharacterRows({ row, selected, toggle, correct, keepProtected }: Props) {
  const items = row.characters!.items;
  const current: Character[] = Array.isArray(row.current) ? row.current : [];
  const readonly = row.kind === "same";
  const replace = row.kind === "locked" || row.kind === "conflict";
  const enabled = !replace || selected.includes(row.path);
  const preview = readonly || !enabled ? items.map(item => item.value) : selectedCharacters(items, selected);
  const names = new Map(preview.map(hero => [hero.key, hero.name]));
  const oldNames = new Map(current.map(hero => [hero.key, hero.name]));
  const matched = preview.filter(hero => oldNames.get(hero.key) === hero.name).length;
  const relationCount = preview.reduce((total, hero) => total + (hero.relations?.length ?? 0), 0);
  const main = items.filter(item => item.value.role === "main").length;
  const protectedPaths = row.protectedPaths ?? [];
  return <div className="mb-3 space-y-2 rounded-lg bg-[var(--bg-1)] p-3 [overflow-wrap:anywhere] sm:p-4">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
      <p className="font-medium">Персонажи · {items.length}</p>
      <p className="text-sm text-[var(--ink-1)]">Главные: {main} · Второстепенные: {items.length - main}</p>
    </div>
    {replace && <p aria-live="polite" className="text-sm font-medium">
      Совпало: {matched} · Новых: {preview.length - matched} · Связей: {relationCount}
    </p>}
    {replace && <div className="space-y-2 text-sm">
      {!!current.length && <details>
        <summary className="cursor-pointer">Персонажи в черновике · {current.length}</summary>
        {current.map((hero, i) => <div key={i} className="space-y-1 py-2">
          <p className="font-medium">{hero.name}</p><Portrait hero={hero} names={oldNames} />
        </div>)}
      </details>}
      <label className="flex min-h-11 items-center gap-2 font-medium">
        <input type="checkbox" checked={enabled} onChange={() => toggle(row.path)} />
        {row.kind === "locked" ? "Заменить защищённый список персонажей" : "Заменить список персонажей"}
      </label>
      <p>При замене останутся выбранные герои и связи между ними. Без выбора список не изменится.</p>
      {protectedPaths.length > 0 && !protectedPaths.includes(row.path) && <button type="button" className={secondary}
        onClick={() => keepProtected(protectedPaths)}>Оставить закреплённые значения</button>}
    </div>}
    <ul className="divide-y divide-[var(--ink-1)]/20">
      {items.map(({ path, value, required }) => <li className="flex items-start gap-1" key={path}>
        {!readonly && <label className="flex min-h-11 min-w-8 items-center justify-center">
          <input type="checkbox" aria-label={value.name} checked={selected.includes(path)} disabled={!enabled || required} onChange={() => toggle(path)} />
        </label>}
        <details className="min-w-0 flex-1 pb-2" open={value.role === "main"}>
          <summary className="min-h-11 cursor-pointer py-3 font-medium">
            {value.name} <span className="text-sm font-normal text-[var(--ink-1)]">· {value.role === "main" ? "Главная роль" : "Второстепенная роль"}</span>
            {replace && <span className="ml-2 text-sm font-normal text-[var(--ink-1)]">
              {oldNames.get(value.key) === value.name ? "Есть в черновике" : "Новый"}
            </span>}
          </summary>
          <Portrait hero={value} names={names} />
          {!readonly && required && <p className="mt-2 text-sm text-[var(--ink-1)]">Нельзя исключить: у персонажа есть привязки или защищённые данные.</p>}
          {!readonly && <button type="button" className={`${secondary} mt-2`} aria-label={`Исправить персонажа «${value.name}»`}
            onClick={() => correct(path)}>Исправить</button>}
        </details>
      </li>)}
    </ul>
  </div>;
}

import { useState, type ReactNode } from "react";
import type { EditorialPayload } from "@/lib/adminBooksApi";
import { lines, shiftPaths } from "../editorial/fields";
import type { Section } from "../editorial/progress";
import { useEditorialMatching, type CatalogKind } from "../hooks/useEditorialMatching";
import { control, Field, group, More, pair, secondary } from "./EditorialControls";

interface Props {
  data: EditorialPayload;
  section: Section;
  change: (patch: Partial<EditorialPayload>) => void;
}

type Hero = NonNullable<EditorialPayload["characters"]>[number];
type Entry = NonNullable<EditorialPayload["dictionary"]>[number];

interface Target {
  kind: CatalogKind;
  label: string;
  name: string;
  details?: string;
  id?: number | null;
  taken?: (id: number) => boolean;
  link: (id: number | null) => void;
  children?: ReactNode;
}

interface ResultsProps extends Pick<Target, "kind" | "id" | "taken" | "link"> {
  q: string;
  page: number;
  setPage: (page: number) => void;
}

function Results({ kind, q, page, setPage, id: current, taken, link }: ResultsProps) {
  const { data, isPending, isError, refetch } = useEditorialMatching(kind, q, page);
  const action = current == null ? "Связать" : "Заменить связь";
  if (isPending) return <p role="status">Ищем в каталоге…</p>;
  if (isError) return <div className="flex flex-wrap items-center gap-2">
    <p role="alert">Не удалось выполнить поиск.</p>
    <button type="button" className={secondary} onClick={() => void refetch()}>Повторить</button>
  </div>;
  return <>
    {!data.items.length && <p role="status">Ничего не найдено. Попробуйте другое написание.</p>}
    <ul className="max-h-80 divide-y divide-[var(--ink-1)]/20 overflow-y-auto">
      {data.items.map(({ id, name, details, href }) => {
        const occupied = taken?.(id);
        return <li key={id} className="flex flex-wrap items-center gap-2 py-2">
          <div className="min-w-0 flex-1 basis-44 wrap-anywhere">
            {href ? <a className="underline" href={href} target="_blank" rel="noreferrer">{name}</a> : name} · №{id}
            {details && <p className="text-[var(--ink-1)]">{details}</p>}
          </div>
          {id === current ? <span>Текущая запись</span> : (
            <button type="button" className={secondary} disabled={occupied} aria-label={`${action}: ${name} (№${id})`}
              onClick={() => link(id)}>{occupied ? "Уже в книге" : action}</button>
          )}
        </li>;
      })}
    </ul>
    {(page > 1 || data.more) && <div className="flex items-center gap-2">
      <button type="button" className={secondary} disabled={page === 1} onClick={() => setPage(page - 1)}>Назад</button>
      {page}
      <button type="button" className={secondary} disabled={!data.more} onClick={() => setPage(page + 1)}>Далее</button>
    </div>}
  </>;
}

function CatalogRow({ kind, label, name, details, id, taken, link, children }: Target) {
  const [query, setQuery] = useState(name);
  const [page, setPage] = useState(0);
  const q = query.trim();
  return <div className={`${group} text-sm`}>
    <div className="flex flex-wrap items-center gap-2">
      <div className="min-w-0 flex-1 basis-44 wrap-anywhere">
        <p className="font-medium first-letter:uppercase">{label}: {name}</p>
        {details && <p className="text-[var(--ink-1)]">{details}</p>}
      </div>
      {id != null && <>
        <span>Запись №{id}</span>
        <button type="button" className={secondary} aria-label={`Отвязать: ${label}`} onClick={() => link(null)}>Отвязать</button>
      </>}
      {children}
    </div>
    <div className="flex gap-2">
      <input className={control} type="search" autoComplete="off" aria-label={`Поиск: ${label}`} value={query}
        placeholder={kind === "author" ? "Имя или псевдоним" : "Другое написание"}
        onChange={e => { setQuery(e.target.value); setPage(0); }}
        onKeyDown={e => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          if (q) setPage(1);
        }} />
      <button type="button" className={secondary} disabled={!q} aria-label={`${page ? "Скрыть" : "Найти"}: ${label}`}
        onClick={() => setPage(page ? 0 : 1)}>{page ? "Скрыть" : "Найти"}</button>
    </div>
    {page > 0 && <Results kind={kind} q={q} page={page} setPage={setPage} id={id} taken={taken} link={link} />}
  </div>;
}

function PassportMatches({ data: { book }, change }: Omit<Props, "section">) {
  const { authors = [], series } = book;
  const ids = authors.map((_, i) => book.authorIds?.[i] ?? (i === 0 ? book.authorId : null) ?? null);
  return <>
    <p className="text-sm text-[var(--ink-1)]">Ищите по имени или псевдониму. При привязке сохранятся написания из паспорта.</p>
    {authors.map((name, i) => (name.trim() || ids[i]) ? (
      <CatalogRow key={`${i}:${name}:${ids[i]}`} kind="author" label={`автор ${i + 1}`} name={name} id={ids[i]}
        taken={id => ids.includes(id)} link={id => {
          const authorIds = ids.map((current, j) => j === i ? id : current);
          change({ book: { ...book, authorIds, authorId: authorIds[0] } });
        }} />
    ) : null)}
    {series && (series.name?.trim() || series.originalName?.trim() || series.id) ? (
      <CatalogRow key={`series:${series.name}:${series.originalName}:${series.id}`} kind="series" label="цикл"
        name={series.name || series.originalName || ""} id={series.id}
        details={[series.name && series.originalName, series.number != null && `Том ${series.number}`, ...authors].filter(Boolean).join(" · ")}
        link={id => change({ book: { ...book, series: { ...series, id } } })} />
    ) : <p className="text-sm text-[var(--ink-1)]">Для поиска цикла укажите его название в паспорте.</p>}
  </>;
}

function dictionaryEntry(hero: Hero): Entry | null {
  const normalized = (value: string) => value.trim().toLowerCase();
  const hidden = new Set(hero.privateAliases?.map(normalized));
  const { name } = hero;
  if (!name?.trim() || hidden.has(normalized(name))) return null;
  const originalName = hero.originalName && hidden.has(normalized(hero.originalName)) ? null : hero.originalName;
  return { name, originalName, characterId: hero.characterId,
    aliases: hero.aliases?.filter(alias => !hidden.has(normalized(alias)) && normalized(alias) !== normalized(name)),
  };
}

function CharacterMatches({ data: { characters = [], dictionary = [] }, change }: Omit<Props, "section">) {
  return <>
    <p className="text-sm text-[var(--ink-1)]">Сверьте вселенную и варианты имени. Имена из других томов могут раскрывать сюжет. В карточку они не переносятся.</p>
    {characters.map((hero, i) => {
      const label = `персонаж ${i + 1}`;
      const entry = dictionaryEntry(hero);
      const recorded = hero.characterId != null && dictionary.some(item => item.characterId === hero.characterId);
      return <CatalogRow key={`${i}:${hero.key}:${hero.name}:${hero.characterId}`} kind="character" label={label}
        name={hero.name || hero.originalName || ""} id={hero.characterId}
        details={[hero.universeSlug, hero.originalName, ...hero.aliases ?? []].filter(Boolean).join(" · ")}
        taken={id => characters.some(item => item.characterId === id)}
        link={characterId => change({ characters: characters.map((item, j) => j === i ? { ...item, characterId } : item) })}>
        {recorded ? <span>В словаре</span> : entry && (
          <button type="button" className={secondary} aria-label={`В словарь: ${label}`}
            onClick={() => change({ dictionary: [...dictionary, entry] })}>В словарь</button>
        )}
      </CatalogRow>;
    })}
    {!characters.length && <p className="text-sm">Сначала добавьте персонажа.</p>}
  </>;
}

function Dictionary({ data, change }: Omit<Props, "section">) {
  const { dictionary = [] } = data;
  const linked = (data.characters ?? []).flatMap(hero => hero.characterId == null ? [] : [{ id: hero.characterId, name: hero.name }]);
  return <More title="Словарь имён">
    <p className="text-sm text-[var(--ink-1)]">Для следующих запросов укажите только безопасные для этого тома имена. Служебные варианты оставьте в карточке персонажа.</p>
    {dictionary.map((entry, i) => {
      function update(patch: Partial<Entry>) {
        change({ dictionary: dictionary.map((item, j) => i === j ? { ...item, ...patch } : item) });
      }
      return <div key={i} className={group}>
        <div className={pair}>
          <Field label={`Согласованное имя ${i + 1}`} value={entry.name} onChange={name => update({ name })} />
          <Field label={`Оригинал ${i + 1}`} value={entry.originalName} onChange={originalName => update({ originalName })} />
        </div>
        <Field label={`Другие написания ${i + 1}`} value={entry.aliases?.join("\n")} rows={2} hint="По одному на строку"
          onChange={v => update({ aliases: lines(v) })} />
        <div className="flex flex-wrap items-center gap-2">
          {(linked.length > 0 || entry.characterId != null) && (
            <select className={`${control} flex-1 basis-52`} aria-label={`Персонаж в словаре ${i + 1}`} value={entry.characterId ?? ""}
              onChange={e => update({ characterId: Number(e.target.value) || null })}>
              <option value="">Без привязки к персонажу</option>
              {entry.characterId != null && !linked.some(item => item.id === entry.characterId) && (
                <option value={entry.characterId}>Запись №{entry.characterId} вне книги</option>
              )}
              {linked.map(({ id, name }) => <option key={id} value={id}
                disabled={dictionary.some((item, j) => j !== i && item.characterId === id)}>{name} · №{id}</option>)}
            </select>
          )}
          <button type="button" className={secondary} onClick={() => change({
            dictionary: dictionary.filter((_, j) => i !== j), ...shiftPaths(data, "dictionary", i),
          })}>Удалить имя {i + 1}</button>
        </div>
      </div>;
    })}
    <button type="button" className={secondary} onClick={() => change({ dictionary: [...dictionary, { name: "" }] })}>Добавить имя</button>
  </More>;
}

export function EditorialMatching({ data, section, change }: Props) {
  if (section !== "passport" && section !== "characters") return null;
  return <>
    <More title="Сопоставление с каталогом">
      <p className="text-sm">Перед привязкой сравните записи. Совпадения имён недостаточно. Изменения останутся в черновике.</p>
      {section === "passport" ? <PassportMatches data={data} change={change} /> : <CharacterMatches data={data} change={change} />}
    </More>
    <Dictionary data={data} change={change} />
  </>;
}

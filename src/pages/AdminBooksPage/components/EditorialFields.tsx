import { useState } from "react";
import type { EditorialPayload } from "@/lib/adminBooksApi";
import { omissionOptions } from "../editorial/omissions";
import { axes, axisKeys, editSection, sectionPath, type Section } from "../editorial/progress";
import { LockContext, lines, numberOrNull, shiftPaths } from "../editorial/fields";
import { Field, More, control, group, pair, secondary } from "./EditorialControls";
import { EditorialPassport } from "./EditorialPassport";
import { EditorialMatching } from "./EditorialMatching";
import { QuoteKindOptions } from "./ContextChainEditor";
import { InsightsOverview } from "./BookInsightsEditor";
import { CharacterRelations } from "./BookCharactersEditor";

interface Props {
  data: EditorialPayload;
  section: Section;
  edit: (payload: EditorialPayload) => void;
  upload: (file: File) => void;
}

function replaceAt<T>(items: T[], index: number, patch: Partial<T>) {
  return items.map((item, i) => index === i ? { ...item, ...patch } : item);
}

const reasons = {
  not_confirmed: "Не подтверждено", source_unavailable: "Источник недоступен", conflicting_data: "Противоречие",
  insufficient_materials: "Недостаточно материалов", edition_unknown: "Издание не установлено",
  not_applicable: "Неприменимо", editor_hidden: "Скрыто редактором", other: "Другая причина",
};

function AddOmission({ data, section, edit }: Pick<Props, "data" | "section" | "edit">) {
  const [field, setField] = useState("");
  const [reason, setReason] = useState<keyof typeof reasons | "">("");
  const options = omissionOptions(data, section);
  if (!options.length) return null;
  const selected = options.some(([path]) => path === field) ? field : "";
  return <More title="Причины пропусков">
    <div className={pair}>
      <label className="text-sm">Пустое поле
        <select aria-label="Пустое поле" className={control} value={selected} onChange={e => setField(e.target.value)}>
          <option value="">Выберите поле</option>
          {options.map(([path, label]) => <option key={path} value={path}>{label}</option>)}
        </select>
      </label>
      <label className="text-sm">Причина пропуска
        <select aria-label="Причина пропуска" className={control} value={reason} onChange={e => setReason(e.target.value as typeof reason)}>
          <option value="">Выберите причину</option>
          {Object.entries(reasons).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
    </div>
    <button type="button" className={secondary} disabled={!selected || !reason} onClick={() => {
      if (!selected || !reason) return;
      edit(editSection(data, section, { omissions: [...data.omissions ?? [], { path: selected, reason, manual: true }] }));
      setField(""); setReason("");
    }}>Добавить причину</button>
  </More>;
}

export function EditorialFields({ data, section, edit, upload }: Props) {
  const { guide = {}, dna = {}, insights = {}, contextChain = [], characters = [], locks = [], sources = [], omissions = [] } = data;
  const terms = insights.terms ?? [];
  const path = sectionPath(section);
  const change = (patch: Partial<EditorialPayload>) => edit(editSection(data, section, patch));
  function remove(list: string, index: number, patch: Partial<EditorialPayload>) {
    change({ ...patch, ...shiftPaths(data, list, index) });
  }
  function toggle(key: string) {
    edit({ ...data, locks: locks.includes(key) ? locks.filter(item => item !== key) : [...locks, key] });
  }
  return (
    <LockContext.Provider value={{ locks, toggle }}>
      {section === "passport" && <EditorialPassport data={data} change={change} upload={upload} />}
      {section === "guide" && (
        <>
          <Field label="Вводная фраза" path="guide.short_hook" rows={3} value={guide.short_hook} onChange={short_hook => change({ guide: { ...guide, short_hook } })} />
          <Field label="Как читать" path="guide.howToRead" rows={5} value={guide.howToRead} onChange={howToRead => change({ guide: { ...guide, howToRead } })} />
          <Field label="Что знать до чтения" path="guide.before" rows={4} hint="По одной подсказке на строку" value={guide.before?.join("\n")} onChange={v => change({ guide: { ...guide, before: lines(v) } })} />
          {(["likes", "friction"] as const).map(key => {
            const items = guide[key] ?? [];
            return (
              <div key={key} className={group}>
                <h3 className="font-semibold">{key === "likes" ? "Кому понравится" : "Что может помешать"}</h3>
                {items.map((item, i) => <div key={i} className={pair}>
                  <Field label="Предпочтение" path={`guide.${key}[${i}].preference`} value={item.preference} onChange={preference => change({ guide: { ...guide, [key]: replaceAt(items, i, { preference }) } })} />
                  <Field label="Обоснование" path={`guide.${key}[${i}].reason`} value={item.reason} onChange={reason => change({ guide: { ...guide, [key]: replaceAt(items, i, { reason }) } })} />
                  <button type="button" className={secondary} onClick={() => remove(`guide.${key}`, i, { guide: { ...guide, [key]: items.filter((_, j) => i !== j) } })}>
                    {key === "likes" ? "Удалить предпочтение" : "Удалить препятствие"}
                  </button>
                </div>)}
                <button type="button" className={secondary} onClick={() => change({ guide: { ...guide, [key]: [...items, {}] } })}>
                  {key === "likes" ? "Добавить предпочтение" : "Добавить препятствие"}
                </button>
              </div>
            );
          })}
        </>
      )}
      {section === "dna" && (
        <>
          <p className="text-sm text-[var(--ink-1)]">Оценка от 0 до 100 обязательна. При слабых данных укажите примерную оценку и честно опишите ограничение в обосновании.</p>
          {axisKeys.map(key => {
            const axis = dna[key] ?? {};
            const update = (patch: Partial<typeof axis>) => change({ dna: { ...dna, [key]: { ...axis, ...patch } } });
            return <div key={key} className="grid min-w-0 gap-4 sm:grid-cols-[14rem_minmax(0,1fr)]">
              <Field type="number" min={0} max={100} label={axes[key]} path={`dna.${key}.value`} value={axis.value} onChange={v => update({ value: numberOrNull(v) })} />
              <Field label={`Обоснование: ${axes[key].toLowerCase()}`} path={`dna.${key}.reason`} value={axis.reason} onChange={reason => update({ reason })} />
            </div>;
          })}
          <Field label="Анализ" path="dna.analysis" rows={5} value={dna.analysis}
            hint={dna.analysis && !dna.analysisPublic
              ? "Старый текст не публикуется. Отредактируйте его, чтобы показать на странице цикла."
              : "Этот текст читатели увидят на странице цикла."}
            onChange={analysis => change({ dna: { ...dna, analysis, analysisPublic: !!analysis.trim() } })} />
        </>
      )}
      {section === "chain" && (
        <>
          {contextChain.map((item, i) => <div key={i} className={group}>
            {item.icon === "format_quote" && <label className="block text-sm">Вид цитаты
              <select aria-label={`Вид цитаты ${i + 1}`} value={item.quoteKind ?? "work"} className={control}
                onChange={e => change({ contextChain: replaceAt(contextChain, i, { quoteKind: e.target.value }) })}>
                <QuoteKindOptions />
              </select>
            </label>}
            <Field label={item.quoteKind ? "Заголовок цитаты" : "Заголовок факта"} path={`contextChain[${i}].title`} value={item.title} onChange={title => change({ contextChain: replaceAt(contextChain, i, { title }) })} />
            <Field label={item.quoteKind ? "Цитата" : "Текст факта"} path={`contextChain[${i}].text`} value={item.text} rows={4} onChange={text => change({ contextChain: replaceAt(contextChain, i, { text }) })} />
            {item.sources?.map((source, j) => {
              const update = (patch: Partial<typeof source>) => change({ contextChain: replaceAt(contextChain, i, { sources: replaceAt(item.sources ?? [], j, patch) }) });
              return <div className={pair} key={j}>
                <Field label={`Название источника ${j + 1}`} value={source.title} onChange={title => update({ title })} />
                <Field label={`Адрес источника ${j + 1}`} type="url" value={source.url} onChange={url => update({ url: url || undefined })} />
                <Field label="Страница или глава" value={source.place} onChange={place => update({ place })} />
                <button type="button" className={secondary} onClick={() => remove(`contextChain[${i}].sources`, j, {
                  contextChain: replaceAt(contextChain, i, { sources: item.sources?.filter((_, index) => index !== j) }),
                })}>Удалить источник</button>
              </div>;
            })}
            <button type="button" className={`${secondary} mr-2`} disabled={(item.sources?.length ?? 0) >= 6} onClick={() => change({
              contextChain: replaceAt(contextChain, i, { sources: [...item.sources ?? [], {}] }),
            })}>{item.quoteKind ? "Добавить источник цитаты" : "Добавить источник факта"}</button>
            <button type="button" className={secondary} onClick={() => remove("contextChain", i, { contextChain: contextChain.filter((_, j) => i !== j) })}>
              {item.quoteKind ? "Удалить цитату" : "Удалить факт"}
            </button>
          </div>)}
          <div className="flex flex-wrap gap-3">
            <button type="button" className={secondary} disabled={contextChain.filter(item => !item.quoteKind).length >= 6} onClick={() => change({ contextChain: [...contextChain, { icon: "menu_book" }] })}>Добавить факт</button>
            {!contextChain.some(item => item.quoteKind) && <button type="button" className={secondary}
              onClick={() => change({ contextChain: [...contextChain, { icon: "format_quote", quoteKind: "work" }] })}>Добавить цитату</button>}
          </div>
        </>
      )}
      {section === "insights" && (
        <>
          <More title="Обзор смысловых блоков"><InsightsOverview value={insights} /></More>
          {terms.map((term, i) => <div key={i} className={group}>
            <Field label="Термин" path={`insights.terms[${i}].term`} value={term.term} onChange={v => change({ insights: { ...insights, terms: replaceAt(terms, i, { term: v }) } })} />
            <Field label="Определение" path={`insights.terms[${i}].definition`} rows={3} value={term.definition} onChange={definition => change({ insights: { ...insights, terms: replaceAt(terms, i, { definition }) } })} />
            <Field label="Контекст" path={`insights.terms[${i}].context`} rows={2} value={term.context} onChange={context => change({ insights: { ...insights, terms: replaceAt(terms, i, { context }) } })} />
            <button type="button" className={secondary} onClick={() => remove("insights.terms", i, { insights: { ...insights, terms: terms.filter((_, j) => i !== j) } })}>Удалить термин</button>
          </div>)}
          <button type="button" className={secondary} onClick={() => change({ insights: { ...insights, terms: [...terms, {}] } })}>Добавить термин</button>
          <Field label="Вопросы для обсуждения" rows={5} path="insights.questions" hint="По одному вопросу на строку" value={insights.questions?.join("\n")} onChange={v => change({ insights: { ...insights, questions: lines(v) } })} />
        </>
      )}
      {section === "characters" && (
        <>
          {characters.map((hero, i) => {
            const update = (patch: Partial<typeof hero>) => change({ characters: replaceAt(characters, i, patch) });
            const linked = characters.some(other => other.relations?.some(link => link.to === hero.key));
            return <div key={i} className={group}>
              <div className={pair}>
                <Field label="Имя" path={`characters[${i}].name`} value={hero.name} onChange={name => update({ name })} />
                <label className="text-sm">Роль
                  <select className={`${control} mt-1.5`} value={hero.role ?? ""} onChange={e => update({ role: e.target.value })}>
                    <option value="">Не указана</option><option value="main">Главная</option><option value="supporting">Второстепенная</option>
                  </select>
                </label>
              </div>
              <Field label="Описание персонажа" rows={4} path={`characters[${i}].description`} value={hero.description} onChange={description => update({ description })} />
              <More title="Источники персонажа">
                {(hero.sources ?? []).map((source, j) => <div key={j} className={pair}>
                  <Field label="Источник" path={`characters[${i}].sources[${j}].title`} value={source.title} onChange={title => update({ sources: replaceAt(hero.sources ?? [], j, { title }) })} />
                  <Field label="Ссылка" type="url" path={`characters[${i}].sources[${j}].url`} value={source.url} onChange={url => update({ sources: replaceAt(hero.sources ?? [], j, { url: url || undefined }) })} />
                  <Field label="Что изучено" path={`characters[${i}].sources[${j}].scope`} value={source.scope} onChange={scope => update({ sources: replaceAt(hero.sources ?? [], j, { scope }) })} />
                  <button type="button" className={secondary} onClick={() => remove(`characters[${i}].sources`, j, {
                    characters: replaceAt(characters, i, { sources: (hero.sources ?? []).filter((_, index) => index !== j) }),
                  })}>Удалить источник персонажа</button>
                </div>)}
                <button type="button" className={secondary} onClick={() => update({ sources: [...hero.sources ?? [], {}] })}>Добавить источник персонажа</button>
              </More>
              <CharacterRelations name={hero.name ?? "Без имени"} relations={(hero.relations ?? []).map(link => ({
                label: link.label ?? "Связь", targetName: characters.find(target => target.key === link.to)?.name ?? "Неизвестный персонаж",
              }))} />
              <More title="Связи и реплика">
                {hero.relations?.map((link, j) => <div key={j} className={pair}>
                  <Field label="Связь от этого персонажа" value={link.label} onChange={label => update({ relations: replaceAt(hero.relations ?? [], j, { label }) })} />
                  <label className="text-sm">К кому
                    <select className={control} value={link.to ?? ""} onChange={e => update({ relations: replaceAt(hero.relations ?? [], j, { to: e.target.value }) })}>
                      <option value="">Выберите персонажа</option>
                      {characters.map((target, index) => index !== i && target.key && <option key={target.key} value={target.key}>{target.name} · №{index + 1}</option>)}
                    </select>
                  </label>
                  <button type="button" className={secondary} onClick={() => remove(`characters[${i}].relations`, j, {
                    characters: replaceAt(characters, i, { relations: hero.relations?.filter((_, index) => index !== j) }),
                  })}>Удалить связь</button>
                </div>)}
                <button type="button" className={secondary} disabled={characters.length < 2} onClick={() => update({ relations: [...hero.relations ?? [], {}] })}>Добавить связь</button>
                <Field label="Реплика" rows={3} path={`characters[${i}].quote.text`} value={hero.quote?.text} onChange={text => update({ quote: { ...hero.quote, text } })} />
                {hero.quote && <div className={pair}>
                  <Field label="Издание реплики" value={hero.quote.edition} onChange={edition => update({ quote: { ...hero.quote, edition } })} />
                  <Field label="Переводчик" value={hero.quote.translator} onChange={translator => update({ quote: { ...hero.quote, translator } })} />
                  <Field label="Источник реплики" type="url" value={hero.quote.source?.url} onChange={url => update({ quote: { ...hero.quote, source: { ...hero.quote?.source, url: url || undefined } } })} />
                  <Field label="Место в тексте" value={hero.quote.source?.place} onChange={place => update({ quote: { ...hero.quote, source: { ...hero.quote?.source, place } } })} />
                </div>}
              </More>
              <More title="Варианты имени">
                <Field label="Оригинальное имя" value={hero.originalName} onChange={originalName => update({ originalName })} />
                <Field label="Другие имена" rows={2} value={hero.aliases?.join("\n")} onChange={v => update({ aliases: lines(v) })} />
                <Field label="Только для редактора" rows={2} value={hero.privateAliases?.join("\n")} onChange={v => update({ privateAliases: lines(v) })} />
              </More>
              {linked ? <p className="text-sm text-[var(--ink-1)]">Перед удалением нужно проверить связи с другими персонажами.</p> :
                <button type="button" className={secondary} onClick={() => remove("characters", i, { characters: characters.filter((_, j) => i !== j) })}>Удалить персонажа</button>}
            </div>;
          })}
          <button type="button" className={secondary} onClick={() => change({ characters: [...characters, { key: crypto.randomUUID() }] })}>Добавить персонажа</button>
        </>
      )}
      {section === "review" && (
        <>
          <Field label="Заметки редактора" rows={8} value={data.notes?.join("\n")} onChange={v => change({ notes: lines(v) })} />
        </>
      )}
      <EditorialMatching data={data} section={section} change={change} />
      {section !== "review" && <More title="Источники раздела">
        {sources.map((source, i) => {
          if ((source.step ?? "passport") !== section) return null;
          const { id } = source;
          const used = section === "passport" && id && (data.book.ratings?.some(item => item.ref === id)
            || Object.values(data.book.service ?? {}).some(check => check?.refs?.includes(id)));
          return <div key={i} className={pair}>
            <Field label="Источник" value={source.title} onChange={title => change({ sources: replaceAt(sources, i, { title }) })} />
            <Field label="Ссылка" type="url" value={source.url} onChange={url => change({ sources: replaceAt(sources, i, { url: url || undefined }) })} />
            <Field label="Что изучено" value={source.scope} onChange={scope => change({ sources: replaceAt(sources, i, { scope }) })} />
            {section === 'passport' && <>
              <Field label="Дата проверки (ГГГГ-ММ-ДД)" value={source.date} onChange={date => change({ sources: replaceAt(sources, i, { date }) })} />
              <Field label="Примечание к источнику" value={source.note} onChange={note => change({ sources: replaceAt(sources, i, { note }) })} />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={source.status === 'read'}
                onChange={e => change({ sources: replaceAt(sources, i, { id: id || crypto.randomUUID(), status: e.target.checked ? 'read' : 'found',
                  fields: e.target.checked ? source.fields ?? [] : [], scope: e.target.checked ? source.scope : null }) })} />Источник прочитан</label>
              {source.status === 'read' && <div className="flex flex-wrap gap-3 sm:col-span-2">
                {Object.entries({ title: 'название', authors: 'авторов', genre: 'жанр', description: 'описание', firstYear: 'год', edition: 'издание' }).map(([key, label]) => {
                  const fields = source.fields ?? [];
                  return <label key={key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={fields.includes(key) || fields.includes(`book.${key}`)}
                    onChange={e => change({ sources: replaceAt(sources, i, { fields: e.target.checked ? [...fields, key] : fields.filter(f => f !== key && f !== `book.${key}`) }) })} />Подтверждает {label}</label>;
                })}
              </div>}
            </>}
            <button type="button" disabled={!!used} className={secondary} onClick={() => remove("sources", i, { sources: sources.filter((_, j) => i !== j) })}>Удалить источник</button>
            {used && <p className="text-sm text-[var(--ink-1)] sm:col-span-2">Источник {id} используется в оценках или служебных проверках. Сначала замените ссылки на него в паспорте.</p>}
          </div>;
        })}
        <button type="button" className={secondary} onClick={() => change({ sources: [...sources, { step: section }] })}>Добавить источник</button>
      </More>}
      {data.alerts?.[section]?.map((message, i) => <p role="note" className="text-[var(--collection-primary)]" key={i}>{message}</p>)}
      <AddOmission key={section} data={data} section={section} edit={edit} />
      {omissions.map((o, i) => (o.path === path || o.path.startsWith(`${path}.`) || o.path.startsWith(`${path}[`)) && (
        <div key={i} className={pair}>
          <label className="text-sm">Пропуск: {o.path}
            <select className={`${control} mt-1.5`} value={o.reason} onChange={e => change({ omissions: replaceAt(omissions, i, { reason: e.target.value as typeof o.reason, manual: true }) })}>
              {Object.entries(reasons).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <Field label="Пояснение" value={o.comment} onChange={comment => change({ omissions: replaceAt(omissions, i, { comment, manual: true }) })} />
          <button type="button" className={secondary} onClick={() => change({ omissions: omissions.filter(item => item !== o) })}>Удалить причину</button>
        </div>
      ))}
    </LockContext.Provider>
  );
}

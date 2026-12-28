import type { EditorialPayload } from "@/lib/adminBooksApi";
import { parseResponseJson, validateResponse, type ValidationError, type ValidationResult } from "../../../../shared/editorial/validate";
import { privateNameConflicts } from "../../../../backend/src/shared/editorial/characterRules";
import { sectionPath, sections, suggestedStatus, type Section } from "./progress";
import { characterPath, characterSelection, reconcileCharacterKeys, replaceCharacters, selectedCharacters } from "./characterSelection";

export type ImportStep = 1 | 2 | 3 | 4 | 5 | 6;
export type ImportSection = Exclude<Section, "review">;
export const passportServiceFields = new Set(["sources", "book.service", "alerts", "omissions"]);
export const sectionServiceFields = new Set(["sources", "alerts", "omissions"]);
export const kinds = {
  new: "Новые данные", conflict: "Расхождения", locked: "Защищённые поля",
  same: "Без изменений", invalid: "Не удалось определить",
};
type Fact = NonNullable<EditorialPayload["contextChain"]>[number];
type Term = NonNullable<NonNullable<EditorialPayload["insights"]>["terms"]>[number];
type ListItem<T> = { path: string; value: T };
interface FactSelection {
  input: Dict;
  doc: Dict;
  items: ListItem<Fact>[];
}
export interface ImportRow {
  path: string;
  current: unknown;
  value: unknown;
  kind: keyof typeof kinds;
  protectedPaths?: string[];
  replaceWhole?: boolean;
  facts?: FactSelection;
  insightItems?: ListItem<Term | string>[];
  characters?: ReturnType<typeof characterSelection>;
}

export function listItems(row?: ImportRow): ListItem<unknown>[] | undefined {
  return row?.facts?.items ?? row?.insightItems ?? row?.characters?.items;
}
export interface Comparison {
  section: ImportSection;
  rows: ImportRow[];
  incomingAlerts?: string[];
  selected: string[];
  errors: ValidationError[];
  rejected: boolean;
}

type Dict = Record<string, unknown>;
function record(value: unknown): value is Dict {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function fieldAt(root: unknown, path: string): unknown {
  let value = root;
  for (const key of path.replace(/\[(\d+)\]/g, ".$1").replace(/^\./, "").split(".")) {
    if (!value || typeof value !== "object" || !Object.hasOwn(value, key)) return undefined;
    value = Reflect.get(value, key);
  }
  return value;
}

export function parseDocument(raw: string): Dict | undefined {
  return parseResponseJson(raw).doc ?? undefined;
}

function empty(value: unknown): boolean {
  if (Array.isArray(value)) return !value.length;
  if (record(value)) return Object.values(value).every(empty);
  return value == null || (typeof value === "string" && !value.trim());
}

// Порядок ключей JSONB может отличаться от исходного JSON.
export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => equal(v, b[i]));
  if (record(a) && record(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].every(k => equal(a[k], b[k]));
  }
  return false;
}

// Возвращаем прежние значения только там, где редактор не вносил более поздних правок.
export function undoImport(before: EditorialPayload, after: EditorialPayload, current: EditorialPayload) {
  function restore(old: unknown, applied: unknown, now: unknown): unknown {
    if (equal(old, applied)) return now;
    if (equal(applied, now)) return old;
    if (record(now) && record(applied) && (old === undefined || record(old))) {
      const copy = { ...now };
      for (const key of new Set([...Object.keys(applied), ...Object.keys(old ?? {})])) {
        const value = restore(old?.[key], applied[key], now[key]);
        if (value === undefined) delete copy[key];
        else copy[key] = value;
      }
      return copy;
    }
    return now;
  }
  const restored = restore(before, after, current) as EditorialPayload;
  // Отметка публичности относится к конкретному тексту, а не к версии импорта.
  if (current.dna?.analysis !== after.dna?.analysis && restored.dna) {
    restored.dna = { ...restored.dna, analysisPublic: current.dna?.analysisPublic };
  }
  // Привязки относятся к определённым позициям списка авторов.
  const authors = ({ book }: EditorialPayload) => [book.authors, book.authorId, book.authorIds];
  if (!equal(authors(after), authors(current))) {
    const { authors, authorId, authorIds } = current.book;
    restored.book = { ...restored.book, authors, authorId, authorIds };
  }
  // Список и его позиционные привязки отменяются вместе. У других разделов
  // за это время могут появиться свои закрепления и причины пропусков.
  for (const path of ["contextChain", "insights.terms", "insights.questions", "characters"]) {
    if (equal(fieldAt(before, path), fieldAt(after, path))) continue;
    const related = (item: string | { path: string }) => within(typeof item === "string" ? item : item.path, path);
    const state = (data: EditorialPayload) => [fieldAt(data, path), data.locks?.filter(related) ?? [], data.omissions?.filter(related) ?? []];
    const changed = !equal(state(after), state(current));
    if (changed) {
      const section = path === "contextChain" ? "chain" : path === "characters" ? "characters" : "insights";
      if (section === "chain") restored.contextChain = current.contextChain;
      else if (section === "characters") restored.characters = current.characters;
      else restored.insights = { ...restored.insights, [path.split(".")[1]]: fieldAt(current, path) };
      restored.progress = { ...restored.progress, [section]: current.progress[section] };
    }
    function merge<T extends string | { path: string }>(old: T[] = [], now: T[] = []) {
      const index = now.findIndex(related);
      const result = now.filter(item => !related(item));
      result.splice(index < 0 ? result.length : index, 0, ...old.filter(related));
      return result;
    }
    const source = changed ? current : before;
    if (!equal(source.locks, restored.locks)) restored.locks = merge(source.locks, restored.locks);
    if (!equal(source.omissions, restored.omissions)) restored.omissions = merge(source.omissions, restored.omissions);
  }
  // Частичная отмена не возвращает карточку к последней проверенной версии.
  if (restored.progress.review === "processed" && current.progress.review === "attention" && !equal(restored, before)) {
    restored.progress = { ...restored.progress, review: "attention" };
  }
  return restored;
}

function within(path: string, group: string) {
  return path === group || path.startsWith(`${group}.`) || path.startsWith(`${group}[`);
}

function protectedListPaths(data: EditorialPayload, root: string) {
  const manual = data.omissions?.filter(item => item.manual).map(item => item.path) ?? [];
  return [...new Set([...(data.locks ?? []), ...manual].filter(path => within(path, root) || within(root, path)))];
}

function protectEmpty(old: unknown, proposed: unknown): unknown {
  if (empty(proposed) && !empty(old)) return old;
  if (!record(proposed) || !record(old)) return proposed;
  const result = { ...old };
  for (const [key, value] of Object.entries(proposed)) result[key] = protectEmpty(old[key], value);
  return result;
}

function differentEdition(current: unknown, value: unknown) {
  if (!record(current) || !record(value)) return false;
  if (current.pages != null && (value.format === "ebook" || value.format === "audio")) return true;
  return ["format", "year", "publisher", "isbn"].some(key => {
    if (empty(current[key]) || empty(value[key])) return false;
    if (key === "isbn") return String(current[key]).replace(/[-\s]/g, "") !== String(value[key]).replace(/[-\s]/g, "");
    return current[key] !== value[key];
  });
}

function proposal(path: string, current: unknown, value: unknown) {
  if (path.startsWith("dna.") && record(value)) {
    // Оценка, её достоверность и аргументы неделимы.
    if (value.value == null && record(current) && current.value != null) return current;
    return value;
  }
  if (path === "book.series" && record(current) && record(value) && value.name !== current.name) return value;
  if (path === "insights.terms" && Array.isArray(current) && Array.isArray(value) && value.length) {
    // Контекста нет в ответе модели. Сопоставляем его по термину, а не по индексу.
    return value.map((item: Term) => {
      const matches = current.filter(old => old.term === item.term);
      if (matches.length !== 1 || value.filter(other => other.term === item.term).length !== 1) return item;
      return { ...matches[0], ...item };
    });
  }
  if (path === "characters" && Array.isArray(current) && Array.isArray(value)) {
    return value.map(item => {
      const prior = current.find(hero => hero.key === item.key && hero.name === item.name);
      if (!prior) return item;
      return { ...item, characterId: prior.characterId, universeSlug: prior.universeSlug,
        privateAliases: [...new Set([...(prior.privateAliases ?? []), ...item.privateAliases])] };
    });
  }
  return protectEmpty(current, value);
}

function validateFacts(input: Dict, raw: string): ValidationResult & { facts?: FactSelection } {
  const checked = validateResponse(4, input, raw);
  const { errors } = checked;
  const doc = parseDocument(raw);
  const chain = doc?.contextChain;
  const rejected = { ...checked, status: "rejected" as const };
  // Общее ограничение числа цитат в схеме тоже может дать ошибку по индексу.
  if (!doc || !Array.isArray(chain) || !chain.every(record) || errors.some(e => !/^contextChain\[\d+\](?:\.|$)/.test(e.path))) return rejected;
  const quotes = chain.filter(item => item.icon === "format_quote").length;
  if (quotes > 1 || chain.length - quotes > 6) return rejected;

  // Индексы для сверки и исправлений всегда относятся к исходному ответу.
  const valid = ({ path }: { path: string }) => !errors.some(error => within(error.path, path));
  const items = chain.map((value, i) => ({ path: `contextChain[${i}]`, value })).filter(valid);
  const clean = errors.length ? validateResponse(4, input, JSON.stringify({ ...doc, contextChain: items.map(item => item.value) })) : checked;
  if (clean.status !== "valid") return rejected;
  if (!items.length && errors.length) return rejected;
  return { ...clean, status: errors.length ? "partial" : "valid", errors,
    groups: { ...clean.groups, contextChain: items.map(item => item.value) }, facts: { input, doc, items } };
}

function prepareCharacters(groups: Dict, errors: ValidationError[], data: EditorialPayload) {
  const incoming = groups.characters as EditorialPayload["characters"];
  if (!incoming?.length) return;
  const heroes = reconcileCharacterKeys(data.characters ?? [], incoming);
  if (typeof heroes === "string") {
    errors.push({ path: "characters", message: heroes });
    return;
  }
  groups.characters = heroes;
  for (const lock of data.locks ?? []) {
    const match = /^characters\[(\d+)\]/.exec(lock);
    if (!match) continue;
    const index = Number(match[1]);
    const prior = data.characters?.[index];
    if (prior?.key && prior.key === heroes[index]?.key) continue;
    // При правке одного только закреплённого имени редактор может оставить его из черновика.
    if (prior && lock === `characters[${index}].name` && equal(prior, { ...incoming[index], name: prior.name })
      && !heroes.some(item => item.key === prior.key)) continue;
    errors.push({ path: "characters", message: `Сверьте ключи и порядок персонажей: закреплённое поле персонажа «${prior?.name ?? index + 1}» относится к другой строке. Верните персонажа на прежнее место в ответе.` });
    break;
  }
  errors.push(...privateNameConflicts(heroes, data.characters));
  for (const prior of data.characters ?? []) {
    if (!prior.characterId && !prior.privateAliases?.length && !prior.universeSlug) continue;
    if (!heroes.some(item => item.key === prior.key && item.name === prior.name)) {
      errors.push({ path: "characters", message: `Сопоставьте персонажа «${prior.name}» (ключ ${prior.key}) с прежней записью. Сверьте имя, ключ и связи в ответе или измените карточку вручную.` });
    }
  }
}

type Source = NonNullable<EditorialPayload["sources"]>[number];

function mergeGuideSources(sources: Source[]) {
  const merged: Source[] = [];
  const byUrl = new Map<string, number>();
  for (const source of sources) {
    // У паспорта свои коды источников. Даже при совпадении адреса это другая запись.
    const url = source.step === "guide" && source.url?.trim();
    const index = url ? byUrl.get(url) : undefined;
    if (index === undefined) {
      if (url) byUrl.set(url, merged.length);
      merged.push(source);
      continue;
    }
    const first = merged[index];
    const combined = { ...source, ...first };
    for (const key of ["title", "scope", "note"] as const) {
      const added = source[key];
      if (!added || first[key] === added) continue;
      const separator = key === "title" ? " · " : "\n";
      const parts = [first[key], added].flatMap(text => text ? text.split(separator) : []);
      combined[key] = [...new Set(parts)].join(separator);
    }
    merged[index] = combined;
  }
  return merged;
}

function mergeSources(data: EditorialPayload, section: ImportSection, incoming: Source[]) {
  const sources = [...data.sources ?? []];
  if (section === "guide") {
    return mergeGuideSources([...sources, ...incoming.map(source => ({ ...source, step: section }))]);
  }
  for (const source of incoming) {
    const item = { ...source, step: section };
    if (!sources.some(old => equal({ ...old, step: old.step ?? "passport" }, item))) sources.push(item);
  }
  return sources;
}

export function compareResponse(data: EditorialPayload, step: ImportStep, input: Dict, raw: string): Comparison {
  const { groups, errors, status, facts }: ValidationResult & { facts?: FactSelection } =
    step === 4 ? validateFacts(input, raw) : validateResponse(step, input, raw);
  const section = sections[step - 1] as ImportSection;
  const rows: ImportRow[] = [];
  const rejected = status === "rejected";
  if (rejected) return { rows, errors, rejected, selected: [], section };
  prepareCharacters(groups, errors, data);
  const sources = groups.sources as EditorialPayload["sources"];
  if (section === "passport" && sources?.some(source => data.sources?.some(old =>
    (old.step ?? "passport") === "passport" && old.id === source.id && !equal({ ...old, step: section }, { ...source, step: section })))) {
    errors.push({ path: "sources", message: "Код источника уже занят. Задайте другой id и обновите все ссылки ref и refs." });
    delete groups["book.ratings"];
    delete groups["book.service"];
  }
  for (const [path, proposed] of Object.entries(groups)) {
    const chain = path === "contextChain" ? facts : undefined;
    if (!chain && errors.some(error => within(error.path, path))) continue;
    let current = fieldAt(data, path);
    // Реквизиты другого выпуска редактор подтверждает целиком, включая пропуски.
    const replaceWhole = path === "book.edition" && differentEdition(current, proposed);
    let value = replaceWhole ? proposed : proposal(path, current, proposed);
    // Отбор меняет позиции даже при совпадении отдельных полей.
    const insightItems = (path === "insights.terms" || path === "insights.questions") && !empty(proposed) && Array.isArray(value)
      ? value.map((item: Term | string, i) => ({ path: `${path}[${i}]`, value: item })) : undefined;
    const characters = path === "characters" && Array.isArray(value) && value.length
      ? characterSelection(data.characters ?? [], value, protectedListPaths(data, path)) : undefined;
    const protectedPaths = chain || path.startsWith("insights.") ? protectedListPaths(data, path) : (characters?.bindings ?? data.locks)?.filter(lock => {
      if (within(path, lock)) return true;
      if (!within(lock, path)) return false;
      // Метка закреплена у конкретной пары героев, а не у строки с тем же номером.
      if (characters && /\.relations\[\d+\]/.test(lock)) {
        return !characterPath(lock, data.characters ?? [], characters.items.map(item => item.value));
      }
      const previous = fieldAt(data, lock);
      const incoming = fieldAt(value, lock.slice(path.length));
      return !(empty(previous) && empty(incoming)) && !equal(previous, incoming);
    });
    let locked = !!protectedPaths?.length;
    if (path === "alerts") {
      current = data.alerts?.[section];
      value = [...new Set([...(data.alerts?.[section] ?? []), ...proposed as string[]])];
    } else if (path === "sources" && sources) {
      current = data.sources?.filter(item => (item.step ?? "passport") === section);
      value = mergeSources(data, section, sources).filter(item => (item.step ?? "passport") === section);
    } else if (path === "omissions") {
      const omissions = (proposed as NonNullable<EditorialPayload["omissions"]>).filter(o =>
        (section === "characters" && o.path.startsWith("characters[")) || empty(fieldAt(data, o.path)));
      current = data.omissions?.filter(old => omissions.some(item => item.path === old.path));
      locked ||= !!data.omissions?.some(old => old.manual && omissions.some(item => item.path === old.path));
      value = omissions;
    }
    const same = empty(proposed) || empty(value) || equal(current, value);
    // Замечания дополняют прежние записи, а не заменяют их.
    const additive = (section === "guide" || section === "chain" || section === "insights" || section === "characters") && (path === "alerts" || path === "sources");
    const kind = same ? "same" : locked ? "locked" : empty(current) || additive ? "new" : "conflict";
    rows.push({ path, current, value: same ? current : value, kind, protectedPaths, replaceWhole, facts: chain, insightItems, characters });
  }
  const doc = facts?.doc ?? parseDocument(raw);
  for (const error of errors) {
    const path = facts ? /^contextChain\[\d+\]/.exec(error.path)![0] : error.path;
    if (!rows.some(row => row.path === path)) rows.push({ path, current: fieldAt(data, path), value: fieldAt(doc, path), kind: "invalid" });
  }
  const selected = rows.filter(row => row.kind === "new").flatMap(row => listItems(row)?.map(item => item.path) ?? [row.path]);
  const result: Comparison = { section, rows, errors, rejected, selected };
  // В строке сравнения уже объединены прежние и входящие замечания.
  if (Array.isArray(groups.alerts)) result.incomingAlerts = groups.alerts;
  result.selected = result.selected.filter(path => !missingSource(result, path, result.selected));
  return result;
}

export function missingSource(result: Comparison, path: string, selected: string[]) {
  if (path !== "book.ratings" && path !== "book.service") return false;
  const sources = result.rows.find(row => row.path === "sources");
  return !!sources && sources.kind !== "same" && !selected.includes("sources");
}

export function recheckedSelection(result: Comparison, previous?: { result: Comparison; selected: string[] }) {
  if (!previous && !result.rows.some(row => listItems(row))) return result.selected;
  const selected = result.rows.flatMap(row => {
    const prior = previous?.result.rows.find(item => item.path === row.path);
    const items = listItems(row);
    if (items) {
      // Храним выбор пунктов отдельно от согласия на замену всего списка.
      // Сам путь списка при новой сверке всегда остаётся снятым.
      if (row.kind === "same") return [];
      const previousItems = prior?.kind === "same" ? undefined : listItems(prior);
      return items.filter(({ path, value }) => {
        const old = previousItems?.find(item => item.path === path);
        return !equal(old?.value, value) || previous?.selected.includes(path);
      }).map(item => item.path);
    }
    if (previous && prior && prior.kind === row.kind && equal(prior.current, row.current) && equal(prior.value, row.value)
      && equal(prior.protectedPaths, row.protectedPaths)) return previous.selected.includes(row.path) ? [row.path] : [];
    return row.kind === "new" ? [row.path] : [];
  });
  return selected.filter(path => !missingSource(result, path, selected));
}

function remapListBindings(next: EditorialPayload, root: string, items: unknown[]) {
  // Сначала сопоставляем целые пункты, включая их источники.
  const current = fieldAt(next, root);
  const previous: unknown[] = Array.isArray(current) ? current : [];
  const priority = previous.map((_, i) => {
    const path = `${root}[${i}]`;
    if (next.locks?.some(lock => within(lock, path))) return 2;
    return next.omissions?.some(item => within(item.path, path)) ? 1 : 0;
  });
  const used = new Set<number>();
  const positions = previous.map((old, i) => {
    const matches = items.flatMap((item, j) => !used.has(j) && equal(old, item) ? [j] : []);
    // Если дублей стало меньше, оставляем места для экземпляров с привязками.
    // Когда хватает мест для всех, сохраняем исходный порядок.
    const reserved = previous.filter((item, j) => j > i && priority[j] > priority[i] && equal(old, item)).length;
    if (matches.length <= reserved) return -1;
    used.add(matches[0]);
    return matches[0];
  });
  function remap(path: string, mapping: number[]) {
    if (!path.startsWith(root)) return path;
    const match = /^\[(\d+)\]/.exec(path.slice(root.length));
    if (!match) return path;
    const index = Number(match[1]);
    const suffix = path.slice(root.length + match[0].length);
    const position = mapping[index];
    if (position != null && position >= 0) return `${root}[${position}]${suffix}`;
    // При правке значка или определения сохраняем привязки остальных полей
    // только при однозначном соответствии. Не угадываем его у дублей.
    const old = previous[index];
    if (!record(old) || !suffix || old.quoteKind) return undefined;
    const field = root === "contextChain" ? "icon" : "definition";
    if (suffix === `.${field}`) return undefined;
    const sameContent = (item: unknown) => record(item) && equal({ ...item, [field]: old[field] }, old);
    const matches = items.flatMap((item, i) => sameContent(item) ? [i] : []);
    if (matches.length !== 1 || used.has(matches[0]) || previous.filter(sameContent).length !== 1) return undefined;
    return `${root}[${matches[0]}]${suffix}`;
  }
  if (next.locks) {
    // Закрепления лишних дублей объединяем на первом полностью совпавшем пункте.
    const lockPositions = positions.map((position, i) => position >= 0 ? position : items.findIndex(item => equal(previous[i], item)));
    next.locks = [...new Set(next.locks.flatMap(path => remap(path, lockPositions) ?? []))];
  }
  // Причины пропуска у дублей могут противоречить друг другу: оставляем только причины сопоставленного экземпляра.
  next.omissions = next.omissions?.flatMap(item => {
    const path = remap(item.path, positions);
    return path ? [{ ...item, path }] : [];
  });
}

export function applyImport(data: EditorialPayload, result: Comparison, selected: string[]): EditorialPayload {
  if (result.rejected) return data;
  const { section, rows } = result;
  const next = structuredClone(data);
  const heroes = rows.find(row => row.characters);
  let appliedHeroes = heroes?.kind === "same" ? data.characters : undefined;
  const applies = (row: ImportRow) => row.kind !== "invalid" && row.kind !== "same" && selected.includes(row.path)
    && !missingSource(result, row.path, selected);
  for (const row of rows) {
    const { path, kind, facts, characters, current, protectedPaths } = row;
    let value = row.value;
    const list = listItems(row);
    if (list) {
      if (kind !== "new" && !applies(row)) continue;
      const isSelected = (item: { path: string }) => selected.includes(item.path);
      if (!list.some(isSelected)) continue;
      if (!equal(fieldAt(data, path), current) || !equal(protectedListPaths(data, path), characters?.bindings ?? protectedPaths)) return data;
      if (characters) {
        if (characters.items.some(item => item.required && !isSelected(item))) return data;
        appliedHeroes = selectedCharacters(characters.items, selected);
        replaceCharacters(next, appliedHeroes);
        continue;
      }
      if (facts) {
        const items = facts.items.filter(isSelected);
        const contextChain = items.map(item => item.value);
        const raw = JSON.stringify({ ...facts.doc, contextChain });
        const checked = validateResponse(4, facts.input, raw);
        if (checked.status !== "valid") return data;
        // Модель не получает редакторскую отметку видимости. Не раскрываем прежний текст при повторном импорте.
        const valid = (checked.groups.contextChain as Fact[]).map(fact => data.contextChain?.some(old =>
          old.hidden && old.title === fact.title && old.text === fact.text && old.quoteKind === fact.quoteKind)
          ? { ...fact, hidden: true } : fact);
        remapListBindings(next, path, valid);
        next.contextChain = valid;
        continue;
      }
      // После отбора одноимённых терминов соответствие с локальным контекстом
      // может стать однозначным, даже если в полном ответе были дубли.
      const chosen = proposal(path, current, list.filter(isSelected).map(item => item.value)) as unknown[];
      remapListBindings(next, path, chosen);
      value = chosen;
    } else if (!applies(row)) continue;
    if (path === "alerts") next.alerts = { ...next.alerts, [section]: value as string[] };
    else if (path === "sources") next.sources = mergeSources(next, section, value as NonNullable<EditorialPayload["sources"]>);
    else if (path === "omissions") {
      const omissions = value as NonNullable<EditorialPayload["omissions"]>;
      const items = section === "characters" ? omissions.flatMap(item => {
        if (!item.path.startsWith("characters[")) return [item];
        if (!appliedHeroes || !heroes?.characters) return [];
        const path = characterPath(item.path, heroes.characters.items.map(hero => hero.value), appliedHeroes);
        if (!path || next.omissions?.some(prior => prior.path === path && prior.manual)) return [];
        return [{ ...item, path }];
      }) : omissions.filter(item => {
        if (section !== "passport" || !item.path.includes("[")) return true;
        // Индекс относится к списку из ответа, а не к старой записи на той же позиции.
        const list = rows.find(candidate => within(item.path, candidate.path));
        return list && (list.kind === "same" || applies(list));
      });
      if (!items.length) continue;
      next.omissions = [...next.omissions?.filter(old => !items.some(item => item.path === old.path)) ?? [], ...items];
    } else {
      // Только проверенные ключи верхнего уровня из collectGroups; путь из текста ошибки сюда не попадает.
      const [root, key] = path.split(".");
      if (root !== sectionPath(section)) continue;
      if (key) Object.assign(next, { [root]: { ...fieldAt(next, root) as Dict, [key]: value } });
      else Object.assign(next, { [root]: value });
      if (path === "dna.analysis" && next.dna) next.dna.analysisPublic = !!next.dna.analysis?.trim();
      if (path === "book.authors") {
        const ids = next.book.authors?.map((name, i) => name === data.book.authors?.[i]
          ? data.book.authorIds?.[i] ?? (i === 0 ? data.book.authorId : null) ?? null : null) ?? [];
        next.book.authorId = ids[0] ?? null;
        next.book.authorIds = ids;
      }
      if (path === "book.title" && data.book.title && !data.locks?.some(lock => within(lock, "book.alternateTitles") || within("book.alternateTitles", lock))) {
        next.book.alternateTitles = [...new Set([...data.book.alternateTitles ?? [], data.book.title])];
      }
    }
  }
  if (section !== "chain" || !equal(next.contextChain, data.contextChain)) {
    next.omissions = next.omissions?.filter(item => !within(item.path, sectionPath(section)) || empty(fieldAt(next, item.path)));
  }
  next.progress[section] = result.errors.length ? "attention" : suggestedStatus(next, section);
  if (data.progress.review === "processed" && !equal(next, data)) next.progress.review = "attention";
  return next;
}

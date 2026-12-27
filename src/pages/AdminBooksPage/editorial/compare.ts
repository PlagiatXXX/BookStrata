import type { EditorialPayload } from "@/lib/adminBooksApi";
import { sourcePolicyIssue } from "@/lib/sourcePolicy";
import { validateResponse, type ValidationError } from "../../../../shared/editorial/validate";
import { sectionPath, sections, suggestedStatus, type Section } from "./progress";

export type ImportStep = 1 | 2 | 3 | 4 | 5 | 6;
export type ImportSection = Exclude<Section, "review">;
export const kinds = {
  new: "Новые данные", conflict: "Расхождения", locked: "Защищённые поля",
  same: "Без изменений", invalid: "Не удалось определить",
};
export interface ImportRow {
  path: string;
  current: unknown;
  value: unknown;
  kind: keyof typeof kinds;
  protectedPaths?: string[];
  replaceWhole?: boolean;
}
export interface Comparison {
  section: ImportSection;
  rows: ImportRow[];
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
  const text = raw.trim();
  try {
    const doc = JSON.parse(/^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i.exec(text)?.[1] ?? text);
    if (record(doc)) return doc;
  } catch { /* Подробности ошибки возвращает общий валидатор. */ }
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
  return restored;
}

function within(path: string, group: string) {
  return path === group || path.startsWith(`${group}.`) || path.startsWith(`${group}[`);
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

function checkPublicData(groups: Dict, errors: ValidationError[], data: EditorialPayload) {
  const chain = groups.contextChain as EditorialPayload["contextChain"];
  chain?.forEach((item, i) => item.sources?.forEach((source, j) => {
    const issue = source.url && sourcePolicyIssue(source.url);
    if (issue) errors.push({ path: `contextChain[${i}].sources[${j}].url`, message: issue });
  }));
  const heroes = groups.characters as EditorialPayload["characters"];
  if (!heroes?.length) return;
  for (const lock of data.locks ?? []) {
    const match = /^characters\[(\d+)\]/.exec(lock);
    if (!match) continue;
    const index = Number(match[1]);
    if (data.characters?.[index]?.key !== heroes[index]?.key) {
      errors.push({ path: "characters", message: `Сверьте ключи и порядок персонажей: закреплённое поле ${lock} относится к другой строке.` });
      break;
    }
  }
  const normalize = (name: string) => name.trim().toLowerCase();
  const hidden = new Set([...data.characters ?? [], ...heroes].flatMap(item => item.privateAliases ?? []).map(normalize));
  heroes.forEach((hero, i) => {
    if ([hero.name, hero.originalName, ...hero.aliases ?? []].some(name => name && hidden.has(normalize(name)))) {
      errors.push({ path: `characters[${i}].aliases`, message: "Служебное имя совпадает с публичным. Проверьте спойлеры." });
    }
  });
  for (const prior of data.characters ?? []) {
    if (!prior.characterId && !prior.privateAliases?.length && !prior.universeSlug) continue;
    if (!heroes.some(item => item.key === prior.key && item.name === prior.name)) {
      errors.push({ path: "characters", message: `Сопоставьте персонажа «${prior.name}» (ключ ${prior.key}) с прежней записью. Сверьте имя, ключ и связи в ответе или измените карточку вручную.` });
    }
  }
}

function mergeSources(data: EditorialPayload, section: ImportSection, incoming: NonNullable<EditorialPayload["sources"]>) {
  const sources = [...data.sources ?? []];
  for (const source of incoming) {
    const item = { ...source, step: section };
    if (!sources.some(old => equal({ ...old, step: old.step ?? "passport" }, item))) sources.push(item);
  }
  return sources;
}

export function compareResponse(data: EditorialPayload, step: ImportStep, input: Dict, raw: string): Comparison {
  const { groups, errors, status } = validateResponse(step, input, raw);
  const section = sections[step - 1] as ImportSection;
  const rows: ImportRow[] = [];
  const rejected = status === "rejected";
  if (rejected) return { rows, errors, rejected, selected: [], section };
  checkPublicData(groups, errors, data);
  const sources = groups.sources as EditorialPayload["sources"];
  if (section === "passport" && sources?.some(source => data.sources?.some(old =>
    (old.step ?? "passport") === "passport" && old.id === source.id && !equal({ ...old, step: section }, { ...source, step: section })))) {
    errors.push({ path: "sources", message: "Код источника уже занят. Задайте другой id и обновите все ссылки ref и refs." });
    delete groups["book.ratings"];
    delete groups["book.service"];
  }
  for (const [path, proposed] of Object.entries(groups)) {
    if (errors.some(error => within(error.path, path))) continue;
    let current = fieldAt(data, path);
    // Реквизиты другого выпуска редактор подтверждает целиком, включая пропуски.
    const replaceWhole = path === "book.edition" && differentEdition(current, proposed);
    let value = replaceWhole ? proposed : proposal(path, current, proposed);
    const protectedPaths = data.locks?.filter(lock => {
      if (within(path, lock)) return true;
      if (!within(lock, path)) return false;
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
      const omissions = (proposed as NonNullable<EditorialPayload["omissions"]>).filter(o => empty(fieldAt(data, o.path)));
      current = data.omissions?.filter(old => omissions.some(item => item.path === old.path));
      locked ||= !!data.omissions?.some(old => old.manual && omissions.some(item => item.path === old.path));
      value = omissions;
    }
    const same = empty(proposed) || empty(value) || equal(current, value);
    const kind = same ? "same" : locked ? "locked" : empty(current) ? "new" : "conflict";
    rows.push({ path, current, value: same ? current : value, kind, protectedPaths, replaceWhole });
  }
  const doc = parseDocument(raw);
  for (const error of errors) {
    const path = error.path;
    if (!rows.some(row => row.path === path)) rows.push({ path, current: fieldAt(data, path), value: fieldAt(doc, path), kind: "invalid" });
  }
  const result = { section, rows, errors, rejected, selected: rows.filter(row => row.kind === "new").map(row => row.path) };
  result.selected = result.selected.filter(path => !missingSource(result, path, result.selected));
  return result;
}

export function missingSource(result: Comparison, path: string, selected: string[]) {
  if (path !== "book.ratings" && path !== "book.service") return false;
  const sources = result.rows.find(row => row.path === "sources");
  return !!sources && sources.kind !== "same" && !selected.includes("sources");
}

export function recheckedSelection(result: Comparison, previous: { result: Comparison; selected: string[] }) {
  const selected = result.rows.filter(row => {
    const prior = previous.result.rows.find(item => item.path === row.path);
    if (prior && prior.kind === row.kind && equal(prior.current, row.current) && equal(prior.value, row.value)
      && equal(prior.protectedPaths, row.protectedPaths)) return previous.selected.includes(row.path);
    return row.kind === "new";
  }).map(row => row.path);
  return selected.filter(path => !missingSource(result, path, selected));
}

export function applyImport(data: EditorialPayload, result: Comparison, selected: string[]): EditorialPayload {
  if (result.rejected) return data;
  const { section, rows } = result;
  const next = structuredClone(data);
  for (const { path, value, kind } of rows) {
    if (!selected.includes(path) || kind === "invalid" || kind === "same" || missingSource(result, path, selected)) continue;
    if (path === "alerts") next.alerts = { ...next.alerts, [section]: value as string[] };
    else if (path === "sources") next.sources = mergeSources(next, section, value as NonNullable<EditorialPayload["sources"]>);
    else if (path === "omissions") {
      const items = value as NonNullable<EditorialPayload["omissions"]>;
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
  next.omissions = next.omissions?.filter(item => !within(item.path, sectionPath(section)) || empty(fieldAt(next, item.path)));
  next.progress[section] = result.errors.length ? "attention" : suggestedStatus(next, section);
  if (data.progress.review === "processed" && !equal(next, data)) next.progress.review = "attention";
  return next;
}

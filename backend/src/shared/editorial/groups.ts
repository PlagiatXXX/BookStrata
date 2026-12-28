import { check } from './schema.js';
import { sections, steps, type ValidationError } from './types.js';

type Document = Record<string, unknown>;

/** Только собственные поля раздела и существующие индексы массивов. */
export function locate(root: Document, section: string, path: string) {
  if (!/^[a-zA-Z_]+(?:\.[a-zA-Z_]+|\[(?:0|[1-9]\d*)\])*$/.test(path)) return;
  const keys = path.replace(/\[(\d+)\]/g, '.$1').split('.');
  if (keys[0] !== section) return;
  let parent = root;
  for (const [i, key] of keys.entries()) {
    if (!parent || typeof parent !== 'object' || !Object.prototype.hasOwnProperty.call(parent, key)) return;
    if (Array.isArray(parent) !== /^\d+$/.test(key)) return;
    if (i === keys.length - 1) return { parent, key };
    parent = parent[key] as Document;
  }
}

export function overlaps(path: string, other: string) {
  return path === other || path.startsWith(other + '.') || path.startsWith(other + '[');
}

export function characterErrors(characters: { key?: string; relations?: { to?: string }[] }[]) {
  const keys = new Set<string>();
  const errors: ValidationError[] = [];
  characters.forEach(({ key }, i) => {
    if (!key?.trim()) { errors.push({ path: `characters[${i}].key`, message: 'Не указан ключ персонажа' }); return; }
    if (keys.has(key)) errors.push({ path: `characters[${i}].key`, message: 'Повтор ключа персонажа' });
    keys.add(key);
  });
  characters.forEach(({ key, relations }, i) => relations?.forEach(({ to }, j) => {
    if (!to || to === key || !keys.has(to)) errors.push({ path: `characters[${i}].relations[${j}].to`, message: 'Нужен другой персонаж этой книги' });
  }));
  return errors;
}

type Rating = { ref: string; site: string; scale: number | null; score: number | null };
type Source = { id: string; status: string };

function checkSources(doc: Document, book: Document, errors: ValidationError[]) {
  const invalid = (group: string) => errors.some(e => overlaps(e.path, group));
  if (invalid('sources')) return;
  const sources = new Map<string, string>();
  for (const { id, status } of doc.sources as Source[]) {
    if (sources.has(id)) errors.push({ path: 'sources', message: 'Повтор идентификатора источника' });
    sources.set(id, status);
  }
  const unread = (ref: string) => sources.get(ref) !== 'read';
  if (!invalid('book.ratings')) {
    const sites = new Set<string>();
    (book.ratings as Rating[]).forEach(({ site, score, scale, ref }, i) => {
      const path = `book.ratings[${i}]`;
      if (unread(ref)) errors.push({ path: `${path}.ref`, message: 'Нет изученного источника' });
      if (sites.has(site)) errors.push({ path: `${path}.site`, message: 'Повтор площадки' });
      sites.add(site);
      if (score !== null && scale !== null && score > scale) errors.push({ path: `${path}.score`, message: 'Балл выше шкалы' });
    });
  }
  if (!invalid('book.service')) {
    for (const [key, item] of Object.entries(book.service as Record<string, { refs: string[] }>)) {
      if (item.refs.some(unread)) errors.push({ path: `book.service.${key}.refs`, message: 'Нет изученного источника' });
    }
  }
}

export function collectGroups(index: number, doc: Document, source: 'snapshot' | 'response' = 'snapshot') {
  const section = sections[index]!;
  const schema = source === 'snapshot' && (section === 'dna' || section === 'characters')
    ? `${section}Card` : steps[index] + 'Out';
  const errors = check(schema, doc);
  const groups: Document = {};
  const invalid = (path: string) => errors.some(e => overlaps(e.path, path) || overlaps(path, e.path));
  const root = doc[section];
  const arraySection = section === 'characters' || section === 'contextChain';
  if (!root || typeof root !== 'object' || Array.isArray(root) !== arraySection || errors.some(e => e.path === '')) {
    return { errors, groups };
  }
  if (section === 'characters' && !invalid(section)) errors.push(...characterErrors(root as Parameters<typeof characterErrors>[0]));
  if (section === 'book') checkSources(doc, root as Document, errors);

  if (!invalid('omissions')) {
    const omissions = (doc.omissions ?? []) as { path: string }[];
    omissions.forEach(({ path }, i) => {
      const target = locate(doc, section, path);
      const value = target?.parent[target.key];
      if (invalid(path) || (value !== null && !(Array.isArray(value) && value.length === 0))) {
        errors.push({ path: `omissions[${i}].path`, message: 'Ожидается существующее пустое поле' });
      }
    });
  }

  // Массивы, издание, цикл и каждая ось ДНК переносятся только целиком.
  if (Array.isArray(root)) {
    if (!invalid(section)) groups[section] = root;
  } else {
    for (const [key, value] of Object.entries(root)) {
      const path = `${section}.${key}`;
      if (invalid(path)) continue;
      if (section === 'book' && ['ratings', 'service'].includes(key) && invalid('sources')) continue;
      if (section === 'book' && ['genre', 'genreReason'].includes(key) && (invalid('book.genre') || invalid('book.genreReason'))) continue;
      groups[path] = value;
    }
  }
  for (const key of ['alerts', 'sources', 'omissions']) {
    if (Object.prototype.hasOwnProperty.call(doc, key) && !invalid(key)) groups[key] = doc[key];
  }
  return { errors, groups };
}

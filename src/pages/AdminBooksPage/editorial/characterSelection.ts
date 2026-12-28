import type { EditorialPayload } from "@/lib/adminBooksApi";

export type Character = NonNullable<EditorialPayload["characters"]>[number];
export interface CharacterItem {
  path: string;
  value: Character;
  required: boolean;
}

// Ключи нужны для связей, исходные индексы — для исправления JSON и пропусков.
export function characterSelection(current: Character[], incoming: Character[], bindings: string[]) {
  const required = new Set(current.filter(hero => hero.characterId || hero.universeSlug || hero.privateAliases?.length).map(hero => hero.key));
  for (const path of bindings) {
    const match = /^characters\[(\d+)\](.*)$/.exec(path);
    const owner = match && current[Number(match[1])];
    if (!match || !owner) continue;
    required.add(owner.key);
    const edge = /^\.relations\[(\d+)\]/.exec(match[2]);
    if (edge) required.add(owner.relations?.[Number(edge[1])]?.to);
    else if (!match[2] || match[2] === ".relations") owner.relations?.forEach(relation => required.add(relation.to));
  }
  const items = incoming.map((value, i) => ({ path: `characters[${i}]`, value, required: required.has(value.key) }));
  return { items, bindings };
}

export function selectedCharacters(items: CharacterItem[], selected: string[]) {
  const chosen = items.filter(item => selected.includes(item.path));
  const keys = new Set(chosen.map(item => item.value.key));
  return chosen.map(({ value }) => ({ ...value, relations: value.relations?.filter(edge => keys.has(edge.to)) }));
}

export function visibleOmissions(omissions: NonNullable<EditorialPayload["omissions"]>, selected: string[]) {
  return omissions.filter(item => {
    const owner = /^characters\[\d+\]/.exec(item.path)?.[0];
    return !owner || selected.includes(owner);
  });
}

// Привязки старого черновика и причины из ответа имеют разные исходные индексы.
// Никогда не переносим их на другого героя или на другую связь по номеру строки.
export function characterPath(path: string, from: Character[], to: Character[]) {
  const match = /^characters\[(\d+)\](.*)$/.exec(path);
  if (!match) return path;
  const owner = from[Number(match[1])];
  if (!owner?.key) return;
  const index = to.findIndex(item => item.key === owner.key);
  if (index < 0) return;
  const root = `characters[${index}]`;
  const edge = /^\.relations\[(\d+)\](.*)$/.exec(match[2]);
  if (!edge) return root + match[2];
  const target = owner.relations?.[Number(edge[1])];
  if (!target?.to) return;
  const relations = to[index].relations ?? [];
  const position = relations.findIndex(item => item.to === target.to && item.label === target.label);
  if (position >= 0) return `${root}.relations[${position}]${edge[2]}`;
}

export function replaceCharacters(next: EditorialPayload, characters: Character[]) {
  const previous = next.characters ?? [];
  const remap = (path: string) => characterPath(path, previous, characters);
  if (next.locks) next.locks = next.locks.flatMap(path => remap(path) ?? []);
  if (next.omissions) next.omissions = next.omissions.flatMap(item => {
    const path = remap(item.path);
    return path ? [{ ...item, path }] : [];
  });
  next.characters = characters;
}

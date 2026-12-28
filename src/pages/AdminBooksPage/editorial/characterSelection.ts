import type { EditorialPayload } from "@/lib/adminBooksApi";
import { characterName } from "../../../../backend/src/shared/editorial/characterMatch";

export type Character = NonNullable<EditorialPayload["characters"]>[number];
export interface CharacterItem {
  path: string;
  value: Character;
  required: boolean;
}

/** Коды из ответа локальны: сначала сопоставляем имена, затем меняем все концы связей за один проход. */
export function reconcileCharacterKeys(current: Character[], incoming: Character[]): Character[] | string {
  if (!current.length) return incoming;
  const matches = new Map<string, Character>();
  for (const hero of incoming) {
    if (!hero.key || !hero.name) continue;
    const name = characterName(hero.name);
    const candidates = current.filter(old => old.name && characterName(old.name) === name);
    if (!candidates.length) continue;
    if (candidates.length !== 1 || incoming.some(other => other !== hero && other.name && characterName(other.name) === name)) {
      return `Неоднозначное совпадение: «${hero.name}». Уточните полные имена в черновике и ответе, затем повторите сверку.`;
    }
    const prior = candidates[0];
    if (!prior.key || current.some(other => other !== prior && other.key === prior.key)) {
      return `Уточните код персонажа «${prior.name}» в черновике: нужен уникальный код для связей.`;
    }
    matches.set(hero.key, prior);
  }

  const previousKeys = new Set(current.map(hero => hero.key));
  const reserved = new Set([...previousKeys, ...incoming.map(hero => hero.key)]);
  const keys = new Map<string, string>();
  let counter = 1;
  for (const { key } of incoming) {
    if (!key) continue;
    const prior = matches.get(key);
    if (prior?.key) keys.set(key, prior.key);
    else if (previousKeys.has(key)) {
      // Даже у отсутствующего в ответе героя могут быть закрепления и причины пропусков.
      while (reserved.has(`c${counter}`)) counter++;
      const fresh = `c${counter++}`;
      reserved.add(fresh);
      keys.set(key, fresh);
    }
  }
  return incoming.map(hero => ({
    ...hero,
    key: hero.key && (keys.get(hero.key) ?? hero.key),
    name: (hero.key && matches.get(hero.key)?.name) || hero.name,
    relations: hero.relations?.map(edge => ({ ...edge, to: edge.to && (keys.get(edge.to) ?? edge.to) })),
  }));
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

// Ответ будет проверен повторно до сопоставления ключей. Возвращаем в него только локальные коды.
export function restoreCharacterRelations(paths: string[], current: Character[], items: CharacterItem[], incoming: Character[]) {
  const localKeys = new Map(items.map(({ value }, i) => [value.key, incoming[i].key]));
  for (const path of paths) {
    const match = /^characters\[(\d+)\]\.relations(?:\[(\d+)\])?/.exec(path);
    if (!match) continue;
    const index = Number(match[1]);
    const prior = current[index].relations ?? [];
    const hero = incoming[index];
    const edge = match[2] === undefined ? undefined : Number(match[2]);
    const restore = edge === undefined ? prior : [prior[edge]];
    for (const relation of restore) {
      if (!relation) return "Проверьте закреплённую связь в черновике и повторите сверку.";
      if (localKeys.has(relation.to)) continue;
      const target = current.find(item => item.key === relation.to);
      return `Не удалось сохранить связь с «${target?.name ?? relation.to}». Добавьте персонажа в ответ №6 и повторите сверку.`;
    }
    const restored = restore.map(relation => ({ ...relation, to: localKeys.get(relation.to) }));
    if (edge === undefined) {
      hero.relations = restored;
      continue;
    }
    // При перестановке не затираем другую сохранившуюся пару по старому индексу.
    const relations = hero.relations ?? [];
    const sameTarget = relations.findIndex(item => item.to === restored[0].to);
    if (sameTarget >= 0) relations[sameTarget] = restored[0];
    else {
      const moved = prior.some(item => localKeys.get(item.to) === relations[edge]?.to);
      relations.splice(edge, moved ? 0 : 1, restored[0]);
    }
    hero.relations = relations;
  }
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

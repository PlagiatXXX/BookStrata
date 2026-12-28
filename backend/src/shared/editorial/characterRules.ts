import type { EditorialPayload } from '../../modules/admin-books/editorialDraft.schema.js';
import { characterName } from './characterMatch.js';
import { check } from './schema.js';
import type { ValidationError } from './types.js';

type Characters = NonNullable<EditorialPayload['characters']>;

export function roleHint(name: string | undefined, index: number) {
  const label = name ? `«${name}»` : `Персонаж №${index + 1}`;
  return `${label}: выберите главную или второстепенную роль в разделе «Персонажи и связи» (№6).`;
}

// Новые предложения модели — в формате №6. Существующие роли каталога сохраняются при публикации.
export function characterRoleErrors(heroes: Characters = [], before: Characters = []): ValidationError[] {
  return heroes.flatMap((hero, index) => {
    const prior = before[index];
    if (prior && prior.key === hero.key && prior.role === hero.role) return [];
    if (!check('characterRole', hero.role).length) return [];
    return [{ path: `characters[${index}].role`, message: roleHint(hero.name, index) }];
  });
}

export function privateNameConflicts(heroes: Characters = [], before: Characters = []): ValidationError[] {
  const hidden = new Set([...before, ...heroes].flatMap(hero => hero.privateAliases ?? []).map(characterName));
  return heroes.flatMap((hero, index) => {
    const names = [hero.name, hero.originalName, ...hero.aliases ?? []];
    if (!names.some(name => name && hidden.has(characterName(name)))) return [];
    return [{ path: `characters[${index}].aliases`, message: `Служебное имя совпадает с публичным у персонажа «${hero.name ?? index + 1}». Проверьте варианты имени и уберите совпадение.` }];
  });
}

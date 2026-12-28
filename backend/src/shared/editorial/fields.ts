import type { ValidationError } from './types.js';

export function fieldAt(root: unknown, path: string): unknown {
  let value = root;
  for (const key of path.replace(/\[(\d+)\]/g, '.$1').replace(/^\./, '').split('.')) {
    if (!value || typeof value !== 'object' || !Object.hasOwn(value, key)) return undefined;
    value = Reflect.get(value, key);
  }
  return value;
}

export function reviewErrorMessages(errors: ValidationError[]) {
  const messages = errors.map(({ path, message }) => {
    const refs = /^(?:card\[0\]\.)?book\.service\.(?:representation|restrictionsRU)\.refs(?:\[\d+\])?$/.test(path);
    // Не скрываем ошибки области проверки или несовпадения со снимком на том же пути.
    if (refs && (message.startsWith('must ') || message === 'Нет изученного источника')) {
      const required = message.startsWith('must NOT have fewer than') ? 'Для этого статуса нужен хотя бы один источник. ' : '';
      return required + 'В поле «Источники» (refs) укажите коды изученных источников из паспорта книги, а не названия или ссылки. '
        + 'Даже один код запишите списком: например, ["s1"] для кода s1. Если источника нет в паспорте, добавьте его и повторите проверку.';
    }
    return `${path}: ${explainError(message)}`;
  });
  return [...new Set(messages)];
}

export function explainError(message: string) {
  return message
    .replace(/must NOT have more than (\d+) items/, 'допустимо не более $1 элементов')
    .replace(/must NOT have fewer than (\d+) items/, 'нужно не менее $1 элементов')
    .replace(/must NOT have more than (\d+) characters/, 'допустимо не более $1 знаков')
    .replace(/must NOT have fewer than (\d+) characters/, 'нужно не менее $1 знаков')
    .replace(/must have required property '(.*)'/, 'нужно заполнить поле $1')
    .replace(/must match pattern.*/, 'проверьте формат и заполненность поля')
    .replace(/must match format "(.*?)"/, 'неверный формат ($1)')
    .replace('must NOT have additional properties', 'лишнее поле')
    .replace('must be equal to one of the allowed values', 'выберите допустимое значение')
    .replace('must be integer', 'нужно целое число')
    .replace('must be string', 'нужна строка')
    .replace('must be array', 'нужен список')
    .replace('must be object', 'нужен объект')
    .replace('must be null', 'нужно оставить null')
    .replace(/^must be /, 'допустимо: ');
}

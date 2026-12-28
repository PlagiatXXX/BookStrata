type Problem = 'unavailable' | 'multiple' | 'incomplete' | 'invalid';
type ResponseJson =
  | { doc: Record<string, unknown>; text: string }
  | { doc: null; problem: Problem; message: string };

function failure(problem: Problem, message: string): ResponseJson {
  return { doc: null, problem, message };
}

const missing = 'Вставьте один полный объект JSON.';
const multiple = 'Получено несколько объектов. Оставьте один ответ для этого шага.';
const copySpace = /&(?:nbsp|#(?:x0*(?:20|a0|9|a)|32|160|9|10));|\u00a0|\\(?=[ \t]*[\r\n])/gi;
const quoted = /"(?:[^"\\\r\n]|\\[^\r\n])*"/;
const structural = /[{}[\]"\\]/;

// Markdown иногда экранирует схему и домен даже внутри строки JSON.
// Исправляем только недопустимые в JSON \: и \. в начале HTTP(S)-ссылки.
// Двойные слеши, путь, параметры и обычный текст не подходят под шаблон.
function restoreUrls(token: string) {
  if (!token.includes('\\:') && !token.includes('\\.')) return token;
  return token.replace(/\bhttps?\\?:\/\/(?:[\p{L}\p{N}-]+\\?\.)+[\p{L}\p{N}-]+/giu,
    address => address.replace(/\\([:.])/g, '$1'));
}

function position(raw: string, offset: number) {
  const lines = raw.slice(0, offset).split(/\r\n?|\n/);
  return `Строка ${lines.length}, символ ${Array.from(lines.at(-1)!).length + 1}`;
}

function invalidAt(raw: string, offset: number, reason: string) {
  return failure('invalid', `Не удалось прочитать JSON. ${position(raw, offset)}: ${reason}.`);
}

function syntaxError(raw: string, start: number, text: string, error: unknown) {
  const message = error instanceof SyntaxError ? error.message : '';
  const index = /position (\d+)/i.exec(message);
  const coordinates = /line (\d+) column (\d+)/i.exec(message);
  let offset: number;
  if (index) offset = Number(index[1]);
  else if (coordinates) {
    const lines = text.split(/(?<=\n)/);
    offset = lines.slice(0, Number(coordinates[1]) - 1).join('').length + Number(coordinates[2]) - 1;
  } else {
    // V8 не всегда даёт позицию. Пропускаем целые строки и допустимые
    // значения, чтобы не подсветить тот же символ в ключе или в тексте книги.
    const tokens = /"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null|([:,]\s*)(?=[,}\]])|([^\s,:{}[\]])/g;
    for (const match of text.matchAll(tokens)) {
      if (match[1]) return invalidAt(raw, start + match.index + match[1].length, 'пропущено значение или стоит лишняя запятая');
      if (match[2]) return invalidAt(raw, start + match.index, `неожиданный символ «${match[2]}»`);
    }
    return failure('invalid', 'Ошибка в синтаксисе JSON. Проверьте кавычки, запятые и значения полей.');
  }
  const symbol = text.charAt(offset);
  const reason = /:\s*$/.test(text.slice(0, offset)) && /[,}\]]/.test(symbol) ? 'пропущено значение'
    : /expected ','/i.test(message) ? 'пропущена запятая или закрывающая скобка'
    : /expected ':'/i.test(message) ? 'после имени поля нужно двоеточие'
    : /property name/i.test(message) ? 'ожидается имя поля в двойных кавычках'
    : `неожиданный символ «${symbol}»`;
  return invalidAt(raw, start + offset, reason);
}

// Пояснения могут содержать Markdown-ссылки (в частности, на шаге №4),
// но не второй документ, часть массива или ещё один блок кода.
function checkEnvelope(raw: string, start: number, end: number) {
  let before = raw.slice(0, start).replace(copySpace, ' ');
  let after = raw.slice(end).replace(copySpace, ' ');
  if (after.includes('{')) return failure('multiple', multiple);
  if (/\[\s*$/.test(before)) return invalidAt(raw, raw.lastIndexOf('[', start), 'получен массив вместо объекта JSON');
  const fence = /(```|~~~)[ \t]*(?:json)?\s*$/i.exec(before);
  if (fence?.[1]) {
    before = before.slice(0, fence.index);
    after = after.trimStart();
    if (!after.startsWith(fence[1])) return failure('incomplete', 'Не закрыт блок кода с JSON. Вставьте его целиком.');
    after = after.slice(fence[1].length);
  }
  if (/(?:"\s*:|,)\s*$/.test(before) || /^\s*[,:]/.test(after)) return failure('invalid', missing);
  for (const side of [before, after]) {
    const prose = side.replace(/\[[^[\]{}\n]*\]\([^{}[\]\n]*\)/g, '').trim();
    if (/```|~~~|[{}[\]]/.test(prose)) return failure('invalid', missing);
    if (/^(?:true|false|null|".*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)$/.test(prose)) return failure('multiple', multiple);
  }
}

/** Принимаем только один объект. Исправляем оформление, но не содержимое JSON. */
export function parseResponseJson(raw: string): ResponseJson {
  try {
    const doc = JSON.parse(raw);
    if (Array.isArray(doc)) return invalidAt(raw, raw.indexOf('['), 'получен массив вместо объекта JSON');
    return doc && typeof doc === 'object' ? { doc, text: raw } : failure('invalid', missing);
  } catch { /* Проверяем, не скопировалось ли вместе с ответом оформление чата. */ }

  const start = raw.indexOf('{');
  if (start < 0) {
    const unavailable = !/[[\]}`]|~~~/.test(raw) && /нет доступа|не удалось|не могу получить доступ/i.test(raw);
    return failure(unavailable ? 'unavailable' : 'invalid', missing);
  }

  // Строки пропускаем целиком, включая экранированные кавычки и обратные слеши.
  const tokens = new RegExp(`${quoted.source}|${copySpace.source}|${structural.source}`, 'gi');
  tokens.lastIndex = start;
  const stack: number[] = [];
  let text = '';
  let cursor = start;
  for (const match of raw.matchAll(tokens)) {
    const token = match[0];
    const i = match.index;
    if (token === '"') return failure('incomplete', `Не закрыта строка JSON. ${position(raw, i)}: проверьте кавычки и переносы строк.`);
    if (token.startsWith('"')) {
      const restored = restoreUrls(token);
      if (restored !== token) {
        // Переносим освободившееся место за кавычку, не сдвигая следующие поля.
        text += raw.slice(cursor, i) + restored.padEnd(token.length);
        cursor = i + token.length;
      }
      continue;
    }
    if (token === '{' || token === '[') {
      stack.push(i);
      continue;
    }
    if (token !== '}' && token !== ']') {
      if (token === '\\' && !/^[ \t]*[\r\n]/.test(raw.slice(i + 1))) return invalidAt(raw, i, 'лишний символ «\\»');
      // Сохраняем длину замен, чтобы позиция ошибки совпала с оригиналом.
      text += raw.slice(cursor, i) + ' '.repeat(token.length);
      cursor = i + token.length;
      continue;
    }
    const expected = raw[stack.pop()!] === '[' ? ']' : '}';
    if (token !== expected) return invalidAt(raw, i, `вместо «${token}» ожидается «${expected}»`);
    if (stack.length) continue;

    const problem = checkEnvelope(raw, start, i + 1);
    if (problem) return problem;
    text += raw.slice(cursor, i + 1);
    try {
      return { doc: JSON.parse(text), text };
    } catch (error) {
      return syntaxError(raw, start, text, error);
    }
  }
  const open = stack.at(-1)!;
  const field = /"([^"\\\r\n]+)"\s*:\s*$/.exec(raw.slice(start, open))?.[1];
  const kind = raw[open] === '[' ? 'массив' : 'объект';
  return failure('incomplete', `Ответ обрывается. Не закрыт ${kind}${field ? ` «${field}»` : ''}. ${position(raw, open)}.`);
}

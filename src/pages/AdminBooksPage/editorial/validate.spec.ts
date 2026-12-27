import { describe, expect, it } from 'vitest';
import { validateInput, validateResponse } from '../../../../shared/editorial/validate';

const url = 'https://example.org/книга';
const id = 'demo';
const edition = { format: 'print', publisher: null, year: null, isbn: null, pages: null,
  age: null, translators: [], illustrators: [], compilers: [] };
const work = { title: 'Пример', authors: ['Автор'], originalTitle: null, series: null,
  genre: null, tags: [], description: null };
const check = { status: 'unknown', note: 'Нет данных', refs: [] };
const book = { ...work, edition, firstYear: null, serialYears: null, firstVolumeYear: null,
  contents: [], genreReason: null, ratings: [], service: {
    representation: check, restrictionsRU: { ...check, status: 'unverified' },
  } };
const guide = { short_hook: 'Вопрос?', howToRead: null, likes: [], friction: [], before: [] };
const axis = { value: 50, level: 'preliminary', reason: 'Примерно по косвенным признакам',
  sources: [{ type: 'рецензия', title: 'Отзыв', url, date: '2026-12-26', scope: 'Наблюдение' }] };
const dna = { analysis: null, storyFocus: axis, pace: axis, darkness: axis,
  emotionalWeight: axis, complexity: axis, scope: axis };
const insights = { terms: [], frameworks: [], practices: [], evidence: null, questions: [] };
const base = { id, alerts: [] };
const passport = { ...base, book, sources: [] };
const reading = { ...base, guide, sources: [] };
const card = [passport, reading, { ...base, dna }, { ...base, contextChain: [] },
  { ...base, insights, sources: [] }, { ...base, characters: [] }];
const context = { id, work, edition, materials: [], notes: ['Решение редактора'] };
const withFacts = { ...context, guide, usedFacts: [] };
const review = { id, revision: 'r1', coverPage: url, card, focus: ['guide.before', 'guide.short_hook'] };
const inputs = [{ id, title: work.title, authors: work.authors, coverPage: url }, context,
  { ...context, guide }, withFacts, withFacts, withFacts, review];
const issue = { status: 'suggestion', problem: 'Уточнить', sources: [] };
const section = { section: 'guide', status: 'suggestion', checked: review.focus, issues: [
  { ...issue, path: 'guide.before', current: [], proposed: ['Совет'] },
  { ...issue, path: 'guide.short_hook', current: guide.short_hook, proposed: 'Новый вопрос?' },
] };
const report = { ...base, revision: 'r1', review: [section] };
const outputs = [...card, report];
const steps = [1, 2, 3, 4, 5, 6, 7] as const;

describe('Формат редакторского обмена', () => {
  it.each(steps)('№%i: принимает свой вход и ответ, отклоняет другой шаг и чужой id', step => {
    const input = inputs[step - 1];
    const output = outputs[step - 1];
    expect(validateInput(step, input)).toEqual([]);
    expect(validateResponse(step, input, JSON.stringify(output))).toMatchObject({ status: 'valid', errors: [] });
    expect(validateResponse(step, input, JSON.stringify(outputs[step % 7])).status).toBe('rejected');
    expect(validateResponse(step, input, JSON.stringify({ ...output, id: 'другой' })).status).toBe('rejected');
  });

  it('принимает ровно один объект, в том числе в Markdown', () => {
    const json = JSON.stringify({ ...reading, alerts: ['Скобки }{ и "кавычки"'] });
    expect(validateResponse(2, context, `\n\x60\x60\x60json\n${json}\n\x60\x60\x60`).status).toBe('valid');
    for (const raw of [json + json, json.slice(0, -1), `[${json}]`, 'null', 'Нет доступа', `Текст ${json}`]) {
      expect(validateResponse(2, context, raw).status).toBe('rejected');
    }
  });

  it('отклоняет неподходящий вход, неверный URL и дату', () => {
    expect(validateInput(3, context)).not.toEqual([]);
    expect(validateInput(1, { ...inputs[0], coverPage: 'https://example.org:99999/я' })).not.toEqual([]);
    const source = { id: 's1', title: 'Сайт', url, date: '2026-02-29', status: 'read', scope: 'Текст', fields: [], note: 'Нет' };
    expect(validateResponse(1, inputs[0], JSON.stringify({ ...passport, sources: [source] })).status).not.toBe('valid');
  });

  it('различает служебные сообщения, пропуски и пояснения осей', () => {
    const omission = { path: 'guide.before', reason: 'not_confirmed', comment: 'Нет подтверждения' };
    const run = (change: object) => validateResponse(2, context, JSON.stringify({ ...reading,
      alerts: ['Ограниченный доступ'], omissions: [{ ...omission, ...change }] }));
    expect(run({}).status).toBe('valid');
    for (const change of [{ comment: ' ' }, { path: 'guide.short_hook' }, { path: 'guide.missing' }, { reason: 'нет' }]) {
      expect(run(change).status).not.toBe('valid');
    }
    expect(validateResponse(3, inputs[2], JSON.stringify({ ...base, dna, omissions: [
      { ...omission, path: 'dna.pace.value' },
    ] })).status).not.toBe('valid');
  });

  it('сохраняет независимые поля при ошибке в подсказках', () => {
    const result = validateResponse(2, context, JSON.stringify({ ...reading,
      guide: { ...guide, before: ['1', '2', '3', '4'] } }));
    expect(result).toMatchObject({ status: 'partial', groups: { 'guide.short_hook': 'Вопрос?' },
      errors: [expect.objectContaining({ path: 'guide.before' })] });
    expect(result.groups).not.toHaveProperty(['guide.before']);
  });

  it('требует сверки названия и авторов даже при совпадении id', () => {
    for (const change of [{ title: 'Другая' }, { authors: ['Другой'] }]) {
      const result = validateResponse(1, inputs[0], JSON.stringify({ ...passport, book: { ...book, ...change } }));
      expect(result.status).toBe('rejected');
      expect(result.groups).toEqual({});
    }
    const translated = { ...book, title: 'Example', originalTitle: work.title };
    expect(validateResponse(1, inputs[0], JSON.stringify({ ...passport, book: translated })).status).toBe('valid');
  });

  it('при несовпадении ISBN оставляет сведения о произведении и исключает зависимые группы', () => {
    const input = { ...inputs[0], isbn: '978-1' };
    const result = validateResponse(1, input, JSON.stringify({ ...passport, book: { ...book, edition: { ...edition, isbn: '978-2' } } }));
    expect(result.status).toBe('partial');
    expect(result.groups['book.title']).toBe(work.title);
    for (const key of ['book.edition', 'book.ratings', 'book.service']) expect(result.groups[key]).toBeUndefined();
  });

  it('отбрасывает служебные команды без потери независимых полей', () => {
    const result = validateResponse(1, inputs[0], JSON.stringify({ ...passport, slug: 'example', status: 'published' }));
    expect(result.status).toBe('partial');
    expect(result.groups['book.title']).toBe(work.title);
    expect(result.groups.slug).toBeUndefined();
    expect(result.groups.status).toBeUndefined();
  });

  it('не сохраняет причину для неизвестного поля', () => {
    const result = validateResponse(2, context, JSON.stringify({ ...reading, guide: { ...guide, unknown: null },
      omissions: [{ path: 'guide.unknown', reason: 'other', comment: 'Нет' }] }));
    expect(result.status).toBe('partial');
    expect(result.groups.omissions).toBeUndefined();
  });

  it('проверяет число оценок и ссылку на изученный источник', () => {
    const rating = { site: 'LiveLib', score: 4, scale: 5, count: 1, method: 'visible', date: '2026-12-26', ref: 's1' };
    const source = { id: 's1', title: 'Сайт', url, date: rating.date, status: 'read', scope: 'Оценки', fields: ['ratings'], note: 'Сверено' };
    const run = (change: object) => validateResponse(1, inputs[0], JSON.stringify({ ...passport,
      book: { ...book, ratings: [{ ...rating, ...change }] }, sources: [source] }));
    expect(run({}).status).toBe('valid');
    for (const change of [{ count: 0 }, { ref: 's2' }, { score: 6 }]) {
      expect(run(change).status).toBe('partial');
      expect(run(change).groups).not.toHaveProperty(['book.ratings']);
    }
  });

  it('не принимает две цитаты', () => {
    const quote = { icon: 'format_quote', title: 'Цитата', text: 'Фраза', quoteKind: 'work', sources: [{ title: 'Текст', url }] };
    const run = (count: number) => validateResponse(4, withFacts, JSON.stringify({ ...base, contextChain: Array(count).fill(quote) }));
    expect(run(1).status).toBe('valid');
    expect(run(2).status).not.toBe('valid');
  });

  it('проверяет уникальность героев, адресата и самоссылки', () => {
    const hero = { key: 'a', name: 'А', originalName: null, aliases: [], privateAliases: [], role: 'main',
      description: 'Герой', traits: [], quote: null, relations: [], sources: [{ title: 'Текст', url, scope: 'Герои' }] };
    const run = (key: string, to: string) => validateResponse(6, withFacts, JSON.stringify({ ...base,
      characters: [{ ...hero, relations: [{ to, label: 'друг' }] }, { ...hero, key }] }));
    expect(run('b', 'b').status).toBe('valid');
    for (const result of [run('a', 'b'), run('b', 'a'), run('b', 'c')]) {
      expect(result.status).not.toBe('valid');
      expect(result.groups).not.toHaveProperty(['characters']);
    }
  });

  it('не требует источники персонажа, но проверяет их при наличии', () => {
    const hero = { key: 'a', name: 'А', originalName: null, aliases: [], privateAliases: [], role: 'main',
      description: 'Герой', traits: [], quote: null, relations: [] };
    const run = (character: object) => validateResponse(6, withFacts, JSON.stringify({ ...base,
      characters: [character] }));
    expect(run(hero).status).toBe('valid');
    expect(run({ ...hero, sources: [] }).status).toBe('valid');
    expect(run({ ...hero, sources: [{ title: 'Текст' }] }).status).not.toBe('valid');
  });

  it('шаг 3: ось обязана иметь числовое значение, insufficient не принимается', () => {
    const run = (d: object) => validateResponse(3, inputs[2], JSON.stringify({ ...base, dna: d }));
    expect(run({ ...dna, pace: { ...axis, value: 0 } }).status).toBe('valid');
    expect(run({ ...dna, pace: { ...axis, value: null, level: 'insufficient', sources: [] } }).status).not.toBe('valid');
    expect(run({ ...dna, pace: { ...axis, sources: [] } }).status).not.toBe('valid');
  });

  it('находит пустую ось при ошибке соседней оси, но принимает старый снимок с пропуском', () => {
    const legacy = { ...dna, pace: { ...axis, value: null, level: 'insufficient', sources: [] } };
    const snapshot = { ...review, card: card.map((item, i) => i === 2 ? { ...base, dna: legacy } : item) };
    expect(validateInput(7, snapshot)).toEqual([]);

    const result = validateResponse(3, inputs[2], JSON.stringify({ ...base,
      dna: { ...legacy, scope: { ...axis, sources: [] } },
    }));
    expect(result.errors.map(error => error.path)).toEqual(expect.arrayContaining(['dna.pace.value', 'dna.scope.sources']));
    expect(Object.keys(result.groups)).not.toContain('dna.pace');
  });
});

describe('Независимая проверка', () => {
  it('не разрешает замену за пределами выборочной проверки', () => {
    const focus = ['guide.before'];
    const result = validateResponse(7, { ...review, focus }, JSON.stringify({ ...report, review: [{ ...section, checked: focus }] }));
    expect(result.proposals.map(p => p.state)).toEqual(['valid', 'invalid']);
  });
  it('проверяет ревизию, охват и идентификаторы снимка', () => {
    for (const change of [{ revision: 'r2' }, { focus: [] }, { focus: ['book.tags'] },
      { card: [{ ...passport, id: 'другая' }, ...card.slice(1)] }]) {
      expect(validateResponse(7, { ...review, ...change }, JSON.stringify(report)).status).toBe('rejected');
    }
    expect(validateResponse(7, review, JSON.stringify({ ...report, review: [section, section] })).status).toBe('rejected');
  });

  it('оставляет отчёт и допустимую замену при нарушении лимита другой замены', () => {
    const changed = { ...section, issues: [{ ...section.issues[0], proposed: ['1','2','3','4'] }, section.issues[1]] };
    const result = validateResponse(7, review, JSON.stringify({ ...report, review: [changed] }));
    expect(result).toMatchObject({ status: 'partial', groups: { review: [changed] }, proposals: [
      { path: 'guide.before', state: 'invalid' }, { path: 'guide.short_hook', state: 'valid' },
    ] });
    expect(guide.before).toEqual([]);
  });

  it('отделяет отсутствие замены от неверного пути или несовпадения исходного значения', () => {
    const issues = [{ ...section.issues[0], proposed: null }, { ...section.issues[1], current: 'Старое' },
      { ...section.issues[1], path: 'guide.missing' }];
    const result = validateResponse(7, review, JSON.stringify({ ...report, review: [{ ...section, issues }] }));
    expect(result.proposals.map(p => p.state)).toEqual(['none', 'invalid', 'invalid']);
  });
});

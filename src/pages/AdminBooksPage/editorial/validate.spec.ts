import { describe, expect, it } from 'vitest';
import { parseResponseJson, validateInput, validateResponse } from '../../../../shared/editorial/validate';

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

  it.each(steps)('№%i: читает один ответ с пояснениями и следами копирования, но по-прежнему проверяет id', step => {
    const input = inputs[step - 1];
    const output = outputs[step - 1];
    const wrap = (object: unknown) => [
      'Вот результат:', '```JSON', JSON.stringify(object, null, 2).replace(/^ {2}/gm, '&#x20; ').replaceAll('\n', '\\\r\n'),
      '```', 'Если нужно, уточню детали.',
    ].join('\r\n');
    expect(validateResponse(step, input, wrap(output))).toEqual(validateResponse(step, input, JSON.stringify(output)));
    expect(validateResponse(step, input, wrap({ ...output, id: 'другой' })).errors[0].path).toBe('id');
  });

  it('убирает артефакты только за пределами строк, не меняет скобки, кавычки, пробелы и слеши в тексте', () => {
    const short_hook = '«Текст» }{ [1] "цитата" &#x20; &nbsp; ```json C:\\книги\\';
    const output = { ...reading, guide: { ...guide, short_hook } };
    const raw = `Ответ: ${JSON.stringify(output).replace('"guide":', '\\ \n&nbsp;&#32;\u00a0"guide":')}\nКонец.`;
    const result = validateResponse(2, context, raw);
    expect(result.status).toBe('valid');
    expect(result.groups['guide.short_hook']).toBe(short_hook);
  });

  it('принимает ровно один объект, в том числе в Markdown', () => {
    const json = JSON.stringify({ ...reading, alerts: ['Скобки }{ и "кавычки"'] });
    expect(validateResponse(2, context, `\n\x60\x60\x60json\n${json}\n\x60\x60\x60`).status).toBe('valid');
    expect(validateResponse(2, context, `Текст ${json}`).status).toBe('valid');
    expect(validateResponse(2, context, `Ответ:\n\`\`\`json\n&#x20; ${json}\\\n\`\`\`\nКонец`).status).toBe('valid');
    for (const raw of [json + json, json.slice(0, -1), `[${json}]`, 'null', 'Нет доступа', JSON.stringify(json),
      `Ответ: [${json}]`, `Ответ: {"пример": ${json}`, `Ответ: ${json} }`, `Ответ: ${json} [1]`,
      `Пример: ${json}\nОтвет: ${json}`, `\`\`\`json\n${json}\n\`\`\`\n${json}`, `${json}\n{"id":`]) {
      expect(validateResponse(2, context, raw).status).toBe('rejected');
    }
  });

  it('№7: восстанавливает скопированные адреса источников и ссылки в тексте замечаний', () => {
    const copied = String.raw`{\
&#x20; "url": "https\://app.thestorygraph.com/book_reviews/9?x=4",\
&#x20; "nested": [{"url": "http\://www\.goodreads.com/book/show/58124274-corrupt"}],\
&#x20; "alerts": ["Автор: https\://pendouglas.com/books/. Каталог: https\://www\.chitai-gorod.ru/product/2894226.",\
&#x20; "Ссылка https://www\.litres.ru/book/ и текст: \\:\\., &#x20;"],\
&#x20; "literal": "https\\://www\\.example.org"\
}`;
    const result = parseResponseJson(copied);
    expect(result.doc).toEqual({
      url: 'https://app.thestorygraph.com/book_reviews/9?x=4',
      nested: [{ url: 'http://www.goodreads.com/book/show/58124274-corrupt' }],
      alerts: ['Автор: https://pendouglas.com/books/. Каталог: https://www.chitai-gorod.ru/product/2894226.',
        'Ссылка https://www.litres.ru/book/ и текст: \\:\\., &#x20;'],
      literal: 'https\\://www\\.example.org',
    });
    expect(result.doc && JSON.parse(result.text)).toEqual(result.doc);
  });

  it('не удаляет произвольные слеши в тексте и пути URL, не смещает последующую ошибку', () => {
    for (const text of [String.raw`{"note":"строка\: текст"}`, String.raw`{"name":"www\.example.org"}`,
      String.raw`{"url":"https\://www\.example.org/a\.b"}`]) {
      expect(parseResponseJson(text).doc).toBeNull();
    }
    const text = String.raw`{"url":"https\://www\.example.org","a":\oops}`;
    const result = parseResponseJson(text);
    expect(result).toMatchObject({ doc: null, message: expect.stringContaining(`символ ${text.indexOf('\\oops') + 1}:`) });
  });

  it('не принимает поле с обрезанным родителем, часть списка или второе значение за пояснение', () => {
    const json = JSON.stringify(reading);
    for (const raw of [`"item": ${json}`, `${json},`, `${json} null`, `null\n${json}`, `${json}\n"другой ответ"`,
      `null,\n${json}`, `"фрагмент",\n${json}`, `, ${json}`]) {
      expect(validateResponse(2, context, raw).status, raw).toBe('rejected');
    }
  });

  it.each([
    ['Ответ:\n[{"id":"10"}]', /Строка 2, символ 1:.*массив/i],
    ['{"id":"x", "guide": x}', /Строка 1, символ 21:.*x/],
    ['{"before": {},\n"guide": }', /Строка 2, символ 10:.*значени/i],
    ['Ответ:\r\n```json\r\n{\r\n&#x20;"id": \\oops\r\n}\r\n```', /Строка 4, символ 13:.*\\/],
    ['{\n  "id": "demo"\n  "guide": {}}', /Строка 3, символ 3:.*запят/i],
    ['Ответ:\n{"notes": ["слово"}', /Строка 2, символ 19:.*\]/],
    ['{"notes": ["слово"', /обрывается.*не закрыт массив.*notes/i],
    ['Текст\n{"guide": {"before": []', /не закрыт объект.*guide/i],
    ['{"id":"demo', /не закрыта строка/i],
    ['{"id":"внутри\\\nстроки"}', /строк[аи].*(перенос|закрыта)/i],
    ['{}\nИ ещё один ответ:\n{}', /несколько объект/i],
    ['[{"id": "demo"}]', /массив/i],
  ])('объясняет причину отказа в координатах исходного текста: %s', (raw, reason) => {
    const result = validateResponse(2, context, raw);
    expect(result.status).toBe('rejected');
    expect(result.errors[0].message).toMatch(reason);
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

  it('принимает старые записи на входе №4, но требует источники и вид цитаты в ответе и снимке №7', () => {
    const fact = { icon: 'menu_book', title: 'Рукопись', text: 'История публикации' };
    const quote = { icon: 'format_quote', title: 'Из предисловия', text: 'Фраза', sources: [] };
    const input = { ...withFacts, usedFacts: [fact, quote] };
    const sources = [{ title: 'Издание', url }];
    const updated = { ...base, contextChain: [{ ...fact, sources }, { ...quote, quoteKind: 'work', sources }] };
    expect(validateResponse(4, input, JSON.stringify(updated)).groups.contextChain).toEqual(updated.contextChain);

    const incomplete = { ...base, contextChain: input.usedFacts };
    const errors = ['contextChain[0].sources', 'contextChain[1].sources', 'contextChain[1].quoteKind'];
    const result = validateResponse(4, input, JSON.stringify(incomplete));
    expect(result.groups).not.toHaveProperty('contextChain');
    expect(result.errors.map(e => e.path)).toEqual(expect.arrayContaining(errors));
    const snapshot = { ...review, card: card.map((doc, i) => i === 3 ? incomplete : doc) };
    expect(validateInput(7, snapshot).map(e => e.path)).toEqual(expect.arrayContaining(errors.map(path => `card[3].${path}`)));
  });

  it('считает старую цитату по значку и по-прежнему проверяет указанные данные', () => {
    const fact = { icon: 'menu_book', title: 'Рукопись', text: 'История публикации', sources: [] };
    const quote = { ...fact, icon: 'format_quote' };
    const checkFacts = (...usedFacts: unknown[]) => validateInput(4, { ...withFacts, usedFacts });
    expect(checkFacts(quote, ...Array(6).fill(fact))).toEqual([]);
    expect(checkFacts(...Array(7).fill(fact))).not.toEqual([]);
    expect(checkFacts(...Array(7).fill(fact), quote)).not.toEqual([]);
    expect(checkFacts(quote, { ...quote, quoteKind: 'work' })).not.toEqual([]);
    expect(checkFacts(...Array(5).fill(fact), quote, quote)).not.toEqual([]);
    expect(checkFacts({ ...fact, quoteKind: 'work' })).not.toEqual([]);
    expect(checkFacts({ ...quote, quoteKind: 'unknown' })).not.toEqual([]);
    expect(checkFacts({ ...fact, sources: [{ title: 'Книга', url: 'не ссылка' }] })).not.toEqual([]);
  });

  it('не принимает две цитаты', () => {
    const quote = { icon: 'format_quote', title: 'Цитата', text: 'Фраза', quoteKind: 'work', sources: [{ title: 'Текст', url }] };
    const run = (count: number) => validateResponse(4, withFacts, JSON.stringify({ ...base, contextChain: Array(count).fill(quote) }));
    expect(run(1).status).toBe('valid');
    expect(run(2).status).not.toBe('valid');
  });

  it('№6: распознаёт точечные индексы в пропусках, не меняя строки и не ослабляя проверку пустых полей', () => {
    const hero = { key: 'c1', name: 'Рика', originalName: null, aliases: [], privateAliases: [], role: 'main',
      description: 'Первый рассказчик.', traits: [], quote: null, relations: [] };
    const omission = (path: string) => ({ path, reason: 'not_confirmed', comment: 'Проверить characters.0.quote' });
    const run = (...paths: string[]) => validateResponse(6, withFacts, JSON.stringify({ ...base,
      characters: [hero, { ...hero, key: 'c2', name: 'Майкл' }], omissions: paths.map(omission) }));
    const result = run('characters.0.quote', 'characters.1.quote');
    expect(result.errors).toEqual([]);
    expect(result.groups.omissions).toEqual([omission('characters[0].quote'), omission('characters[1].quote')]);
    expect(run('characters[0].quote').status).toBe('valid');
    for (const path of ['characters.01.quote', 'characters.2.quote', 'characters.0.name', 'characters.0.unknown', 'book.0.quote']) {
      const invalid = run(path);
      expect(invalid.groups.omissions).toBeUndefined();
      expect(invalid.errors).toContainEqual({ path: 'omissions[0].path', message: expect.stringContaining('characters[0].quote') });
    }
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
    for (const sources of [[], axis.sources]) {
      const result = run({ ...dna, emotionalWeight: { ...axis, level: 'insufficient', sources } });
      expect(result.status).not.toBe('valid');
      expect(Object.keys(result.groups)).not.toContain('dna.emotionalWeight');
    }
    expect(run({ ...dna, pace: { ...axis, sources: [] } }).status).not.toBe('valid');
  });

  it('шаг 7: принимает ручные баллы без подтверждения, сохраняя границы и проверку источников', () => {
    const errors = (value: number | null, level = 'insufficient') => {
      const draft = { ...dna, emotionalWeight: { ...axis, value, level, sources: [] } };
      return validateInput(7, { ...review, card: card.map((row, i) => i === 2 ? { ...base, dna: draft } : row) });
    };
    for (const score of [0, 60, 100, null]) expect(errors(score)).toEqual([]);
    for (const score of [-1, 1.5, 101]) expect(errors(score)).toContainEqual(expect.objectContaining({ path: 'card[2].dna.emotionalWeight.value' }));
    expect(errors(60, 'high')).toContainEqual(expect.objectContaining({ path: 'card[2].dna.emotionalWeight.sources' }));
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
  const termPath = 'insights.terms[0].term';
  const title = 'insights.terms[0].title';
  const terms = [{ term: 'Всадники', definition: 'Школьное прозвище друзей.' }];
  const snapshot = { ...review, focus: [termPath], card: card.map(row =>
    'insights' in row ? { ...row, insights: { ...insights, terms } } : row) };
  const termSection = { section: 'insights', status: 'verified', issues: [] };

  it('сверяет исправленный путь с focus и не дублирует его при двух написаниях', () => {
    for (const checked of [[title], [title, termPath], [termPath, title]]) {
      const raw = JSON.stringify({ ...report, review: [{ ...termSection, checked }] });
      expect(validateResponse(7, snapshot, raw)).toMatchObject({ status: 'valid', errors: [],
        groups: { review: [{ ...termSection, checked: [termPath] }] } });
    }
  });

  it('для отсутствующего индекса и неизвестного поля даёт подсказку, не засчитывая проверку', () => {
    const run = (path: string) => validateResponse(7, snapshot, JSON.stringify({ ...report,
      review: [{ ...termSection, checked: [path] }] }));
    expect(run('insights.terms[2].title').errors[0].message).toMatch(/нет термина.*2/i);
    expect(run('insights.terms[0].name').errors[0].message).toMatch(/term.*definition/);
    for (const path of ['insights.terms[2].title', 'insights.terms[0].name', 'insights.terms[00].title',
      'insights.terms[0].title.extra', 'insights.practices[0].title', 'terms[0].title']) {
      expect(run(path).status, path).toBe('rejected');
    }
    expect(validateResponse(7, { ...snapshot, focus: ['guide'] }, JSON.stringify({ ...report,
      review: [{ ...termSection, section: 'guide', checked: ['guide', title] }] })).status).toBe('rejected');
  });

  it('подсказывает верный путь в замечании, но не перенаправляет замену на другое поле', () => {
    const change = { ...issue, path: title, current: 'Всадники', proposed: 'Четыре Всадника' };
    const raw = JSON.stringify({ ...report, review: [{ ...termSection, status: 'suggestion', checked: [termPath], issues: [change] }] });
    const result = validateResponse(7, { ...snapshot, focus: ['insights'] }, raw);
    expect(result).toMatchObject({ status: 'partial', groups: { review: [{ issues: [change] }] },
      proposals: [{ state: 'invalid', path: title }] });
    expect(result.errors[0].message).toContain(termPath);
  });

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

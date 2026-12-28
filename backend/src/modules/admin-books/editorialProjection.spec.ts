import { describe, expect, it } from 'vitest';
import { editorialPayloadSchema } from './editorialDraft.schema.js';
import { projectEditorial } from './editorialProjection.js';
import { ratingIdentity } from '../../shared/editorial/ratings.js';

const form = editorialPayloadSchema.parse({
  schemaVersion: 1, progress: { passport: 'pending', guide: 'pending', dna: 'pending', chain: 'pending',
    insights: 'pending', characters: 'pending', review: 'pending' },
  book: { title: ' Рассказ ', originalTitle: 'Story', alternateTitles: ['История'], unofficialTitle: true,
    authors: ['А', 'Б'], authorIds: [9, 4], firstYear: 1895, edition: { year: 2024, pages: 40, age: 'не известно' },
    service: { restrictionsRU: { note: 'закрыто' } }, genreReason: 'закрыто', series: { id: 7, number: 1.5, role: 'side_story' },
    ratings: [{ site: 'LiveLib', score: 4, scale: 5, count: 30, ref: 's1' }, { site: 'MyBook', score: 3, scale: 5, count: 100 }] },
  sources: [{ id: 's1', url: 'https://livelib.ru/a', status: 'read', note: 'закрыто' }],
  cover: { coverImageUrl: '/cover.png' }, notes: ['закрыто'],
  guide: { likes: [{ preference: 'Рассказы', reason: 'Малая форма' }], before: ['Совет'] },
  contextChain: [{ title: 'Факт', text: 'Рассказывают', sources: [{ title: 'Книга', url: 'https://a.ru', note: 'закрыто' }] }],
  dna: { analysis: 'закрыто', storyFocus: { value: 0, reason: 'закрыто' } },
  insights: { evidence: { claims: [{ claim: 'Вывод', basis: 'Наблюдения', sources: [{ note: 'закрыто' }] }] } },
  characters: [{ key: 'a', name: 'Имя', originalName: 'Name', aliases: ['Герой','ЗАКРЫТО'], privateAliases: ['закрыто'],
    description: 'Герой книги', role: 'main', relations: [{ to: 'b', label: 'Друг' }] }, { key: 'b', name: 'Друг' }],
});

describe('Публичные поля редакции', () => {
  it('разделяет даты, сохраняет порядок соавторов, адреса поиска и тип истории', () => {
    const { book, authors } = projectEditorial(form, { title: 'Ранее', searchTitles: ['Прежде'] });
    expect(book).toMatchObject({ title: 'Рассказ', author: 'А, Б', authorId: 9, seriesId: 7, seriesOrder: 1.5,
      seriesRole: 'side_story', publishedYear: 1895, ageRating: null, pageCount: 40,
      editorialInfo: { originalTitle: 'Story', unofficialTitle: true, edition: { year: 2024 } } });
    expect(book.searchTitles).toEqual(expect.arrayContaining(['Прежде', 'Ранее', 'Story', 'История']));
    expect(authors).toEqual([{ authorId: 9, position: 0 }, { authorId: 4, position: 1 }]);
    expect(book.editorialInfo.authorNames).toEqual(['А', 'Б']);
  });
  it('исключает служебные поля и неполный ДНК, оставляет направления связей', () => {
    const result = projectEditorial(form);
    expect(result.book.readingProfile).toBeNull();
    expect(result.book.contextChain[0].sources[0].title).toBe('Книга');
    expect(result.book.readingGuide?.before).toEqual(['Совет']);
    expect(result.characters[0]).toMatchObject({ aliases: ['Герой', 'Name'], relations: [{ to: 'b', label: 'Друг' }] });
    expect(JSON.stringify(result)).not.toMatch(/закрыто|service|privateAliases|genreReason|analysis/i);
  });
  it('публикует analysis полного ДНК и не публикует обоснования осей', () => {
    const axis = (value: number) => ({ value, level: 'preliminary', reason: 'служебное обоснование' });
    const full = structuredClone(form);
    full.dna = { analysis: ' Открытый анализ книги. ', storyFocus: axis(40), emotionalWeight: axis(80),
      pace: axis(35), darkness: axis(85), scope: axis(45), complexity: axis(30) };
    const oldDraft = editorialPayloadSchema.parse(full);
    expect(projectEditorial(oldDraft).book.readingProfile).not.toHaveProperty('analysis');
    full.dna.analysisPublic = true;
    const { book } = projectEditorial(editorialPayloadSchema.parse(full));
    expect(book.readingProfile).toMatchObject({ analysis: 'Открытый анализ книги.', analysisPublic: true,
      storyFocus: 40, confidence: { storyFocus: 0.3 } });
    expect(JSON.stringify(book.readingProfile)).not.toContain('служебное обоснование');
    full.dna.analysis = '  ';
    expect(projectEditorial(full).book.readingProfile).not.toHaveProperty('analysis');
  });
  it('не подменяет ключевые акценты советами и сохраняет настоящие акценты', () => {
    expect(projectEditorial(form).book.readingGuide?.key_takeaways).toEqual([]);
    const guide = { ...form.guide, howToRead: 'Не спешите', key_takeaways: ['Тема рассказа'] };
    expect(projectEditorial({ ...form, guide }).book.readingGuide).toMatchObject({
      key_takeaways: ['Тема рассказа'], howToRead: 'Не спешите', before: ['Совет'],
    });
  });
  it.each([
    { key_takeaways: ['Тема рассказа'] },
    { friction_points: 'Много исторических отступлений' },
    { not_recommended_for: 'Медленное начало' },
  ])('не теряет неполный гид из старой карточки: %o', guide => {
    expect(projectEditorial({ ...form, guide }).book.readingGuide).toMatchObject(guide);
  });
  it('учитывает только подтверждённые площадки, сохраняет прошлую оценку при неудачной проверке', () => {
    const old = { platform: 'LiveLib', votes: 20, score: 3, scale: 5 };
    expect(projectEditorial(form, { externalRatings: [old] }).book.externalRatings).toMatchObject([old]);
    const confirmed = { ...form, decisions: [{ path: 'book.ratings[0]', action: 'confirmed' as const, comment: ratingIdentity(form, 0) }] };
    expect(projectEditorial(confirmed).book.externalRatings).toMatchObject([{ platform: 'LiveLib', score: 4, scale: 5, votes: 30 }]);
    const changed = structuredClone(confirmed);
    changed.book.ratings![0].score = 1;
    expect(projectEditorial(changed, { externalRatings: [old] }).book.externalRatings).toMatchObject([old]);
  });
  it('сохраняет выбранную редактором ссылку и автора при добавлении соавтора без привязки', () => {
    const data = structuredClone(form);
    data.book.authorIds = [null, null]; data.book.authorId = 9;
    data.contextChain![0].sources![0].url = 'https://ru.wikipedia.org/wiki/Тест';
    const result = projectEditorial(data);
    expect(result.book.contextChain[0].sources).toMatchObject([{ url: 'https://ru.wikipedia.org/wiki/Тест' }]);
    expect(result.book.authorId).toBe(9);
  });
  it('не раскрывает скрытые факты и служебные признаки, даёт пустым строкам публичные значения по умолчанию', () => {
    const data = structuredClone(form);
    data.book.title = '  '; data.cover = {};
    data.contextChain = [{ title: 'Личное', hidden: true }, { text: 'Без заголовка', hidden: false }];
    const { book } = projectEditorial(data);
    expect(book.title).toBe('Новая книга');
    expect(book.contextChain).toEqual([{ icon: 'menu_book', title: '', text: 'Без заголовка', sources: [] }]);
  });
  it('не подставляет середину шкалы вместо нуля и не сохраняет анализ', () => {
    const axis = { value: 0, level: 'high', reason: 'закрыто' };
    const { book } = projectEditorial({ ...form, dna: { storyFocus: axis, emotionalWeight: axis, pace: axis, darkness: axis, scope: axis, complexity: axis } });
    expect(book.readingProfile).toMatchObject({ storyFocus: 0, complexity: 0, source: 'manual' });
    expect(JSON.stringify(book.readingProfile)).not.toContain('закрыто');
  });
  it('не записывает спорные и неподтверждённые утверждения в подтверждённые', () => {
    const data = structuredClone(form);
    data.insights!.evidence!.claims = [{ claim: 'Сомнительно', status: 'disputed', basis: 'Есть возражения' },
      { claim: 'Факт', status: 'confirmed', basis: 'Есть данные' }];
    const result = projectEditorial(data).book.bookInsights!.evidence!;
    expect(result.supports).toEqual(['Факт — Есть данные']);
    expect(result.critique).toEqual(['Сомнительно — Есть возражения']);
  });
  it('не теряет старые оценки, хранящиеся в JSON-строке', () => {
    const old = [{ platform: 'LiveLib', score: 4, scale: 5, votes: 19 }, { platform: 'Goodreads', score: 3, scale: 5, votes: 40 }];
    expect(projectEditorial(form, { externalRatings: JSON.stringify(old) }).book.externalRatings).toEqual(old);
  });
});

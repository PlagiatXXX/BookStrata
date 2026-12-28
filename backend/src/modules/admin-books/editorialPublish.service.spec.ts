import { describe, expect, it, vi, beforeEach } from 'vitest';
import { sections, steps } from '../../shared/editorial/types.js';
import { buildReviewSnapshot } from '../../shared/editorial/reviewSnapshot.js';
import { editorialPayloadSchema, editorialPublishSchema, type EditorialPayload } from './editorialDraft.schema.js';
import { ratingIdentity } from '../../shared/editorial/ratings.js';
import { checkEditorialPublication } from '../books/bookPublish.service.js';
import { publishEditorial } from './editorialPublish.service.js';

const { tx, run, merge } = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(), book: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
    bookSlugHistory: { findUnique: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
    series: { findUnique: vi.fn() },
    bookEditorialDraft: { delete: vi.fn() }, bookEditorialPublication: { create: vi.fn(), update: vi.fn() },
    bookAuthor: { deleteMany: vi.fn(), createMany: vi.fn() }, bookCharacter: { deleteMany: vi.fn(), create: vi.fn(), findMany: vi.fn() },
    bookCharacterRelation: { createMany: vi.fn() }, character: { findUniqueOrThrow: vi.fn(), findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn() },
    bookComment: { updateMany: vi.fn() }, bookLike: { findMany: vi.fn(), count: vi.fn() }, bookReadingVote: { findMany: vi.fn() },
  };
  return { tx, run: vi.fn(), merge: vi.fn() };
});
vi.mock('../../lib/prisma.js', () => ({ prisma: { $transaction: run } }));
vi.mock('../books/bookDedupe.service.js', async importOriginal => ({ ...await importOriginal<object>(), mergeGroupTx: merge }));

function reviewed(anonymous = false) {
  const data: EditorialPayload = editorialPayloadSchema.parse({ schemaVersion: 1,
    progress: Object.fromEntries(steps.map(step => [step, 'pending'])),
    book: { title: 'Рассказ', authors: anonymous ? [] : ['Писатель'], anonymous, genre: 'Проза', slug: 'rasskaz', description: 'Обновление' },
    cover: { coverImageUrl: '/uploads/a.jpg', coverPage: 'https://example.org/cover' },
    sources: [{ step: 'passport', id: 's1', title: 'Издатель', url: 'https://example.org/work', date: '2026-12-01',
      status: 'read', scope: 'Аннотация', fields: ['title'], note: 'Сверено' }] });
  const snapshot = buildReviewSnapshot(10, data, [], 'v1');
  const review = sections.map(section => ({ section, checked: [section], issues: [], status: 'verified' }));
  data.reviews = [{ snapshot, report: { id: '10', revision: 'v1', review, alerts: [] } }];
  return editorialPayloadSchema.parse(data);
}
const existing = { id: 10, title: 'Прежде', searchTitles: [], status: 'published', publishedAt: new Date('2024-12-01'), slug: 'old',
  mergedIntoId: null, editorialDraft: { version: 2, schemaVersion: 1, basePublicationVersion: null }, editorialPublications: [] };

function reviewedFacts() {
  const data = reviewed();
  const facts = [1, 2, 3, 4, 5].map(n => ({ icon: 'history_edu', title: `История ${n}`, text: `Текст ${n}`,
    sources: [{ title: 'Источник', url: `https://example.org/fact/${n}` }] }));
  data.contextChain = [...facts, { ...facts[0]!, title: 'Цитата', icon: 'format_quote', quoteKind: 'work' }];
  const snapshot = buildReviewSnapshot(10, data, [], 'v2');
  const review = sections.map(section => section !== 'contextChain' ? { section, checked: [section], issues: [], status: 'verified' } : {
    section, checked: ['contextChain[0]', 'contextChain[1]', 'contextChain[2]', 'contextChain[3]', 'contextChain[5]'], status: 'error',
    issues: ['unconfirmed', 'error', 'disputed'].map((status, i) => ({ path: `contextChain[${i + 1}]`, status,
      current: facts[i + 1]!, proposed: null, problem: 'Источник не подтверждает', sources: [] })),
  });
  data.reviews = [{ snapshot, report: { id: '10', revision: 'v2', review, alerts: [] }, decisions: [
    { path: 'contextChain[1]', action: 'deferred' }, { path: 'contextChain[2]', action: 'confirmed' },
    { path: 'contextChain[3]', action: 'rejected', comment: 'Не согласен' },
  ] }];
  return editorialPayloadSchema.parse(data);
}

describe('Редакционная публикация', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    run.mockImplementation(fn => fn(tx));
    tx.book.findUnique.mockImplementation(({ where }) => where.id ? existing : null);
    tx.book.findMany.mockResolvedValue([]);
    tx.bookCharacter.findMany.mockResolvedValue([]);
    tx.$queryRaw.mockResolvedValue([]);
    tx.book.update.mockImplementation(({ data }) => ({ ...existing, ...data }));
    tx.bookEditorialPublication.create.mockImplementation(({ data }) => ({ ...data, publishedAt: new Date() }));
    merge.mockResolvedValue({ affectedTierListIds: ['t1'] });
    tx.bookLike.findMany.mockResolvedValue([]);
    tx.bookReadingVote.findMany.mockResolvedValue([]);
  });

  describe('Связи персонажей при публикации', () => {
    const otherBook = { id: 11, title: 'Первая книга', author: 'Писатель', authorId: 7,
      seriesId: 8 as number | null, series: { name: 'Цикл' } as { name: string } | null };
    const person = { id: 42, name: 'Майкл', aliases: [] as string[], universeSlug: 'night', books: [{ book: otherBook }] };

    function withHeroes(...names: string[]) {
      const payload = reviewed();
      payload.book.authorId = 7;
      payload.book.series = { id: 8, name: 'Цикл', number: 2 };
      payload.characters = names.map((name, i) => ({ key: `hero-${i}`, name, role: 'supporting', description: 'Описание в этом томе',
        universeSlug: 'night', relations: [], traits: [], aliases: [], privateAliases: [] }));
      payload.reviews![0]!.snapshot = buildReviewSnapshot(10, payload, [], 'v1');
      // Обе команды на маршруте проходят одну схему перед вычислением токена.
      return { expectedVersion: 2, payload: editorialPayloadSchema.parse(payload) };
    }

    function catalog(...people: typeof person[]) {
      tx.$queryRaw.mockResolvedValue(people.map(({ id }) => ({ id })));
      tx.character.findMany.mockResolvedValue(people);
    }

    beforeEach(() => {
      catalog(person);
      tx.series.findUnique.mockResolvedValue({ name: 'Цикл', slug: 'cycle', author: { id: 7, name: 'Писатель' } });
      tx.character.findUniqueOrThrow.mockImplementation(({ where }) => ({ id: where.id }));
      tx.character.create.mockResolvedValue({ id: 90 });
      tx.bookCharacter.create.mockResolvedValue({ id: 100 });
    });

    async function preview(input: ReturnType<typeof withHeroes>) {
      const result = await publishEditorial(10, 4, { ...input, preview: true });
      if (result.status !== 'review') throw new Error(JSON.stringify(result));
      return result;
    }

    it('привязывает единственное полное имя в том же цикле, сохраняя роль, написание и описание этой книги', async () => {
      catalog({ ...person, name: 'Майкл Крист' });
      const input = withHeroes('МАЙКЛ   Крист');
      const review = await preview(input);
      expect(review.preview?.characterMatches).toMatchObject([{ key: 'hero-0', automaticId: 42,
        candidates: [{ id: 42, match: 'name', books: [{ title: 'Первая книга', author: 'Писатель', series: 'Цикл' }] }] }]);
      expect(tx.bookCharacter.deleteMany).not.toHaveBeenCalled();
      const published = await publishEditorial(10, 4, { ...input, confirmation: { token: review.token, duplicates: [] } });
      expect(published.status).toBe('published');
      expect(tx.character.create).not.toHaveBeenCalled();
      expect(tx.bookCharacter.create).toHaveBeenCalledWith({ data: expect.objectContaining({ bookId: 10, characterId: 42,
        role: 'supporting', summary: 'Описание в этом томе', displayName: 'МАЙКЛ   Крист' }) });
      expect(tx.bookEditorialPublication.create.mock.calls[0]![0].data.snapshot.characters[0].characterId).toBe(42);
      expect(input.payload.characters![0]!.characterId).toBeUndefined();
    });

    it('учитывает подтверждённый цикл при импорте без служебного поля вселенной', async () => {
      const input = withHeroes('Майкл');
      delete input.payload.characters![0]!.universeSlug;
      expect((await preview(input)).preview?.characterMatches).toMatchObject([{ automaticId: 42 }]);
    });

    it('не отменяет явную отвязку редактора и учитывает разные вселенные даже у одного автора', async () => {
      const input = withHeroes('Майкл');
      input.payload.characters![0]!.characterId = null;
      expect((await preview(input)).preview?.characterMatches).toMatchObject([{ automaticId: null }]);
      delete input.payload.characters![0]!.characterId;
      input.payload.characters![0]!.universeSlug = 'different';
      expect((await preview(input)).preview?.characterMatches).toMatchObject([{ automaticId: null }]);
    });

    it('в общем цикле другой автор не мешает привязке без указанной вселенной', async () => {
      catalog({ ...person, books: [{ book: { ...otherBook, author: 'Другой писатель', authorId: 91 } }] });
      const input = withHeroes('Майкл');
      delete input.payload.characters![0]!.universeSlug;
      const { token, preview: view } = await preview(input);
      expect(view?.characterMatches).toMatchObject([{ automaticId: 42,
        candidates: [{ id: 42, otherAuthor: true, otherSeries: false }] }]);
      const published = await publishEditorial(10, 4, { ...input, confirmation: { token, duplicates: [] } });
      expect(published.status).toBe('published');
      expect(tx.bookCharacter.create).toHaveBeenCalledWith({ data: expect.objectContaining({ characterId: 42 }) });
      expect(tx.character.create).not.toHaveBeenCalled();
    });

    it('учитывает общий цикл, даже если автор совпадает только в другой серии', async () => {
      catalog({ ...person, books: [
        { book: { ...otherBook, seriesId: 9, series: { name: 'Другой цикл' } } },
        { book: { ...otherBook, id: 12, author: 'Другой писатель', authorId: 91 } },
      ] });
      const input = withHeroes('Майкл');
      const review = await preview(input);
      expect(review.preview?.characterMatches).toMatchObject([{ automaticId: 42, candidates: [{ otherAuthor: true }] }]);
    });

    it.each(['Май', 'Майкл Крист'])('«%s» и «Майкл» без явного псевдонима не требуют выбора и не связываются', async name => {
      const input = withHeroes(name);
      const review = await preview(input);
      expect(review.preview?.characterMatches).toEqual([]);
      expect((await publishEditorial(10, 4, { ...input, confirmation: { token: review.token, duplicates: [] } })).status).toBe('published');
      expect(tx.character.create).toHaveBeenCalledWith({ data: expect.objectContaining({ name }) });
      expect(tx.bookCharacter.create).toHaveBeenCalledWith({ data: expect.objectContaining({ characterId: 90 }) });
    });

    it('полное совпадение с псевдонимом в том же цикле требует выбора, ID вне списка не принимается', async () => {
      catalog({ ...person, aliases: [' МАЙ '] });
      const input = withHeroes('Май');
      const review = await preview(input);
      expect(review.preview?.characterMatches).toMatchObject([{ automaticId: null, candidates: [{ id: 42, match: 'alias' }] }]);
      const confirmation = { token: review.token, duplicates: [] };
      for (const characters of [[], [{ key: 'hero-0', characterId: 777 }], [{ key: 'other', characterId: 42 }]]) {
        expect((await publishEditorial(10, 4, { ...input, confirmation: { ...confirmation, characters } })).status).toBe('review');
      }
      expect(tx.book.update).not.toHaveBeenCalled();
      const accepted = editorialPublishSchema.parse({ ...input, confirmation: { ...confirmation, characters: [{ key: 'hero-0', characterId: 42 }] } });
      expect((await publishEditorial(10, 4, accepted)).status).toBe('published');
      expect(tx.bookCharacter.create).toHaveBeenCalledWith({ data: expect.objectContaining({ characterId: 42, displayName: 'Май' }) });
      expect(tx.character.create).not.toHaveBeenCalled();
    });

    it.each([
      { other: { seriesId: 12, series: { name: 'Другой цикл' } }, flag: 'otherSeries' },
      { other: { authorId: 17, author: 'Другой автор', seriesId: null, series: null }, flag: 'otherAuthor' },
    ])('требует решения при расхождении $flag и позволяет привязать героя к другой книге', async ({ other, flag }) => {
      catalog({ ...person, books: [{ book: { ...otherBook, ...other } }] });
      const input = withHeroes('Майкл');
      if (other.seriesId === null) delete input.payload.book.series;
      const { token, preview: view } = await preview(input);
      expect(view?.characterMatches).toMatchObject([{ automaticId: null, candidates: [{ [flag]: true }] }]);
      expect((await publishEditorial(10, 4, { ...input, confirmation: { token, duplicates: [] } })).status).toBe('review');
      expect(tx.bookCharacter.deleteMany).not.toHaveBeenCalled();
      const confirmation = { token, duplicates: [], characters: [{ key: 'hero-0', characterId: 42 }] };
      expect((await publishEditorial(10, 4, { ...input, confirmation })).status).toBe('published');
      expect(tx.bookCharacter.deleteMany).toHaveBeenCalledWith({ where: { bookId: 10 } });
      expect(tx.character.create).not.toHaveBeenCalled();
    });

    it('проверяет совпадения заново, не использует устаревшее подтверждение и допускает явный выбор нового героя', async () => {
      const input = withHeroes('Майкл');
      const first = await preview(input);
      catalog(person, { ...person, id: 43 });
      const next = await publishEditorial(10, 4, { ...input, confirmation: { token: first.token, duplicates: [] } });
      if (next.status !== 'review') throw Error('Ожидался повторный выбор');
      expect(next.token).not.toBe(first.token);
      expect(next.preview?.characterMatches).toMatchObject([{ automaticId: null, candidates: [{ id: 42 }, { id: 43 }] }]);
      expect(tx.book.update).not.toHaveBeenCalled();
      const confirmation = { token: next.token, duplicates: [], characters: [{ key: 'hero-0', characterId: null }] };
      expect((await publishEditorial(10, 4, { ...input, confirmation })).status).toBe('published');
      expect(tx.character.create).toHaveBeenCalledOnce();
      expect(tx.bookEditorialPublication.update.mock.calls[0]![0].data.snapshot.characters[0].characterId).toBe(90);
    });

    it('не связывает два разных ключа с одной записью, даже если один совпал по основному имени', async () => {
      catalog({ ...person, aliases: ['Май'] });
      const input = withHeroes('Майкл', 'Май');
      const { token, preview: view } = await preview(input);
      expect(view?.characterMatches).toMatchObject([{ automaticId: null }, { automaticId: null }]);
      const characters = [{ key: 'hero-0', characterId: 42 }, { key: 'hero-1', characterId: 42 }];
      expect((await publishEditorial(10, 4, { ...input, confirmation: { token, duplicates: [], characters } })).status).toBe('review');
      expect(tx.book.update).not.toHaveBeenCalled();
    });

    it('передаёт номер и описание из этого тома для различения тёзок', async () => {
      const input = withHeroes('Иван', 'Майкл', 'Майкл');
      input.payload.characters![0]!.characterId = 17;
      input.payload.characters![2]!.description = 'Его тёзка';
      expect((await preview(input)).preview?.characterMatches).toMatchObject([
        { position: 2, summary: 'Описание в этом томе' }, { position: 3, summary: 'Его тёзка' },
      ]);
    });

    it('не предлагает занятый ID второму герою и не меняет уже выбранную связь', async () => {
      const input = withHeroes('Майк', 'Майкл');
      input.payload.characters![0]!.characterId = 42;
      const { token, preview: view } = await preview(input);
      expect(view?.characterMatches).toEqual([]);
      expect((await publishEditorial(10, 4, { ...input, confirmation: { token, duplicates: [] } })).status).toBe('published');
      expect(tx.bookCharacter.create.mock.calls.map(([arg]) => arg.data.characterId)).toEqual([42, 90]);
    });
  });

  it('для анонимного произведения год, теги и ДНК дают предупреждение; ISBN и рейтинг не нужны', () => {
    const result = checkEditorialPublication(10, reviewed(true));
    expect(result.errors).toEqual([]);
    expect(result.warnings.join(' ')).toMatch(/ДНК/);
    expect(result.warnings.join(' ')).toMatch(/год/i);
    expect(result.warnings.join(' ')).not.toMatch(/ISBN|рейтинг/i);
  });
  it('отклоняет подмену произведения, неполный отчёт, чужой снимок и выход за лимиты полей', () => {
    for (const mutation of [ (d: EditorialPayload) => { d.book.authors = ['Другой']; },
      (d: EditorialPayload) => { d.reviews![0]!.snapshot.focus = ['guide']; },
      (d: EditorialPayload) => { d.reviews![0]!.snapshot.id = '42'; },
      (d: EditorialPayload) => { d.guide = { before: ['1', '2', '3', '4'] }; } ]) {
      const data = reviewed(); mutation(data);
      expect(checkEditorialPublication(10, data).errors.length).toBeGreaterThan(0);
    }
  });
  it('по запросу предпросмотра всегда возвращает финальный экран без записи даже для чистой карточки и с валидным подтверждением', async () => {
    const input = { expectedVersion: 2, payload: reviewed(), preview: true };
    const first = await publishEditorial(10, 4, input);
    expect(first.status).toBe('review');
    if (first.status !== 'review') throw Error('Нет предпросмотра');
    const next = editorialPublishSchema.parse({ ...input, confirmation: { token: first.token, duplicates: [] } });
    expect(await publishEditorial(10, 4, next)).toMatchObject({ status: 'review', current: { rating: null } });
    expect(tx.book.update).not.toHaveBeenCalled();
    expect(tx.bookEditorialPublication.create).not.toHaveBeenCalled();
  });

  it('обновляет итоговый рейтинг только по подтверждённым источникам и не принимает прежнее подтверждение', async () => {
    const payload = reviewed();
    payload.book.ratings = [{ site: 'LiveLib', score: 4, scale: 5, count: 37, ref: 's1', date: '2026-12-01', method: 'visible' }];
    const input = { expectedVersion: 2, payload, preview: true };
    const first = await publishEditorial(10, 4, input);
    expect(first).toMatchObject({ status: 'review', current: { rating: null } });
    if (first.status !== 'review') throw Error('Нет предпросмотра');
    payload.decisions = [{ path: 'book.ratings[0]', action: 'confirmed', comment: ratingIdentity(payload, 0) }];
    const next = await publishEditorial(10, 4, { expectedVersion: 2, payload, confirmation: { token: first.token, duplicates: [] } });
    expect(next).toMatchObject({ status: 'review', current: { rating: { value: 8, votes: 37, platforms: [{ label: 'LiveLib' }] } } });
    expect(tx.book.update).not.toHaveBeenCalled();
    if (next.status !== 'review') throw Error('Нет обновлённой проверки');
    expect(await publishEditorial(10, 4, { expectedVersion: 2, payload, confirmation: { token: next.token, duplicates: [] } })).toMatchObject({ status: 'published' });
    expect(tx.book.update.mock.calls[0]![0].data.externalRatings).toMatchObject([{ platform: 'LiveLib', votes: 37, url: 'https://example.org/work' }]);
  });

  it('считает сводку по публичным данным и отделяет историю от действующих предупреждений', async () => {
    const payload = reviewedFacts();
    payload.alerts = { passport: ['Важно: ранняя версия', 'Справка: источник'], guide: ['Справка: источник'] };
    payload.book.series = { name: 'Цикл', number: 1 };
    const result = await publishEditorial(10, 4, { expectedVersion: 2, payload });
    expect(result).toMatchObject({ status: 'review', preview: {
      facts: 1, quotes: 1, excludedFacts: ['История 2', 'История 3', 'История 4', 'История 5'],
      guide: false, dna: false, insights: 0, characters: 0, relations: 0,
      notices: expect.arrayContaining([{ message: 'Цикл не привязан к каталогу' }]),
    } });
    if (result.status !== 'review') throw Error('Нет проверки');
    expect(JSON.stringify(result.preview)).not.toMatch(/ранняя версия|Справка: источник|После проверки изменились/);
    expect(result.warnings).toContain('Важно: ранняя версия');
  });

  it('не пишет до подтверждения изменившихся сведений, решение привязано к снимку', async () => {
    const payload = reviewed(); payload.book.description = 'Исправленная аннотация';
    const first = await publishEditorial(10, 4, { expectedVersion: 2, payload });
    expect(first.status).toBe('review');
    if (first.status !== 'review') throw Error('Нет замечаний');
    expect(first.warnings.join(' ')).toContain('book.description');
    payload.book.description = 'Ещё правка';
    const retry = await publishEditorial(10, 4, { expectedVersion: 2, payload, confirmation: { token: first.token, duplicates: [] } });
    expect(retry.status).toBe('review');
    expect(tx.book.update).not.toHaveBeenCalled();
    expect(tx.bookEditorialPublication.create).not.toHaveBeenCalled();
  });
  it('одна транзакция для текущей формы, даты первой публикации, истории адресов и связей', async () => {
    const result = await publishEditorial(10, 4, { expectedVersion: 2, payload: reviewed() });
    expect(result).toMatchObject({ status: 'published', bookId: 10, slug: 'rasskaz', version: 3 });
    expect(run).toHaveBeenCalledTimes(1);
    expect(tx.book.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 10 },
      data: expect.objectContaining({ status: 'published', publishedAt: existing.publishedAt, description: 'Обновление', userId: null }) }));
    expect(tx.bookSlugHistory.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { oldSlug: 'old' } }));
    expect(tx.bookEditorialPublication.create).toHaveBeenCalledWith({ data: expect.objectContaining({ publishedById: 4, version: 3 }) });
    expect(tx.bookEditorialDraft.delete).toHaveBeenCalledOnce();
    expect(tx.bookCharacter.deleteMany).toHaveBeenCalledOnce();
  });
  it('останавливает повторную запись и передаёт сбой персонажей транзакции', async () => {
    await expect(publishEditorial(10, 4, { expectedVersion: 1, payload: reviewed() })).rejects.toThrow(/изменилась/);
    expect(tx.book.update).not.toHaveBeenCalled();
    tx.bookCharacter.deleteMany.mockRejectedValueOnce(Error('сбой персонажей'));
    await expect(publishEditorial(10, 4, { expectedVersion: 2, payload: reviewed() })).rejects.toThrow('сбой персонажей');
  });
  it('не переназначает внешнюю оценку при публикации старой книги, если новых сведений нет', () => {
    const data = reviewed();
    data.book.ratings = [{ site: 'LiveLib', score: 4, scale: 5, count: 15 }];
    expect(checkEditorialPublication(10, data).errors).toEqual([]);
  });
  it('не публикует запрещённую ссылку или факт, оставшийся без публичного источника', () => {
    const data = reviewed();
    data.contextChain = [{ title: 'Сведения', text: 'Текст', icon: 'person', sources: [{ title: 'Статья', url: 'https://ru.wikipedia.org/wiki/1' }] }];
    expect(checkEditorialPublication(10, data).errors.join(' ')).toContain('Wikipedia');
  });
  it.each([['movie', /экранизаци/i], ['flag', /достижени/i]] as const)('проверяет лимит %s только среди подтверждённых фактов', (icon, warning) => {
    const data = reviewed();
    data.contextChain = reviewedFacts().contextChain!.slice(0, 2).map(item => ({ ...item, icon }));
    const snapshot = buildReviewSnapshot(10, data, [], 'v1');
    const check = (checked: string[]) => {
      const review = sections.map(section => ({ section, checked: section === 'contextChain' ? checked : [section], issues: [], status: 'verified' }));
      return checkEditorialPublication(10, editorialPayloadSchema.parse({ ...data, reviews: [{ snapshot, report: { id: '10', revision: 'v1', review, alerts: [] } }] }));
    };
    const one = check(['contextChain[1]']);
    expect(one.errors).toEqual([]);
    expect(one.publicChain).toEqual([data.contextChain[1]]);
    const both = check(['contextChain[0]', 'contextChain[1]']);
    expect(both.publicChain).toHaveLength(2);
    expect(both.errors.join(' ')).toMatch(warning);
  });
  it('даже после подтверждения предупреждений публикует только проверенный факт и отдельную цитату, сохраняя все данные редактору', async () => {
    const payload = reviewedFacts();
    const all = structuredClone(payload.contextChain!);
    const first = await publishEditorial(10, 4, { expectedVersion: 2, payload });
    if (first.status !== 'review') throw Error('Нужно предупредить редактора до записи');
    expect(first.warnings.join(' ')).toMatch(/не будут опубликованы.*История 2.*История 3.*История 4.*История 5/i);
    expect(tx.book.update).not.toHaveBeenCalled();
    const result = await publishEditorial(10, 4, { expectedVersion: 2, payload, confirmation: { token: first.token, duplicates: [] } });
    expect(result.status).toBe('published');
    expect(tx.book.update.mock.calls[0]?.[0].data.contextChain).toMatchObject([all[0], all[5]]);
    expect(tx.bookEditorialPublication.create.mock.calls[0]?.[0].data.snapshot.contextChain).toEqual(all);
    expect(payload.contextChain).toEqual(all);
  });
  it('не выпускает новый факт под старой общей отметкой раздела, разрешает публикацию пустой рубрики', async () => {
    const payload = reviewed();
    payload.contextChain = [reviewedFacts().contextChain![0]!];
    payload.reviews![0]!.snapshot = buildReviewSnapshot(10, payload, [], 'v1');
    payload.progress.review = 'processed';
    const first = await publishEditorial(10, 4, { expectedVersion: 2, payload });
    if (first.status !== 'review') throw Error('Отметка всего раздела не подтверждает отдельный факт');
    const result = await publishEditorial(10, 4, { expectedVersion: 2, payload, confirmation: { token: first.token, duplicates: [] } });
    expect(result.status).toBe('published');
    expect(tx.book.update.mock.calls[0]?.[0].data.contextChain).toEqual([]);
    payload.contextChain = [];
    expect(checkEditorialPublication(10, payload)).toMatchObject({ errors: [], needsConfirmation: false });
  });
  it('сверяет точную принятую замену и источники: ручная правка после неё в каталог не попадёт', () => {
    const payload = reviewedFacts();
    const entry = payload.reviews![0]!;
    const report = JSON.parse(JSON.stringify(entry.report));
    const correction = { ...payload.contextChain![2]!, text: 'Вошёл в шорт-лист' };
    report.review[3].issues[1].proposed = correction;
    report.review[3].issues[1].sources = correction.sources;
    entry.report = report;
    entry.decisions![1]!.action = 'accepted';
    payload.contextChain![2] = structuredClone(correction);
    expect(checkEditorialPublication(10, editorialPayloadSchema.parse(payload)).publicChain).toEqual([payload.contextChain![0], correction, payload.contextChain![5]]);
    payload.contextChain![2]!.sources![0]!.url = 'https://example.org/another';
    expect(checkEditorialPublication(10, payload).publicChain).toEqual([payload.contextChain![0], payload.contextChain![5]]);
  });
  it('не публикует отложенный факт даже при отметке checked и статусе suggestion', () => {
    const payload = reviewedFacts();
    const entry = payload.reviews![0]!;
    const report = JSON.parse(JSON.stringify(entry.report));
    report.review[3].issues[0].status = 'suggestion';
    entry.report = report;
    const pending = checkEditorialPublication(10, editorialPayloadSchema.parse(payload));
    expect(pending.publicChain).toEqual([payload.contextChain![0], payload.contextChain![5]]);
    entry.decisions![0]!.action = 'confirmed';
    const accepted = checkEditorialPublication(10, editorialPayloadSchema.parse(payload));
    expect(accepted.publicChain).toEqual([payload.contextChain![0], payload.contextChain![1], payload.contextChain![5]]);
  });
  it('обнаруживает чужой адрес из истории в предпросмотре, не дожидаясь подтверждения', async () => {
    tx.bookSlugHistory.findUnique.mockResolvedValue({ bookId: 99 });
    expect(await publishEditorial(10, 4, { expectedVersion: 2, payload: reviewed(), preview: true }))
      .toMatchObject({ status: 'invalid', errors: [expect.stringContaining('занят')] });
    expect(tx.book.update).not.toHaveBeenCalled();
  });

  it('не запрещает объединение, если адрес из истории принадлежит выбранному дублю', async () => {
    const other = { ...existing, id: 20, status: 'draft', title: 'Рассказ', author: 'Писатель', slug: 'other', editorialDraft: null };
    tx.book.findMany.mockResolvedValue([other]);
    tx.bookSlugHistory.findUnique.mockResolvedValue({ bookId: 20 });
    const input = { expectedVersion: 2, payload: reviewed() };
    const first = await publishEditorial(10, 4, { ...input, preview: true });
    expect(first).toMatchObject({ status: 'review', preview: { slugOwners: [20] } });
    if (first.status !== 'review') throw Error('Нет предпросмотра');
    const confirmation = { token: first.token, duplicates: [{ id: 20, action: 'merge' as const }] };
    expect((await publishEditorial(10, 4, { ...input, confirmation })).status).toBe('published');
  });

  it('отображает каталожный цикл, требует нового подтверждения при переименовании и останавливается при удалении', async () => {
    const payload = reviewed();
    payload.book.series = { id: 21, name: 'Башня', number: 2 };
    const series = { name: 'Тёмная Башня', slug: 'tower', author: { id: 4, name: 'Стивен Кинг' } };
    tx.series.findUnique.mockResolvedValue(series);
    const input = { expectedVersion: 2, payload };
    const first = await publishEditorial(10, 4, { ...input, preview: true });
    expect(first).toMatchObject({ status: 'review', preview: { series } });
    if (first.status !== 'review') throw Error('Нет предпросмотра');
    tx.series.findUnique.mockResolvedValue({ ...series, name: 'Другое название' });
    const confirmation = { token: first.token, duplicates: [] };
    expect(await publishEditorial(10, 4, { ...input, confirmation })).toMatchObject({ status: 'review', preview: { series: { name: 'Другое название' } } });
    tx.series.findUnique.mockResolvedValue(null);
    expect(await publishEditorial(10, 4, { ...input, confirmation })).toMatchObject({ status: 'invalid', errors: [expect.stringContaining('цикл')] });
    expect(tx.book.update).not.toHaveBeenCalled();
  });

  it('не занимает чужой адрес из истории', async () => {
    const payload = reviewed();
    tx.bookSlugHistory.findUnique.mockResolvedValue({ bookId: 99 });
    expect(await publishEditorial(10, 4, { expectedVersion: 2, payload })).toMatchObject({ status: 'invalid', errors: [expect.stringContaining('занят')] });
    expect(tx.bookEditorialPublication.create).not.toHaveBeenCalled();
  });
  it('заменяет временный адрес при первой публикации, сохраняя его в принятом снимке', async () => {
    const payload = reviewed(); payload.book.slug = 'draft-101';
    tx.book.findUnique.mockImplementation(({ where }) => where.id ? { ...existing, slug: 'draft-101', status: 'draft', publishedAt: null } : null);
    expect(await publishEditorial(10, 4, { expectedVersion: 2, payload })).toMatchObject({ status: 'published', slug: 'rasskaz-pisatel' });
    expect(tx.bookEditorialPublication.create.mock.calls[0]?.[0].data.snapshot.book.slug).toBe('rasskaz-pisatel');
  });
  it('не принимает заглушки пустой карточки за название и обложку', () => {
    const payload = reviewed(); payload.book.title = 'Новая книга'; payload.cover.coverImageUrl = '/images/books/default-cover.jpg';
    const errors = checkEditorialPublication(10, payload).errors.join(' ');
    expect(errors).toMatch(/название/);
    expect(errors).toMatch(/обложку/);
  });
  it('объединяет только после выбора, сохраняет комментарии и действующий адрес', async () => {
    const other = { ...existing, id: 20, status: 'draft', title: 'Рассказ', author: 'Писатель', slug: 'other', editorialDraft: null };
    tx.book.findMany.mockResolvedValue([other]);
    const input = { expectedVersion: 2, payload: reviewed() };
    const first = await publishEditorial(10, 4, input);
    if (first.status !== 'review') throw Error('Нет сравнения');
    expect(merge).not.toHaveBeenCalled();
    const confirmation = { token: first.token, duplicates: [{ id: 20, action: 'merge' as const }] };
    const result = await publishEditorial(10, 4, { ...input, confirmation });
    expect(merge).toHaveBeenCalledWith(tx, expect.objectContaining({ books: [expect.objectContaining({ id: 10 }), expect.objectContaining({ id: 20 })] }), expect.objectContaining({ forceCanonId: 10 }));
    expect(tx.bookComment.updateMany).toHaveBeenCalledWith({ where: { bookId: 20 }, data: { bookId: 10 } });
    expect(result).toMatchObject({ status: 'published', bookId: 10, affectedTierListIds: ['t1'] });
  });

  it.each(['published', 'draft'])('дубль %s: сравнение, повторная проверка и решение только по этой паре', async status => {
    const other = { ...existing, id: 20, status, title: 'Рассказ', author: 'Писатель', slug: 'other', editorialDraft: null,
      editorialPublications: status === 'published' ? [{ version: 2 }] : [] };
    tx.book.findMany.mockResolvedValue([other]);
    const input = { expectedVersion: 2, payload: reviewed() };
    const first = await publishEditorial(10, 4, input);
    expect(first).toMatchObject({ status: 'review', duplicates: [{ id: 20, status }] });
    if (first.status !== 'review') throw Error('Нет сравнения');
    const confirmation = { token: first.token, duplicates: [{ id: 20, action: 'different' as const }] };
    tx.book.findMany.mockResolvedValueOnce([{ ...other, description: 'Новая аннотация', updatedAt: new Date() }]);
    expect((await publishEditorial(10, 4, { ...input, confirmation })).status).toBe('review');
    expect(tx.book.update).not.toHaveBeenCalled();
    tx.book.findMany.mockResolvedValueOnce([{ ...other, likesCount: 99, updatedAt: new Date() }]);
    expect((await publishEditorial(10, 4, { ...input, confirmation })).status).toBe('published');
    expect(merge).not.toHaveBeenCalled();
  });

  it('находит совпадение по названию и автору только в сохранённом черновике второй книги', async () => {
    const other = { ...existing, id: 20, title: 'Рабочее название', author: null, slug: 'other',
      editorialDraft: { version: 5, payload: { ...reviewed(), reviews: [], guide: { before: ['Вариант'] } } } };
    tx.$queryRaw.mockResolvedValue([{ id: 20 }]);
    tx.book.findMany.mockResolvedValue([other]);
    const result = await publishEditorial(10, 4, { expectedVersion: 2, payload: reviewed() });
    expect(result).toMatchObject({ status: 'review', duplicates: [{ id: 20, title: 'Рассказ', author: 'Писатель', conflicts: expect.arrayContaining(['guide']) }] });
    expect(tx.book.update).not.toHaveBeenCalled();
  });

  it('перед заменой прежней опубликованной карточки сохраняет гид и персонажей без переноса чужого id отчёта', async () => {
    const origin = { ...existing, status: 'draft', publishedAt: null };
    const old = { ...existing, id: 21, title: 'Рассказ', author: 'Писатель', readingGuide: { short_hook: 'Раньше' },
      coverImageUrl: '/uploads/earlier.jpg', tags: [], slug: 'earlier', editorialDraft: null };
    tx.book.findUnique.mockImplementation(({ where }) => where.id === 10 ? origin : where.id === 21 ? old : null);
    tx.book.findMany.mockResolvedValue([old]);
    tx.bookCharacter.findMany.mockResolvedValue([{ id: 56, characterId: 42, character: { id: 42, books: [], name: 'Герой', aliases: [] },
      role: 'supporting', summary: 'Старый персонаж', relationsFrom: [] }]);
    const input = { expectedVersion: 2, payload: reviewed() };
    const first = await publishEditorial(10, 4, input);
    if (first.status !== 'review') throw Error('Нет сравнения');
    expect(first.duplicates[0]?.conflicts).toEqual(expect.arrayContaining(['guide', 'characters']));
    const confirmation = { token: first.token, duplicates: [{ id: 21, action: 'merge' as const }] };
    expect(await publishEditorial(10, 4, { ...input, confirmation })).toMatchObject({ status: 'published', bookId: 21, slug: 'earlier' });
    expect(tx.bookEditorialPublication.create.mock.calls[0]?.[0].data).toMatchObject({ bookId: 21,
      snapshot: { reviews: [{ snapshot: { id: '21' }, report: { id: '21' } }] },
      replacedDraft: { catalog: { guide: { short_hook: 'Раньше' }, characters: [{ name: 'Герой' }] } } });
  });

  it('публичные признаки в заметках снимка требуют нового подтверждения', () => {
    const data = reviewed(); data.book.alternateTitles = ['Второе название'];
    expect(checkEditorialPublication(10, data)).toMatchObject({ needsConfirmation: true, warnings: expect.arrayContaining([expect.stringContaining('book.alternateTitles')]) });
  });
  it('после повторной сверки только паспорта снимает предупреждение об изменении вариантов', () => {
    const data = reviewed(); data.book.alternateTitles = ['Второе название'];
    const snapshot = buildReviewSnapshot(10, data, ['book'], 'new');
    data.reviews!.push({ snapshot, report: { id: '10', revision: 'new', alerts: [], review: [{ section: 'book', checked: ['book'], issues: [], status: 'verified' }] } });
    expect(checkEditorialPublication(10, data).needsConfirmation).toBe(false);
  });
});

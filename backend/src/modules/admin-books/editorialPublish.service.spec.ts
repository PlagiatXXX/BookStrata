import { describe, expect, it, vi, beforeEach } from 'vitest';
import { sections, steps } from '../../shared/editorial/types.js';
import { buildReviewSnapshot } from '../../shared/editorial/reviewSnapshot.js';
import { editorialPayloadSchema, type EditorialPayload } from './editorialDraft.schema.js';
import { checkEditorialPublication } from '../books/bookPublish.service.js';
import { publishEditorial } from './editorialPublish.service.js';

const { tx, run, merge } = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(), book: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
    bookSlugHistory: { findUnique: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
    bookEditorialDraft: { delete: vi.fn() }, bookEditorialPublication: { create: vi.fn() },
    bookAuthor: { deleteMany: vi.fn(), createMany: vi.fn() }, bookCharacter: { deleteMany: vi.fn(), create: vi.fn(), findMany: vi.fn() },
    bookCharacterRelation: { createMany: vi.fn() }, character: { findUniqueOrThrow: vi.fn() },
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

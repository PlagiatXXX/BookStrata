import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { prisma } from '../../lib/prisma.js';
import { editorialPayloadSchema, type EditorialPayload } from '../../modules/admin-books/editorialDraft.schema.js';
import { getEditorialDraft, saveEditorialDraft } from '../../modules/admin-books/editorialDraft.service.js';
import { publishEditorial } from '../../modules/admin-books/editorialPublish.service.js';
import { listBooks, unpublishBookById } from '../../modules/admin-books/admin-books.service.js';
import { buildReviewSnapshot } from '../../shared/editorial/reviewSnapshot.js';
import { sections, steps } from '../../shared/editorial/types.js';

const run = randomUUID();
const bookIds: number[] = [];
const userIds: number[] = [];
const firstPublished = new Date('2024-01-15T12:00:00Z');
let editor: number;
let reader: number;

beforeAll(async () => {
  const [db] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  if (!db?.name.endsWith('_test')) throw new Error('Нужна отдельная тестовая БД с суффиксом _test');
  for (const name of ['editor', 'reader']) {
    const username = `${name}-${run}`;
    const user = await prisma.user.create({ data: { username, email: `${username}@example.org`, passwordHash: 'unused' } });
    userIds.push(user.id);
  }
  editor = userIds[0]!;
  reader = userIds[1]!;
});

afterAll(async () => {
  // Публикации защищены от каскадного удаления. Убираем только данные этого запуска.
  try {
    if (userIds.length) {
      const where = { bookId: { in: bookIds } };
      await prisma.$transaction([
        prisma.bookEditorialDraft.deleteMany({ where }),
        prisma.bookEditorialPublication.deleteMany({ where }),
        prisma.book.deleteMany({ where: { id: { in: bookIds } } }),
        prisma.character.deleteMany({ where: { name: { endsWith: run } } }),
        prisma.user.deleteMany({ where: { id: { in: userIds } } }),
      ]);
    }
  } finally {
    await prisma.$disconnect();
  }
});

async function createBook(published = false) {
  const slug = `book-${run}-${bookIds.length}`;
  const row = await prisma.book.create({ data: {
    title: `Рассказ ${slug}`, author: 'Автор', slug, coverImageUrl: '/uploads/old.jpg',
    status: published ? 'published' : 'draft',
    ...(published && { publishedAt: firstPublished, readingGuide: { short_hook: 'Прежний гид' } }),
  } });
  bookIds.push(row.id);
  return { id: row.id, title: row.title, slug };
}

function reviewed(id: number, title: string, slug: string, characters?: EditorialPayload['characters']) {
  const data = editorialPayloadSchema.parse({
    schemaVersion: 1, progress: Object.fromEntries(steps.map(step => [step, 'pending'])),
    book: { title, slug, authors: ['Автор'], genre: 'Проза', description: 'Новая аннотация' },
    cover: { coverImageUrl: '/uploads/new.jpg', coverPage: 'https://example.org/cover' },
    sources: [{ step: 'passport', id: 's1', title: 'Издатель', url: 'https://example.org/book', date: '2026-12-01',
      status: 'read', scope: 'Аннотация', fields: ['title'], note: 'Проверено' }],
    ...(characters && { characters }),
  });
  const snapshot = buildReviewSnapshot(id, data, [], 'v1');
  const review = sections.map(section => ({ section, checked: [section], issues: [], status: 'verified' }));
  return editorialPayloadSchema.parse({ ...data, reviews: [{ snapshot, report: { id: String(id), revision: 'v1', review, alerts: [] } }] });
}

async function pair(characters?: EditorialPayload['characters']) {
  const main = await createBook(true);
  const source = await createBook();
  const original = await getEditorialDraft(main.id);
  const other = await saveEditorialDraft(main.id, reader, {
    expectedVersion: original.version, payload: { ...original.payload, notes: ['Правка второго редактора'] },
  });
  const payload = reviewed(source.id, main.title, source.slug, characters);
  const saved = await saveEditorialDraft(source.id, editor, {
    expectedVersion: (await getEditorialDraft(source.id)).version, payload,
  });
  const input = { expectedVersion: saved.version, payload };
  const review = await publishEditorial(source.id, editor, input);
  expect(review).toMatchObject({ status: 'review', duplicates: [{ id: main.id, hasDraft: true, canSeparate: true }] });
  if (review.status !== 'review') throw new Error('Ожидалось сравнение дублей');
  const confirm = (action: 'merge' | 'different') => publishEditorial(source.id, editor, {
    ...input, confirmation: { token: review.token, duplicates: [{ id: main.id, action }] },
  });
  return { main, source, other, saved, confirm };
}

// Нужны три соединения: одно удерживает строку, два ждут её в заданном порядке.
// Так второй запрос уже начался, когда первый получает право записи.
async function concurrentWrites(bookId: number, first: () => Promise<unknown>, second: () => Promise<unknown>) {
  const pending: Promise<unknown>[] = [];
  try {
    await prisma.$transaction(async tx => {
      const [lock] = await tx.$queryRaw<{ pid: number }[]>`
        SELECT pg_backend_pid() AS pid FROM "Book" WHERE id = ${bookId} FOR UPDATE`;
      if (!lock) throw new Error('Не удалось заблокировать тестовую книгу');
      let blocker = lock.pid;
      for (const write of [first, second]) {
        const operation = write();
        let earlyError: unknown;
        void operation.catch(error => { earlyError = error; });
        pending.push(operation);
        const waiter = await vi.waitUntil(async () => {
          if (earlyError) throw earlyError;
          const [row] = await tx.$queryRaw<{ pid: number }[]>`
            SELECT pid FROM pg_locks WHERE NOT granted AND ${blocker}::int = ANY(pg_blocking_pids(pid))`;
          return row;
        }, { interval: 10, timeout: 2000 });
        blocker = waiter.pid;
      }
    });
  } catch (error) {
    await Promise.allSettled(pending);
    throw error;
  }
  return Promise.allSettled(pending);
}

describe('Редакционная публикация на PostgreSQL', () => {
  it('после отключения не снимает с публикации книгу с черновиком или редакцией', async () => {
    const book = await createBook(true);
    const current = await getEditorialDraft(book.id);
    const payload = reviewed(book.id, book.title, book.slug);
    const draft = await saveEditorialDraft(book.id, editor, { expectedVersion: current.version, payload });
    await expect(unpublishBookById(book.id, false)).rejects.toMatchObject({ statusCode: 409 });
    expect(await getEditorialDraft(book.id)).toEqual(draft);
    expect(await publishEditorial(book.id, editor, { expectedVersion: draft.version, payload })).toMatchObject({ status: 'published' });
    await expect(unpublishBookById(book.id, false)).rejects.toMatchObject({ statusCode: 409 });
    expect(await prisma.book.findUnique({ where: { id: book.id } })).toMatchObject({ status: 'published', publishedAt: firstPublished });
    expect(await unpublishBookById(book.id, true)).toMatchObject({ status: 'draft', publishedAt: firstPublished });
  });

  it('находит новую книгу по сохранённому названию и автору черновика без выдачи его служебных полей', async () => {
    const book = await createBook();
    const current = await getEditorialDraft(book.id);
    const title = `Ёжик ${run}`, author = `Лётчик ${run}`;
    await saveEditorialDraft(book.id, editor, { expectedVersion: current.version,
      payload: { ...current.payload, book: { title, authors: [author] }, notes: ['Внутренняя пометка'] },
    });
    for (const q of [`ежик ${run}`, `летчик ${run}`, book.title]) {
      const result = await listBooks({ q });
      expect(result).toMatchObject({ total: 1, items: [{ id: book.id, title: book.title, editorialProtected: true, draftTitle: title }] });
      expect(JSON.stringify(result)).not.toContain('Внутренняя пометка');
    }
    const row = (await listBooks({ limit: 200 })).items.find(b => b.id === book.id);
    expect(row).toMatchObject({ editorialProtected: true, draftTitle: title });
  });

  it('публикует текущую форму, сохраняет первую дату, историю адресов и обе редакции', async () => {
    const book = await createBook();
    const initial = await getEditorialDraft(book.id);
    const payload = reviewed(book.id, book.title, book.slug);
    const draft = await saveEditorialDraft(book.id, editor, {
      expectedVersion: initial.version, payload: { ...payload, notes: ['До правок'] },
    });
    const input = { expectedVersion: draft.version, payload: { ...payload, notes: ['После правок'] } };
    expect(await publishEditorial(book.id, editor, input)).toMatchObject({ status: 'published', bookId: book.id, version: 2 });
    const where = { id: book.id };
    const first = await prisma.book.findUniqueOrThrow({ where });
    expect(first.publishedAt).toBeInstanceOf(Date);
    expect(await getEditorialDraft(book.id)).toMatchObject({ source: 'publication', version: 2, payload: { notes: ['После правок'] } });
    await expect(publishEditorial(book.id, editor, input)).rejects.toMatchObject({ statusCode: 409 });

    const title = `Новое название ${run}`;
    const update = reviewed(book.id, title, `new-${book.slug}`);
    expect(await publishEditorial(book.id, editor, { expectedVersion: 2, payload: update }))
      .toMatchObject({ status: 'published', bookId: book.id, version: 3 });
    expect(await prisma.book.findUniqueOrThrow({ where, include: {
      editorialDraft: true, editorialPublications: { orderBy: { version: 'asc' } }, slugHistory: true,
    } })).toMatchObject({ publishedAt: first.publishedAt, title, searchTitles: [book.title],
      editorialDraft: null, slugHistory: [{ oldSlug: book.slug }],
      editorialPublications: [{ version: 2, snapshot: { book: { title: book.title } } }, { version: 3, snapshot: { book: { title } } }],
    });
  });

  it.each([
    ['save', 'publish'], ['publish', 'save'], ['save', 'save'], ['publish', 'publish'],
  ] as const)('из одной исходной версии записывает только первую операцию: %s → %s', async (first, second) => {
    const book = await createBook();
    const expectedVersion = (await getEditorialDraft(book.id)).version;
    const payload = reviewed(book.id, book.title, book.slug);
    const write = (action: 'save' | 'publish', note: string) => () => {
      const input = { expectedVersion, payload: { ...payload, notes: [note] } };
      return action === 'save' ? saveEditorialDraft(book.id, reader, input) : publishEditorial(book.id, editor, input);
    };
    const results = await concurrentWrites(book.id, write(first, 'Первая вкладка'), write(second, 'Вторая вкладка'));
    expect(results[0]).toMatchObject({ status: 'fulfilled', value: { version: 1 } });
    expect(results[1]).toMatchObject({ status: 'rejected', reason: { statusCode: 409, details: { currentVersion: 1 } } });
    const where = { bookId: book.id };
    expect(await prisma.bookEditorialDraft.count({ where })).toBe(first === 'save' ? 1 : 0);
    expect(await prisma.bookEditorialPublication.count({ where })).toBe(first === 'publish' ? 1 : 0);
    expect(await getEditorialDraft(book.id)).toMatchObject({
      version: 1, source: first === 'save' ? 'draft' : 'publication', payload: { notes: ['Первая вкладка'] },
    });
  });

  it('сравнение не меняет черновики, после чужой правки требуется новое подтверждение', async () => {
    const { main, source, other, saved, confirm } = await pair();
    expect(await getEditorialDraft(source.id)).toEqual(saved);
    expect(await getEditorialDraft(main.id)).toEqual(other);
    const changed = await saveEditorialDraft(main.id, reader, {
      expectedVersion: other.version, payload: { ...other.payload, notes: ['Новая правка'] },
    });
    expect(await confirm('merge')).toMatchObject({ status: 'review', duplicates: [{ id: main.id }] });
    expect(await getEditorialDraft(main.id)).toEqual(changed);
    expect(await getEditorialDraft(source.id)).toEqual(saved);
    expect(await prisma.bookEditorialPublication.count({ where: { bookId: { in: [main.id, source.id] } } })).toBe(0);
  });

  it('находит совпадение только внутри чужого черновика с учётом регистра, пробелов и ё', async () => {
    const source = await createBook();
    const other = await createBook();
    await prisma.book.update({ where: { id: other.id }, data: { author: null } });
    const title = `Ёж   в тумане ${run}`;
    const draft = await getEditorialDraft(other.id);
    const saved = await saveEditorialDraft(other.id, reader, {
      expectedVersion: draft.version, payload: { ...draft.payload, book: { title, authors: ['Автор'] } },
    });
    const payload = reviewed(source.id, `еж в тумане ${run}`, source.slug);
    expect(await publishEditorial(source.id, editor, { expectedVersion: (await getEditorialDraft(source.id)).version, payload }))
      .toMatchObject({ status: 'review', duplicates: [{ id: other.id, status: 'draft', title, hasDraft: true }] });
    expect(await getEditorialDraft(other.id)).toEqual(saved);
    expect((await getEditorialDraft(source.id)).source).toBe('catalog');
  });

  it('по решению «Разные произведения» публикует отдельно и оставляет чужой черновик', async () => {
    const { main, source, other, confirm } = await pair();
    expect(await confirm('different')).toMatchObject({ status: 'published', bookId: source.id, slug: source.slug });
    expect(await getEditorialDraft(main.id)).toEqual(other);
    expect(await prisma.book.count({ where: { id: { in: [main.id, source.id] }, mergedIntoId: null, status: 'published' } })).toBe(2);
  });

  it('откатывает объединение, связи и оба черновика, если второй персонаж удалён из каталога', async () => {
    const person = await prisma.character.create({ data: { name: `Друг ${run}`, slug: `friend-${run}` } });
    const sources = [{ title: 'Текст', url: 'https://example.org/text', scope: 'Персонажи' }];
    const { main, source, saved, other, confirm } = await pair([
      { key: 'hero', name: `Герой ${run}`, role: 'main', description: 'Рассказчик', sources },
      { key: 'friend', name: person.name, characterId: person.id, role: 'supporting', description: 'Друг героя', sources },
    ]);
    const comment = await prisma.bookComment.create({ data: { bookId: source.id, userId: reader, content: 'Комментарий' } });
    await prisma.character.delete({ where: { id: person.id } });
    // PostgreSQL не откатывает последовательности. Проверяем, что до сбоя
    // успела записаться связь первого персонажа, а не сработала ранняя проверка.
    const lastCharacterLink = async () => {
      const [row] = await prisma.$queryRaw<{ lastId: bigint }[]>`
        SELECT COALESCE(pg_sequence_last_value(pg_get_serial_sequence('book_characters', 'id')::regclass), 0) AS "lastId"`;
      return row!.lastId;
    };
    const before = await lastCharacterLink();
    await expect(confirm('merge')).rejects.toMatchObject({ statusCode: 409, message: expect.stringMatching(/привязка к каталогу/i) });
    expect(await lastCharacterLink()).toBeGreaterThan(before);
    expect(await getEditorialDraft(main.id)).toEqual(other);
    expect(await getEditorialDraft(source.id)).toEqual(saved);
    expect(await prisma.book.findUniqueOrThrow({ where: { id: main.id }, include: { editorialPublications: true, slugHistory: true } }))
      .toMatchObject({ editorialPublications: [], slugHistory: [], readingGuide: { short_hook: 'Прежний гид' }, description: null });
    expect(await prisma.book.findUniqueOrThrow({ where: { id: source.id } })).toMatchObject({ mergedIntoId: null, slug: source.slug, status: 'draft' });
    expect(await prisma.bookComment.findUniqueOrThrow({ where: { id: comment.id } })).toEqual(comment);
    expect(await prisma.character.count({ where: { name: `Герой ${run}` } })).toBe(0);
  });

  it('объединяет с опубликованной книгой, сохраняя материалы, обсуждение, оценки, чтение и позицию', async () => {
    const { main, source, other, saved, confirm } = await pair();
    const from = { bookId: source.id, userId: reader }, to = { bookId: main.id, userId: reader };
    const parent = await prisma.bookComment.create({ data: { ...from, content: 'Вопрос' } });
    await prisma.bookComment.create({ data: { ...from, parentId: parent.id, content: 'Ответ' } });
    await prisma.bookLike.createMany({ data: [from, to, { ...from, userId: editor }] });
    await prisma.bookReadingVote.create({ data: { ...from, bucket: 'read', sourceKey: `u:${reader}` } });
    await prisma.bookRating.create({ data: { ...to, ratings: { plot: 6 }, createdAt: firstPublished } });
    await prisma.bookRating.create({ data: { ...from, ratings: { plot: 9 }, createdAt: new Date('2025-01-01') } });
    await prisma.bookStatus.createMany({ data: [{ ...to, status: 'want_to_read' }, { ...from, status: 'read' }] });
    await prisma.bookReadingSession.createMany({ data: [
      { ...to, clientId: 's1', currentPage: 20 }, { ...from, clientId: 's1', currentPage: 100 },
    ] });
    const list = await prisma.tierList.create({ data: { userId: reader, title: 'Мои рассказы' } });
    const tier = await prisma.tier.create({ data: { tierListId: list.id, rank: 1, title: 'A' } });
    await prisma.bookPlacement.create({ data: { bookId: source.id, tierListId: list.id, tierId: tier.id, rank: 3, thoughts: 'Заметка' } });

    expect(await confirm('merge')).toMatchObject({ status: 'published', bookId: main.id, slug: main.slug, version: 2, affectedTierListIds: [list.id] });
    expect(await prisma.book.findUniqueOrThrow({ where: { id: main.id } })).toMatchObject({
      status: 'published', publishedAt: firstPublished, description: 'Новая аннотация', likesCount: 2,
    });
    expect(await prisma.book.findUniqueOrThrow({ where: { id: source.id }, include: { editorialDraft: true } }))
      .toMatchObject({ mergedIntoId: main.id, slug: null, editorialDraft: { payload: saved.payload } });
    expect(await prisma.bookSlugHistory.findUnique({ where: { oldSlug: source.slug } })).toMatchObject({ bookId: main.id });
    expect(await getEditorialDraft(main.id)).toMatchObject({ source: 'publication', version: 2,
      payload: { reviews: [{ snapshot: { id: String(main.id) }, report: { id: String(main.id) } }] },
    });
    expect(await prisma.bookEditorialPublication.findMany({ where: { bookId: main.id } })).toMatchObject([{
      replacedDraft: { draft: { payload: JSON.parse(JSON.stringify(other.payload)) }, catalog: { guide: { short_hook: 'Прежний гид' } } },
    }]);
    expect(await prisma.bookComment.findMany({ where: to, orderBy: { id: 'asc' } })).toMatchObject([
      { id: parent.id, content: 'Вопрос' }, { parentId: parent.id, content: 'Ответ' },
    ]);
    expect(await prisma.bookLike.count({ where: { bookId: main.id } })).toBe(2);
    expect(await prisma.bookReadingVote.findMany({ where: to })).toMatchObject([{ bucket: 'read' }]);
    expect(await prisma.bookRating.findMany({ where: to })).toMatchObject([{ ratings: { plot: 9 } }]);
    expect(await prisma.bookStatus.findMany({ where: to })).toMatchObject([{ status: 'read' }]);
    expect(await prisma.bookReadingSession.findMany({ where: to, orderBy: { currentPage: 'asc' } })).toMatchObject([
      { currentPage: 20, clientId: 's1' }, { currentPage: 100, clientId: null },
    ]);
    expect(await prisma.bookPlacement.findMany({ where: { tierListId: list.id } }))
      .toMatchObject([{ bookId: main.id, tierId: tier.id, rank: 3, thoughts: 'Заметка' }]);
  });
});

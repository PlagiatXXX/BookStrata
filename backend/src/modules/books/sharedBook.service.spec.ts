import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';
import { resolveSharedBook } from './sharedBook.service.js';

const local = { title: 'Предавшая королева', author: 'Даниэль Л. Дженсен', authorId: 1389, coverImageUrl: '/1.jpg' };
const google = { ...local, source: 'google_books' as const, externalId: 'ghi4EAAAQBAJ' };

function fixture() {
  const rows: Array<Prisma.BookUncheckedCreateInput & { id: number }> = [];
  const matches = new Map<number, { source: string; externalId: string }>();
  const db = {
    bookEditionMatch: {
      findUnique: async ({ where }: { where: { bookId: number } }) => matches.get(where.bookId) ?? null,
      findFirst: async ({ where }: { where: { source: string; externalId: string } }) => {
        for (const [bookId, match] of matches) {
          if (match.source === where.source && match.externalId === where.externalId) return { bookId };
        }
        return null;
      },
      upsert: vi.fn(async ({ where, create }) => {
        if (!matches.has(where.bookId)) matches.set(where.bookId, create);
        return matches.get(where.bookId);
      }),
    },
    $queryRaw: vi.fn(async (_sql: TemplateStringsArray, ..._args: unknown[]) => []),
    bookSlugHistory: { findUnique: async () => null },
    book: {
      findUnique: async () => null,
      findFirst: vi.fn(async ({ where }) => rows.find(b =>
        b.source === where.source && b.externalId === where.externalId && !b.mergedIntoId) ?? null),
      findMany: vi.fn(async ({ where }) => rows.filter(b =>
        b.authorId === where.authorId && b.status === where.status && !b.mergedIntoId)),
      create: vi.fn(async ({ data }) => {
        const row = { ...data, id: 3394 + rows.length };
        rows.push(row);
        return row;
      }),
      updateMany: vi.fn(async ({ where, data }) => {
        const row = rows.find(b => b.id === where.id);
        if (row) Object.assign(row, data);
        return { count: row ? 1 : 0 };
      }),
    },
  };
  return { tx: db as unknown as Prisma.TransactionClient, db, rows };
}

describe('единая запись на издание', () => {
  it('не предлагает объединение при уже привязанном другом издании', async () => {
    const { tx, rows } = fixture();
    rows.push({ ...local, id: 7, status: 'published' });
    await resolveSharedBook(tx, 1, google);
    const confirmMatch = vi.fn(() => true);
    await resolveSharedBook(tx, 1, { ...google, externalId: 'other', confirmMatch });
    expect(confirmMatch).not.toHaveBeenCalled();
  });
  it('решение о разных книгах не привязывает внешний ID к одноимённой книге', async () => {
    const { tx, rows, db } = fixture();
    rows.push({ ...local, id: 7, status: 'published' });
    const confirmMatch = vi.fn(() => false);
    const separate = await resolveSharedBook(tx, 1, { ...google, confirmMatch });
    expect(separate.id).not.toBe(7);
    expect(db.bookEditionMatch.upsert).not.toHaveBeenCalled();
    expect((await resolveSharedBook(tx, 1, { ...google, confirmMatch })).id).toBe(separate.id);
    expect(confirmMatch).toHaveBeenCalledTimes(1);
  });
  it.each([[google, local], [local, google]])('полка и тир-лист разных читателей в любом порядке (%#)', async (first, second) => {
    const { tx, rows, db } = fixture();
    const a = await resolveSharedBook(tx, 94, first);
    const b = await resolveSharedBook(tx, 105, { ...second, coverImageUrl: '/personal.jpg' });
    expect(a.id).toBe(b.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ userId: null, createdById: 94, status: 'draft', slug: expect.any(String),
      source: 'google_books', externalId: 'ghi4EAAAQBAJ', coverImageUrl: '/1.jpg' });
    expect(db.$queryRaw.mock.calls[0]?.[0]?.join('')).toContain('pg_advisory_xact_lock');
  });

  it('не объединяет разные внешние ID и тёзок разных авторов', async () => {
    const { tx, rows } = fixture();
    await resolveSharedBook(tx, 94, google);
    await resolveSharedBook(tx, 105, { ...google, externalId: 'другое издание' });
    await resolveSharedBook(tx, 105, { ...local, authorId: 42, author: 'Другой автор' });
    expect(rows).toHaveLength(3);
  });

  it('использует совпавший внешний ID даже при отсутствии автора, исключает архив', async () => {
    const { tx, db, rows } = fixture();
    await resolveSharedBook(tx, 94, google);
    const again = await resolveSharedBook(tx, 105, { ...google, author: null, authorId: null });
    expect(again.id).toBe(3394);
    expect(db.book.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ mergedIntoId: null }) }));
    expect(rows).toHaveLength(1);
  });

  it('не меняет данные опубликованной книги при совпадении по названию и автору', async () => {
    const { tx, db, rows } = fixture();
    rows.push({ ...local, id: 7, status: 'published' });
    expect((await resolveSharedBook(tx, 105, google)).id).toBe(7);
    expect(db.book.updateMany).not.toHaveBeenCalled();
    expect(db.book.create).not.toHaveBeenCalled();
  });

  it('не использует опубликованную запись без ID как общее совпадение для разных изданий', async () => {
    const { tx, rows } = fixture();
    rows.push({ ...local, id: 7, status: 'published' });
    const first = await resolveSharedBook(tx, 94, google);
    const other = await resolveSharedBook(tx, 105, { ...google, externalId: 'another' });
    expect(first.id).toBe(7);
    expect(other.id).not.toBe(first.id);
    expect((await resolveSharedBook(tx, 105, google)).id).toBe(7);
    expect(rows[0]).toEqual({ ...local, id: 7, status: 'published' });
  });

  it('не подбирает книгу только по названию без автора или внешнего ID', async () => {
    const { tx, rows } = fixture();
    rows.push({ ...local, id: 7, status: 'published' });
    expect((await resolveSharedBook(tx, 105, { title: local.title })).id).not.toBe(7);
  });

  it('различает известные годы издания при поиске по названию', async () => {
    const { tx, rows } = fixture();
    await resolveSharedBook(tx, 94, { ...local, publishedYear: 2005 });
    await resolveSharedBook(tx, 105, { ...google, publishedYear: 2024 });
    expect(rows).toHaveLength(2);
  });

  it('пропускает архив даже при точном совпадении ID и автора', async () => {
    const { tx, rows } = fixture();
    rows.push({ ...google, id: 7, status: 'draft', mergedIntoId: 8 });
    expect((await resolveSharedBook(tx, 105, google)).id).not.toBe(7);
  });
});

it('удаление пользователя не каскадирует на книги и не стирает чужие размещения', () => {
  const book = Prisma.dmmf.datamodel.models.find(model => model.name === 'Book')!;
  const userRelations = book.fields.filter(field => field.type === 'User');
  expect(userRelations.map(field => field.name).sort()).toEqual(['createdBy', 'user']);
  for (const relation of userRelations) expect(relation.relationOnDelete).toBe('SetNull');
});

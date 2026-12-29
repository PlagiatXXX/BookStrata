import type { Prisma, RegistryImport as ImportRow } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import type { Decision, RegistryFilters, RegistryImport, RegistryMatchPage, RegistrySummary } from '../../shared/minjust.js';
import { parseRegistryCsv } from './registryCsv.js';
import { buildRegistryIndex } from './registryMatcher.js';
import { diffRegistry, reconcileMatches } from './registrySync.js';

type Tx = Prisma.TransactionClient;
const BATCH = 500;
const bookSelect = { id: true, title: true, author: true, mergedIntoId: true } as const;
const currentBook = { registryPending: null, mergedIntoId: null };
export class RegistryConflictError extends Error {}

// Одна транзакционная блокировка для всех экземпляров API. Запись книги
// не берёт её: PostgreSQL ставит задачу в транзакции самой книги.
async function tryLock(tx: Tx) {
  const rows = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_xact_lock(761291, 1) AS locked`;
  return rows[0]?.locked;
}

async function getRecords(tx: Tx) {
  const rows = await tx.registryRecord.findMany();
  return new Map(rows.map(r => [r.number, r.material]));
}

async function checkBatch(tx: Tx, books: Prisma.BookGetPayload<{ select: typeof bookSelect }>[], find: ReturnType<typeof buildRegistryIndex>) {
  if (!books.length) return 0;
  const previous = await tx.registryMatch.findMany({
    where: { bookId: { in: books.map(b => b.id) } },
    select: { id: true, bookId: true, number: true, fingerprint: true },
  });
  const { remove, insert } = reconcileMatches(books, previous, find);
  if (remove.length) await tx.registryMatch.deleteMany({ where: { id: { in: remove } } });
  if (insert.length) await tx.registryMatch.createMany({ data: insert });
  return insert.length;
}

function toImport(row: ImportRow): RegistryImport {
  return { ...row, importedAt: row.importedAt.toISOString() };
}

export async function importRegistry(buffer: Buffer): Promise<RegistryImport> {
  const records = parseRegistryCsv(buffer);
  const find = buildRegistryIndex(records);
  return prisma.$transaction(async tx => {
    if (!await tryLock(tx)) throw new RegistryConflictError('Уже идёт сверка. Повторите загрузку чуть позже.');
    const { remove, insert, added, changed, removed } = diffRegistry(await getRecords(tx), records);
    // Забираем только задачи, видимые ДО чтения книг. Правки, пришедшие
    // во время сверки, останутся в очереди; при rollback вернутся и старые.
    await tx.registryPending.deleteMany();
    if (remove.length) await tx.registryRecord.deleteMany({ where: { number: { in: remove } } });
    if (insert.length) await tx.registryRecord.createMany({ data: insert });
    let checked = 0;
    let newMatches = 0;
    let lastId: number | undefined;
    for (;;) {
      const books = await tx.book.findMany({
        select: bookSelect, orderBy: { id: 'asc' }, take: BATCH,
        where: lastId === undefined ? {} : { id: { gt: lastId } },
      });
      checked += books.filter(book => book.mergedIntoId === null).length;
      newMatches += await checkBatch(tx, books, find);
      if (books.length < BATCH) break;
      lastId = books.at(-1)!.id;
    }
    const report = await tx.registryImport.create({
      data: { active: records.size, added, changed, removed, checked, newMatches },
    });
    const excess = await tx.registryImport.findMany({ orderBy: { id: 'desc' }, skip: 10, select: { id: true } });
    if (excess.length) await tx.registryImport.deleteMany({ where: { id: { in: excess.map(row => row.id) } } });
    return toImport(report);
  }, { timeout: 60_000 });
}

export async function syncPendingBooks() {
  await prisma.$transaction(async tx => {
    if (!await tryLock(tx)) return;
    const pending = await tx.registryPending.findMany({ take: BATCH, orderBy: { bookId: 'asc' } });
    if (!pending.length) return;
    const ids = pending.map(row => row.bookId);
    await tx.registryPending.deleteMany({ where: { bookId: { in: ids } } });
    const records = await getRecords(tx);
    if (!records.size) return; // Первый импорт всё равно проверит все книги.
    const books = await tx.book.findMany({ where: { id: { in: ids } }, select: bookSelect });
    await checkBatch(tx, books, buildRegistryIndex(records));
  }, { timeout: 15_000 });
}

export async function decideRegistryMatch(id: number, decision: Decision, version: number) {
  await prisma.$transaction(async tx => {
    if (!await tryLock(tx)) throw new RegistryConflictError('Идёт сверка. Повторите действие после обновления.');
    const { count } = await tx.registryMatch.updateMany({
      where: { id, version, book: currentBook }, data: { decision, version: { increment: 1 } },
    });
    if (!count) throw new RegistryConflictError('Данные изменились. Проверьте совпадение заново.');
  });
}

export async function getRegistrySummary(): Promise<RegistrySummary> {
  return prisma.$transaction(async tx => {
    const history = await tx.registryImport.findMany({ orderBy: { id: 'desc' }, take: 10 });
    const flags = await tx.registryMatch.findMany({
      where: { book: currentBook, OR: [{ decision: 'pending', confidence: 'high' }, { decision: 'confirmed' }] },
      select: { bookId: true, decision: true },
    });
    return {
      history: history.map(toImport), pendingHigh: flags.filter(m => m.decision === 'pending').length,
      flaggedBookIds: [...new Set(flags.map(m => m.bookId))],
    };
  }, { isolationLevel: 'RepeatableRead' });
}

export async function listRegistryMatches({ offset, limit, confidence, decision }: RegistryFilters): Promise<RegistryMatchPage> {
  return prisma.$transaction(async tx => {
    const where = { book: currentBook, confidence, decision };
    const total = await tx.registryMatch.count({ where });
    const rows = await tx.registryMatch.findMany({
      where, skip: offset, take: limit, orderBy: [{ confidence: 'asc' }, { id: 'desc' }],
      select: {
        id: true, number: true, reason: true, confidence: true, decision: true, version: true,
        record: { select: { material: true } },
        book: { select: { id: true, title: true, author: true, status: true, coverImageUrl: true,
          _count: { select: { statuses: true, placements: true } } } },
      },
    });
    const items = rows.map(({ record, book: { _count, ...book }, ...pair }) => ({
      ...pair, material: record.material, book: { ...book, shelves: _count.statuses, tierLists: _count.placements },
    }));
    return { total, items };
  }, { isolationLevel: 'RepeatableRead' });
}

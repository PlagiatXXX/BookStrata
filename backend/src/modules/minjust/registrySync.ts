import { createHash } from 'node:crypto';
import type { Book, Prisma, RegistryMatch } from '@prisma/client';
import type { buildRegistryIndex } from './registryMatcher.js';
import { RegistryInputError } from './registryCsv.js';

type Records = ReadonlyMap<number, string>;
type BookInfo = Pick<Book, 'id' | 'title' | 'author' | 'mergedIntoId'>;
type PreviousMatch = Pick<RegistryMatch, 'id' | 'bookId' | 'number' | 'fingerprint'>;

// У выгрузки нет завершающей контрольной строки. В декабре 2026 было 5285
// действующих записей; резкое уменьшение или замена списка требует проверки.
const MIN_ACTIVE_RECORDS = 5000;
const MAX_REPLACED_RATIO = 0.05;

export function diffRegistry(previous: Records, current: Records) {
  const remove: number[] = [];
  const insert: { number: number; material: string }[] = [];
  let changed = 0;
  for (const [number, material] of previous) {
    if (current.get(number) !== material) remove.push(number);
  }
  if (current.size < MIN_ACTIVE_RECORDS || remove.length > previous.size * MAX_REPLACED_RATIO) {
    throw new RegistryInputError('Выгрузка неполная или слишком сильно отличается от действующей. Проверьте исходный CSV.');
  }
  for (const [number, material] of current) {
    if (previous.get(number) === material) continue;
    if (previous.has(number)) changed++;
    insert.push({ number, material });
  }
  return { added: insert.length - changed, changed, removed: remove.length - changed, remove, insert };
}

export function reconcileMatches(books: BookInfo[], previous: PreviousMatch[], find: ReturnType<typeof buildRegistryIndex>) {
  // Изменённые материалы уже удалены вместе с парами по FK. Для остальных
  // сохраняем решения и ID только если не изменилась и сторона книги.
  const stale = new Map(previous.map(row => [`${row.bookId}:${row.number}`, row]));
  const insert: Prisma.RegistryMatchCreateManyInput[] = [];
  for (const book of books) {
    if (book.mergedIntoId !== null) continue;
    for (const hit of find(book)) {
      const key = `${book.id}:${hit.number}`;
      const fingerprint = createHash('sha256').update(JSON.stringify([book.title, book.author, hit.confidence])).digest('hex');
      if (stale.get(key)?.fingerprint === fingerprint) stale.delete(key);
      else insert.push({ ...hit, bookId: book.id, fingerprint, decision: 'pending' });
    }
  }
  return { remove: [...stale.values()].map(row => row.id), insert };
}

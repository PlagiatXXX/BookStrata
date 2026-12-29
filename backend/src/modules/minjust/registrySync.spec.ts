import { describe, expect, it } from 'vitest';
import { buildRegistryIndex } from './registryMatcher.js';
import { diffRegistry, reconcileMatches } from './registrySync.js';
import { RegistryInputError } from './registryCsv.js';

const book = { id: 5, title: 'Долгая дорога', author: 'Вера Синицына', mergedIntoId: null };
const record = 'Книга В. Синицыной «Долгая дорога»';
const lookup = buildRegistryIndex(new Map([[2, record]]));

describe('замена официальной выгрузки', () => {
  const data = new Map(Array.from({ length: 5200 }, (_, i) => [i + 1, `Запись ${i + 1}`] as const));
  it('отделяет изменение от добавления, исключения и неизменных строк', () => {
    const next = new Map<number, string>(data);
    next.set(1, 'Новая редакция');
    next.set(5300, 'Новый материал');
    next.delete(9);
    expect(diffRegistry(data, next)).toEqual({
      added: 1, changed: 1, removed: 1, remove: [1, 9],
      insert: [{number: 1, material: 'Новая редакция'}, {number: 5300, material: 'Новый материал'}],
    });
    expect(diffRegistry(data, data)).toMatchObject({ remove: [], insert: [] });
  });
  it('отказывается от обрезанного и подменённого набора до записи', () => {
    expect(() => diffRegistry(new Map(), new Map([[1, record]]))).toThrow(RegistryInputError);
    const larger = new Map(Array.from({length: 6000}, (_, i) => [i + 1, `Запись ${i + 1}`] as const));
    expect(() => diffRegistry(larger, data)).toThrow(RegistryInputError);
    expect(() => diffRegistry(data, new Map([...data.keys()].map(n => [n, record])))).toThrow(RegistryInputError);
  });
});

describe('решения по парам книга — запись', () => {
  it('сохраняет ID и решение неизменившейся пары, а для новой книги создаёт отдельную', () => {
    const first = reconcileMatches([book], [], lookup);
    expect(first.insert).toMatchObject([{bookId: 5, number: 2, decision: 'pending', confidence: 'high'}]);
    const old = { ...first.insert[0]!, id: 3, decision: 'dismissed' as const };
    const repeat = reconcileMatches([book, {...book, id: 8}], [old], lookup);
    expect(repeat.remove).toEqual([]);
    expect(repeat.insert).toMatchObject([{bookId: 8, decision: 'pending'}]);
  });
  it('удаляет устаревшие пары и возвращает изменённую пару на проверку с новым ID', () => {
    const [row] = reconcileMatches([book], [], lookup).insert;
    const old = [{...row!, id: 3, decision: 'confirmed' as const}];
    expect(reconcileMatches([{...book, author: 'Мария Лесная'}], old, lookup)).toMatchObject({
      remove: [3], insert: [{decision:'pending', confidence:'medium'}],
    });
    for (const changed of [{...book, mergedIntoId: 6}, {...book, title: 'Зима'}]) {
      expect(reconcileMatches([changed], old, lookup)).toEqual({remove: [3], insert: []});
    }
    expect(reconcileMatches([book], old, buildRegistryIndex(new Map()))).toEqual({remove:[3], insert:[]});
  });
});

import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { useTierList } from "./useTierList";
import { getAtomicSavePayload } from '@/utils/saveDiff';

it('передаёт оба одноимённых издания с годами и внешними ID', () => {
  const { result } = renderHook(() => useTierList({ id: '1', title: 'Лист', books: {}, tiers: {}, tierOrder: [], unrankedBookIds: [], tierIdToTempIdMap: {} }, false));
  act(() => result.current.dispatch({ type: 'ADD_BOOKS', payload: { newBooks: [1998,2015].map(year => ({
    id: `tmp-${year}`, year, source: 'google_books' as const, externalId: `v${year}`, title: 'Избранное', author: 'Автор', coverImageUrl: '',
  })) } }));
  expect(getAtomicSavePayload(result.current.listData).newBooks).toMatchObject([
    { publishedYear: 1998, source: 'google_books', externalId: 'v1998' },
    { publishedYear: 2015, source: 'google_books', externalId: 'v2015' },
  ]);
});

it('после сохранения оставляет только размещение в тире и поля сервера', () => {
  const book = { id: 'a', title: 'Дюна', author: 'Герберт', coverImageUrl: '/a' };
  const { result } = renderHook(() => useTierList({
    id: '1', title: 'Лист', books: { a: book, b: { ...book, id: 'b' } },
    tiers: { t: { id: 't', title: 'S', color: 'red', bookIds: ['b','a'] } },
    tierOrder: ['t'], unrankedBookIds: ['a'], tierIdToTempIdMap: {},
  }, false));
  act(() => result.current.dispatch({ type: 'REPLACE_BOOK_IDS', payload: ['a','b'].map(tempId => ({ tempId, realId: '7', thoughts: 'обе', coverImageUrl: '/b' })) }));
  expect(result.current.listData.tiers.t.bookIds).toEqual(['7']);
  expect(result.current.listData.unrankedBookIds).toEqual([]);
  expect(result.current.listData.books['7']).toMatchObject({ thoughts: 'обе', coverImageUrl: '/b' });
});

it("сохраняет размещение по ID и добавляет другое издание с тем же названием один раз", () => {
  const book = { id: "7", title: "Дюна", author: "Герберт", coverImageUrl: "/own" };
  const other = { ...book, id: "8" };
  const { result } = renderHook(() => useTierList({
    id: "1", title: "Лист", books: { "7": book }, tiers: {}, tierOrder: [], unrankedBookIds: ["7"], tierIdToTempIdMap: {},
  }, false));
  act(() => result.current.dispatch({ type: "ADD_BOOKS", payload: {
    newBooks: [{ ...book, title: "Dune", coverImageUrl: "/other" }, other, other],
  } }));
  expect(result.current.listData.unrankedBookIds).toEqual(["8", "7"]);
  expect(result.current.listData.books["7"]).toEqual(book);
});

import { renderHook, act } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { getInitialData, getYearReviewData } from './_initialData';
import { useDemoStorage } from './hooks/useDemoStorage';

afterEach(() => localStorage.clear());

it('начинает итоги года с пяти пустых уровней', () => {
  const data = getYearReviewData();
  expect(data.title).toBe('Мои книжные итоги 2026');
  expect(data.books).toEqual({});
  expect(data.unrankedBookIds).toEqual([]);
  expect(data.tierOrder.map(id => data.tiers[id].title)).toEqual([
    '🏆 Лучшие книги года', '❤️ Очень понравились', '👍 Хорошие книги',
    '😐 Ожидал большего', '💔 Разочарования года',
  ]);
});

it('при восстановлении и удалении итогов сохраняет обычный черновик и тему', () => {
  const normal = renderHook(() => useDemoStorage()).result;
  const draft = getInitialData('new', 'Мои книги');
  act(() => {
    normal.current.saveDemo(draft);
    normal.current.saveDemoTheme('winter-aurora');
  });
  const year = renderHook(() => useDemoStorage(true)).result;
  expect(year.current.loadDemo()).toBeNull();
  expect(year.current.getDemoTheme()).toBe('winter-frost');
  act(() => year.current.saveDemo(getYearReviewData()));
  const restored = renderHook(() => useDemoStorage(true)).result;
  expect(restored.current.loadDemo()?.title).toBe('Мои книжные итоги 2026');
  act(() => restored.current.clearDemo());
  expect(year.current.loadDemo()).toBeNull();
  expect(normal.current.loadDemo()).toEqual(draft);
  expect(normal.current.getDemoTheme()).toBe('winter-aurora');
});

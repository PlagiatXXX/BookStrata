import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { sileo } from 'sileo';
import { apiTrackEvent } from '@/lib/analyticsApi';
import { useShare } from './useShare';

vi.mock('sileo', () => ({ sileo: { error: vi.fn() } }));
vi.mock('@/lib/analyticsApi', () => ({ apiTrackEvent: vi.fn() }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  Reflect.deleteProperty(document, 'execCommand');
});

it.each(['отказ', 'исключение'])('при сбое обоих способов копирования предлагает скопировать вручную (%s)', async failure => {
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
  document.execCommand = () => {
    if (failure === 'исключение') throw new Error('unsupported');
    return false;
  };
  const { result } = renderHook(useShare);
  await act(() => result.current.copyLink('https://bookstrata.ru/test'));
  expect(result.current.copied).toBe(false);
  expect(document.querySelector('textarea')).toBeNull();
  expect(sileo.error).toHaveBeenCalledWith(expect.objectContaining({ description: expect.stringMatching(/вручную/i) }));
  expect(apiTrackEvent).not.toHaveBeenCalled();
});

it('подтверждает успешное резервное копирование', async () => {
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
  document.execCommand = command => command === 'copy';
  const { result } = renderHook(useShare);
  await act(() => result.current.copyLink('https://bookstrata.ru/test'));
  expect(result.current.copied).toBe(true);
  expect(apiTrackEvent).toHaveBeenCalledWith('share_clicked', { method: 'copy' });
});

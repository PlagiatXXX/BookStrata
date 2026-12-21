/// <reference types="vitest/globals" />

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useTierEditorDrag } from './useTierEditorDrag';
import type { TierListData } from '@/types';
import type { DragEndEvent } from '@dnd-kit/core';

// Мокаем logger (hoisted — чтобы тесты могли проверять вызовы logger.error)
const loggerMock = vi.hoisted(() => ({
  info: vi.fn(),
  error: vi.fn(),
  warn: vi.fn(),
}));

vi.mock('@/lib/logger', () => ({
  createLogger: vi.fn(() => loggerMock),
}));

// Мокаем StorageService
vi.mock('@/lib/storage', () => ({
  StorageService: {
    getString: vi.fn(),
  },
}));

// Мокаем html-to-image
vi.mock('html-to-image', () => ({
  toPng: vi.fn().mockResolvedValue('data:image/png;base64,test'),
}));

// Мокаем sileo
vi.mock('sileo', () => ({
  sileo: {
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  },
}));

// Получаем моки после vi.mock
const mockToPng = vi.mocked(await import('html-to-image')).toPng;

const createMockTierListData = (): TierListData => ({
  id: 'test-list-1',
  title: 'Test List',
  books: {
    'book-1': {
      id: 'book-1',
      title: 'Book 1',
      author: 'Author 1',
      coverImageUrl: 'http://example.com/cover1.jpg',
    },
    'book-2': {
      id: 'book-2',
      title: 'Book 2',
      author: 'Author 2',
      coverImageUrl: 'http://example.com/cover2.jpg',
    },
  },
  tiers: {
    'tier-1': {
      id: 'tier-1',
      title: 'S',
      color: '#FF6B6B',
      bookIds: ['book-1'],
    },
  },
  tierOrder: ['tier-1'],
  unrankedBookIds: ['book-2'],
  tierIdToTempIdMap: {},
});

describe('useTierEditorDrag', () => {
  const mockListData = createMockTierListData();
  const mockSetActiveItem = vi.fn();
  const mockHandleDragEndWithUnsaved = vi.fn();

  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    mockToPng.mockResolvedValue('data:image/png;base64,test');
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    // Размонтирует renderHook после каждого теста (авто-cleanup в сетапе нет)
    cleanup();
  });

  describe('Инициализация', () => {
    it('должен возвращать tierGridRef', () => {
      const { result } = renderHook(() =>
        useTierEditorDrag({
          listData: mockListData,
          setActiveItem: mockSetActiveItem,
          handleDragEndWithUnsaved: mockHandleDragEndWithUnsaved,
        })
      );

      expect(result.current.tierGridRef).toBeDefined();
      expect(result.current.tierGridRef.current).toBeNull();
    });

    it('должен возвращать handleDragStart', () => {
      const { result } = renderHook(() =>
        useTierEditorDrag({
          listData: mockListData,
          setActiveItem: mockSetActiveItem,
          handleDragEndWithUnsaved: mockHandleDragEndWithUnsaved,
        })
      );

      expect(result.current.handleDragStart).toBeDefined();
      expect(typeof result.current.handleDragStart).toBe('function');
    });

    it('должен возвращать handleDragEndAndClear', () => {
      const { result } = renderHook(() =>
        useTierEditorDrag({
          listData: mockListData,
          setActiveItem: mockSetActiveItem,
          handleDragEndWithUnsaved: mockHandleDragEndWithUnsaved,
        })
      );

      expect(result.current.handleDragEndAndClear).toBeDefined();
      expect(typeof result.current.handleDragEndAndClear).toBe('function');
    });

    it('должен возвращать onDownloadImage', () => {
      const { result } = renderHook(() =>
        useTierEditorDrag({
          listData: mockListData,
          setActiveItem: mockSetActiveItem,
          handleDragEndWithUnsaved: mockHandleDragEndWithUnsaved,
        })
      );

      expect(result.current.onDownloadImage).toBeDefined();
      expect(typeof result.current.onDownloadImage).toBe('function');
    });
  });

  describe('handleDragStart', () => {
    it('должен устанавливать activeItem для книги', () => {
      const { result } = renderHook(() =>
        useTierEditorDrag({
          listData: mockListData,
          setActiveItem: mockSetActiveItem,
          handleDragEndWithUnsaved: mockHandleDragEndWithUnsaved,
        })
      );

      const mockEvent = {
        active: {
          id: 'book-1',
          data: {
            current: {
              type: 'book',
              book: mockListData.books['book-1'],
            },
          },
        },
      } as unknown as DragEndEvent;

      result.current.handleDragStart(mockEvent);

      expect(mockSetActiveItem).toHaveBeenCalledWith(mockListData.books['book-1']);
    });

    it('должен устанавливать activeItem для тира', () => {
      const { result } = renderHook(() =>
        useTierEditorDrag({
          listData: mockListData,
          setActiveItem: mockSetActiveItem,
          handleDragEndWithUnsaved: mockHandleDragEndWithUnsaved,
        })
      );

      const mockEvent = {
        active: {
          id: 'tier-1',
          data: {
            current: {
              type: 'tier',
            },
          },
        },
      } as unknown as DragEndEvent;

      result.current.handleDragStart(mockEvent);

      expect(mockSetActiveItem).toHaveBeenCalledWith(mockListData.tiers['tier-1']);
    });

    it('должен устанавливать null если книга не найдена', () => {
      const { result } = renderHook(() =>
        useTierEditorDrag({
          listData: mockListData,
          setActiveItem: mockSetActiveItem,
          handleDragEndWithUnsaved: mockHandleDragEndWithUnsaved,
        })
      );

      const mockEvent = {
        active: {
          id: 'non-existent-book',
          data: {
            current: {
              type: 'book',
            },
          },
        },
      } as unknown as DragEndEvent;

      result.current.handleDragStart(mockEvent);

      expect(mockSetActiveItem).toHaveBeenCalledWith(null);
    });

    it('должен устанавливать null если тир не найден', () => {
      const { result } = renderHook(() =>
        useTierEditorDrag({
          listData: mockListData,
          setActiveItem: mockSetActiveItem,
          handleDragEndWithUnsaved: mockHandleDragEndWithUnsaved,
        })
      );

      const mockEvent = {
        active: {
          id: 'non-existent-tier',
          data: {
            current: {
              type: 'tier',
            },
          },
        },
      } as unknown as DragEndEvent;

      result.current.handleDragStart(mockEvent);

      expect(mockSetActiveItem).toHaveBeenCalledWith(null);
    });
  });

  describe('handleDragEndAndClear', () => {
    it('должен вызывать handleDragEndWithUnsaved и сбрасывать activeItem', () => {
      const { result } = renderHook(() =>
        useTierEditorDrag({
          listData: mockListData,
          setActiveItem: mockSetActiveItem,
          handleDragEndWithUnsaved: mockHandleDragEndWithUnsaved,
        })
      );

      const mockEvent = {
        active: {
          id: 'book-1',
        },
        over: {
          id: 'tier-1',
        },
      } as DragEndEvent;

      act(() => {
        result.current.handleDragEndAndClear(mockEvent);
      });

      expect(mockHandleDragEndWithUnsaved).toHaveBeenCalledWith(mockEvent);
      expect(mockSetActiveItem).toHaveBeenCalledWith(null);
    });
  });

  describe('landedBook (анимация приземления книги)', () => {
    const renderDragHook = () =>
      renderHook(() =>
        useTierEditorDrag({
          listData: mockListData,
          setActiveItem: mockSetActiveItem,
          handleDragEndWithUnsaved: mockHandleDragEndWithUnsaved,
        })
      );

    const bookDropEvent = (bookId: string, overId: string | null) =>
      ({
        active: {
          id: `book-${bookId}`,
          data: { current: { type: 'book' } },
        },
        over: overId === null ? null : { id: overId },
      }) as unknown as DragEndEvent;

    it('должен помечать книгу как приземлившуюся после успешного броска на тир', () => {
      const { result } = renderDragHook();

      act(() => {
        result.current.handleDragEndAndClear(bookDropEvent('book-1', 'tier-1'));
      });

      expect(result.current.landedBook).toEqual({ bookId: 'book-1', landingKey: 1 });
    });

    it('не должен помечать книгу при броске мимо (over = null)', () => {
      const { result } = renderDragHook();

      act(() => {
        result.current.handleDragEndAndClear(bookDropEvent('book-1', null));
      });

      expect(result.current.landedBook).toBeNull();
    });

    it('не должен помечать книгу при перетаскивании самого тира', () => {
      const { result } = renderDragHook();

      act(() => {
        result.current.handleDragEndAndClear({
          active: { id: 'tier-1', data: { current: { type: 'tier' } } },
          over: { id: 'tier-1' },
        } as unknown as DragEndEvent);
      });

      expect(result.current.landedBook).toBeNull();
    });

    it('должен увеличивать landingKey при повторном броске той же книги', () => {
      const { result } = renderDragHook();

      act(() => {
        result.current.handleDragEndAndClear(bookDropEvent('book-1', 'tier-1'));
      });
      act(() => {
        result.current.handleDragEndAndClear(bookDropEvent('book-1', 'tier-1'));
      });

      expect(result.current.landedBook).toEqual({ bookId: 'book-1', landingKey: 2 });
    });

    it('не должен сбрасывать landedBook на dragStart и по таймеру (иначе контекст дёргает все обложки посреди драга)', () => {
      vi.useFakeTimers();
      try {
        const { result } = renderDragHook();

        act(() => {
          result.current.handleDragEndAndClear(bookDropEvent('book-1', 'tier-1'));
        });
        expect(result.current.landedBook).toEqual({ bookId: 'book-1', landingKey: 1 });

        act(() => {
          result.current.handleDragStart({
            active: {
              id: 'book-book-2',
              data: { current: { type: 'book', book: mockListData.books['book-2'] } },
            },
          } as unknown as DragEndEvent);
        });
        expect(result.current.landedBook).toEqual({ bookId: 'book-1', landingKey: 1 });

        act(() => {
          vi.advanceTimersByTime(5000);
        });
        expect(result.current.landedBook).toEqual({ bookId: 'book-1', landingKey: 1 });

        // Заменяется только следующим успешным броском
        act(() => {
          result.current.handleDragEndAndClear(bookDropEvent('book-2', 'tier-1'));
        });
        expect(result.current.landedBook).toEqual({ bookId: 'book-2', landingKey: 2 });
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('onDownloadImage', () => {
    function renderHookWithRef() {
      const hook = renderHook(() =>
        useTierEditorDrag({
          listData: mockListData,
          setActiveItem: mockSetActiveItem,
          handleDragEndWithUnsaved: mockHandleDragEndWithUnsaved,
        })
      );
      const mockElement = document.createElement('div');
      hook.result.current.tierGridRef.current = mockElement;
      return hook;
    }

    it.each([
      [undefined, 'bookstrata.ru'],
      ['   ', 'bookstrata.ru'],
      ['reader', 'bookstrata.ru • reader'],
    ])('подписывает PNG для имени %j', async (username, expected) => {
      const { result } = renderHookWithRef();
      let signature: string | null | undefined;
      mockToPng.mockImplementationOnce(async (element) => {
        signature = element.querySelector('.export-watermark')?.textContent;
        return 'data:image/png;base64,test';
      });
      await result.current.onDownloadImage(username);
      expect(signature).toBe(expected);
    });

    it('должен ничего не делать если tierGridRef.current = null', async () => {
      const { result } = renderHook(() =>
        useTierEditorDrag({
          listData: mockListData,
          setActiveItem: mockSetActiveItem,
          handleDragEndWithUnsaved: mockHandleDragEndWithUnsaved,
        })
      );

      await result.current.onDownloadImage();

      // tierGridRef.current = null по умолчанию - ничего не происходит
    });

    it('должен скачивать изображение если tierGridRef.current существует', async () => {
      const { result } = renderHook(() =>
        useTierEditorDrag({
          listData: mockListData,
          setActiveItem: mockSetActiveItem,
          handleDragEndWithUnsaved: mockHandleDragEndWithUnsaved,
        })
      );

      // Устанавливаем mock элемент
      const mockElement = document.createElement('div');
      result.current.tierGridRef.current = mockElement;

      await result.current.onDownloadImage();

      expect(mockToPng).toHaveBeenCalledWith(mockElement, expect.any(Object));
    });

    it('должен использовать фон темы редактора из data-theme предка', async () => {
      const { result } = renderHookWithRef();
      const el = result.current.tierGridRef.current!;

      // main[data-theme] предок как в реальном редакторе
      const themeRoot = document.createElement('main');
      themeRoot.setAttribute('data-theme', 'vintage');
      themeRoot.appendChild(el);

      await result.current.onDownloadImage();

      expect(mockToPng).toHaveBeenCalledWith(
        el,
        expect.objectContaining({ backgroundColor: '#f4ecd8' }),
      );
    });

    it('должен использовать тёмный фон по умолчанию без data-theme предка', async () => {
      const { result } = renderHookWithRef();
      const el = result.current.tierGridRef.current!;

      await result.current.onDownloadImage();

      expect(mockToPng).toHaveBeenCalledWith(
        el,
        expect.objectContaining({ backgroundColor: '#0e0e0e' }),
      );
    });

    it('добавляет фон и погоду сезонной темы на время экспорта и убирает их после', async () => {
      const canvas = document.createElement('canvas');
      canvas.setAttribute('data-atmosphere-canvas', 'front');
      canvas.width = 16;
      canvas.height = 16;
      Object.defineProperty(canvas, 'toDataURL', {
        configurable: true,
        value: vi.fn(() => 'data:image/png;base64,SNOW'),
      });
      const themeRoot = document.createElement('main');
      themeRoot.setAttribute('data-theme', 'winter-newyear');
      const el = document.createElement('div');
      themeRoot.appendChild(el);
      document.body.appendChild(themeRoot);
      document.body.appendChild(canvas);

      const hook = renderHook(() =>
        useTierEditorDrag({
          listData: mockListData,
          setActiveItem: mockSetActiveItem,
          handleDragEndWithUnsaved: mockHandleDragEndWithUnsaved,
        })
      );
      hook.result.current.tierGridRef.current = el;

      let backDuringExport = false;
      let frontDuringExport = false;
      mockToPng.mockImplementationOnce(async (target) => {
        const targetEl = target as HTMLElement;
        backDuringExport = targetEl.querySelector('.export-atmosphere--back') !== null;
        frontDuringExport = targetEl.querySelector('.export-atmosphere--front') !== null;
        return 'data:image/png;base64,test';
      });

      try {
        await hook.result.current.onDownloadImage();
        expect(backDuringExport).toBe(true);
        expect(frontDuringExport).toBe(true);
        expect(el.querySelector('.export-atmosphere')).toBeNull();
      } finally {
        themeRoot.remove();
        canvas.remove();
      }
    });

    it('не должен добавлять export-theme классы (стиль берётся из редактора)', async () => {
      const { result } = renderHookWithRef();
      const el = result.current.tierGridRef.current!;

      const themeRoot = document.createElement('main');
      themeRoot.setAttribute('data-theme', 'cyberpunk');
      themeRoot.appendChild(el);

      await result.current.onDownloadImage();

      expect(el.classList.contains('is-exporting')).toBe(false);
      expect(el.className).not.toContain('export-theme-');
    });

    it('должен инлайнить background-image через прокси перед toPng', async () => {
      const mockBlob = new Blob(['fake-image'], { type: 'image/jpeg' });
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        blob: () => Promise.resolve(mockBlob),
      });

      const { result } = renderHookWithRef();
      const el = result.current.tierGridRef.current!;

      // Добавляем книгу с background-image
      const card = document.createElement('div');
      card.className = 'nb-book-card';
      card.style.backgroundImage = 'url(http://example.com/cover.jpg)';
      el.appendChild(card);

      const originalBg = card.style.backgroundImage;

      await result.current.onDownloadImage();

      // fetch вызван к прокси (не напрямую)
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/proxy/image'),
        expect.any(Object),
      );
      // Прямой CORS-запрос больше не делается
      expect(globalThis.fetch).not.toHaveBeenCalledWith(
        'http://example.com/cover.jpg',
        { mode: 'cors' },
      );

      // После экспорта background-image восстановлен
      expect(card.style.backgroundImage).toBe(originalBg);

      // toPng вызван
      expect(mockToPng).toHaveBeenCalled();
    });

    it('должен пропускать data: URL и не вызывать fetch', async () => {
      globalThis.fetch = vi.fn();

      const { result } = renderHookWithRef();
      const el = result.current.tierGridRef.current!;

      const card = document.createElement('div');
      card.className = 'nb-book-card';
      card.style.backgroundImage = 'url(data:image/png;base64,abc123)';
      el.appendChild(card);

      await result.current.onDownloadImage();

      expect(globalThis.fetch).not.toHaveBeenCalled();
      expect(mockToPng).toHaveBeenCalled();
    });

    it('должен ставить fallback-pixel если прокси не сработал', async () => {
      // Прокси не работает — имитируем ошибку сети
      globalThis.fetch = vi.fn(() => Promise.reject(new Error('Network error')));

      const { result } = renderHookWithRef();
      const el = result.current.tierGridRef.current!;

      const card = document.createElement('div');
      card.className = 'nb-book-card';
      card.style.backgroundImage = 'url(http://example.com/nocors.jpg)';
      el.appendChild(card);

      const originalBg = card.style.backgroundImage;

      await result.current.onDownloadImage();

      // fetch вызывался 1 раз — только прокси
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
      // toPng всё равно вызван, несмотря на ошибку прокси
      expect(mockToPng).toHaveBeenCalled();
      // После экспорта background-image восстановлен (inlineMap cleanup)
      expect(card.style.backgroundImage).toBe(originalBg);
    });

    it('должен проксировать CDN URL через /api/proxy/image', async () => {
      const mockBlob = new Blob(['fake-image'], { type: 'image/jpeg' });
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        blob: () => Promise.resolve(mockBlob),
      });

      const { result } = renderHookWithRef();
      const el = result.current.tierGridRef.current!;

      const card = document.createElement('div');
      card.className = 'nb-book-card';
      card.style.backgroundImage = 'url(https://re406cj9uj.cdn.twcstorage.ru/tiermaker-pro/migrated/cover.webp)';
      el.appendChild(card);

      const originalBg = card.style.backgroundImage;

      await result.current.onDownloadImage();

      // fetch вызывался 1 раз — только прокси
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
      // Прокси вызван с encodeURIComponent CDN URL
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining(encodeURIComponent(
          'https://re406cj9uj.cdn.twcstorage.ru/tiermaker-pro/migrated/cover.webp',
        )),
        expect.any(Object),
      );
      // После экспорта стили восстанавливаются
      expect(card.style.backgroundImage).toBe(originalBg);

      // toPng вызван
      expect(mockToPng).toHaveBeenCalled();
    });

    // Удалён тест "должен пробовать прокси если и CDN и S3 не сработали"
    // — логика CDN→S3→прокси заменена на единый вызов прокси

    it('должен обрабатывать ошибку при скачивании и восстанавливать стили', async () => {
      mockToPng.mockRejectedValue(new Error('Download failed'));
      const mockBlob = new Blob(['fake'], { type: 'image/jpeg' });
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        blob: () => Promise.resolve(mockBlob),
      });

      const { result } = renderHookWithRef();
      const el = result.current.tierGridRef.current!;

      const card = document.createElement('div');
      card.className = 'nb-book-card';
      card.style.backgroundImage = 'url(http://example.com/cover.jpg)';
      el.appendChild(card);

      await result.current.onDownloadImage();

      // Стили восстановлены даже при ошибке
      expect(card.style.backgroundImage).toContain('http://example.com/cover.jpg');
    });

    it('логирует Event от html-to-image с URL упавшего изображения, а не [object Event]', async () => {
      const brokenImg = document.createElement('img');
      brokenImg.src = 'https://re406cj9uj.cdn.twcstorage.ru/image-cache/broken-cover.webp';
      const loadErrorEvent = new Event('error');
      // html-to-image reject-ит промис сырым событием onerror у <img>
      Object.defineProperty(loadErrorEvent, 'target', { value: brokenImg });
      mockToPng.mockRejectedValue(loadErrorEvent);
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        blob: () => Promise.resolve(new Blob(['fake'], { type: 'image/jpeg' })),
      });

      const { result } = renderHookWithRef();
      result.current.tierGridRef.current!.appendChild(document.createElement('div'));

      await result.current.onDownloadImage();

      expect(loggerMock.error).toHaveBeenCalledTimes(1);
      const loggedError = loggerMock.error.mock.calls[0][0] as Error;
      expect(loggedError).toBeInstanceOf(Error);
      expect(loggedError.message).toContain('https://re406cj9uj.cdn.twcstorage.ru/image-cache/broken-cover.webp');
      expect(loggedError.message).not.toContain('[object Event]');
    });

    it('логирует Event без известного target по типу события, а не [object Event]', async () => {
      mockToPng.mockRejectedValue(new Event('error'));
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        blob: () => Promise.resolve(new Blob(['fake'], { type: 'image/jpeg' })),
      });

      const { result } = renderHookWithRef();
      result.current.tierGridRef.current!.appendChild(document.createElement('div'));

      await result.current.onDownloadImage();

      expect(loggerMock.error).toHaveBeenCalledTimes(1);
      const loggedError = loggerMock.error.mock.calls[0][0] as Error;
      expect(loggedError).toBeInstanceOf(Error);
      expect(loggedError.message).toContain('error');
      expect(loggedError.message).not.toContain('[object Event]');
    });

    it('должен восстанавливать background-image после экспорта', async () => {
      const mockBlob = new Blob(['fake'], { type: 'image/jpeg' });
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        blob: () => Promise.resolve(mockBlob),
      });

      const { result } = renderHookWithRef();
      const el = result.current.tierGridRef.current!;

      const card = document.createElement('div');
      card.className = 'nb-book-card';
      card.style.backgroundImage = 'url(http://example.com/cover.jpg)';
      el.appendChild(card);

      await result.current.onDownloadImage();

      // После экспорта — оригинальный URL
      expect(card.style.backgroundImage).toBe('url("http://example.com/cover.jpg")');
    });

    it('должен вызывать navigator.share при mode = "share" и наличии поддержки', async () => {
      const mockShare = vi.fn().mockResolvedValue(undefined);
      const originalNavigator = window.navigator;
      Object.defineProperty(window, "navigator", {
        value: {
          ...originalNavigator,
          share: mockShare,
          canShare: vi.fn().mockReturnValue(true),
        },
        writable: true,
        configurable: true,
      });

      const { result } = renderHookWithRef();
      await result.current.onDownloadImage("user", { mode: "share" });

      expect(mockShare).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Test List",
          files: expect.any(Array),
        })
      );

      Object.defineProperty(window, "navigator", {
        value: originalNavigator,
        writable: true,
        configurable: true,
      });
    });

    it('не должен вызывать sileo.error если пользователь закрыл нативный шеринг (AbortError)', async () => {
      const abortError = new Error("Abort");
      abortError.name = "AbortError";
      const mockShare = vi.fn().mockRejectedValue(abortError);
      const originalNavigator = window.navigator;
      Object.defineProperty(window, "navigator", {
        value: {
          ...originalNavigator,
          share: mockShare,
          canShare: vi.fn().mockReturnValue(true),
        },
        writable: true,
        configurable: true,
      });

      const { sileo } = await import("sileo");
      vi.mocked(sileo.error).mockClear();

      const { result } = renderHookWithRef();
      await result.current.onDownloadImage("user", { mode: "share" });

      expect(sileo.error).not.toHaveBeenCalled();

      Object.defineProperty(window, "navigator", {
        value: originalNavigator,
        writable: true,
        configurable: true,
      });
    });
  });
});

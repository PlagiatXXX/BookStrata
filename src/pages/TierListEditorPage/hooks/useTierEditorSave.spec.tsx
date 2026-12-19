/// <reference types="vitest/globals" />

import { renderHook, act, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { useTierEditorSave } from "./useTierEditorSave";
import * as tierListApi from "@/lib/tierListApi";
import { apiTrackEvent } from "@/lib/analyticsApi";
import type { TierListData } from "@/types";
import { useTierList } from "@/hooks/useTierList";
import { UNRANKED_AREA_ID } from "@/constants/dnd";

vi.mock("@/lib/analyticsApi", () => ({
  apiTrackEvent: vi.fn(),
}));

vi.mock("@/lib/tierListApi", () => ({
  createTierList: vi.fn(),
  saveTierListAtomic: vi.fn(),
  updateTierListTheme: vi.fn(),
}));

vi.mock("sileo", () => ({
  sileo: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

describe("useTierEditorSave", () => {
  const mockDispatch = vi.fn();
  const mockSetHasUnsavedChanges = vi.fn();
  const mockLogger = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  };

  const initialListData: TierListData = {
    id: "temp-draft-id",
    title: "Тестовый список",
    tierIdToTempIdMap: {},
    tiers: {
      "tier-1": {
        id: "tier-1",
        title: "S",
        color: "#ff7f7f",
        bookIds: ["book-1"],
      },
    },
    tierOrder: ["tier-1"],
    books: {
      "book-1": {
        id: "book-1",
        title: "Книга 1",
        author: "Автор 1",
        coverImageUrl: "https://example.com/cover.jpg",
      },
    },
    unrankedBookIds: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('при конфликте ждёт выбора и учитывает только реально сохранённые книги', async () => {
    const conflict = { kind: 'identity' as const, key: 'pair', left: '1', right: 'book-1', title: 'Книга 1' };
    vi.mocked(tierListApi.saveTierListAtomic).mockResolvedValueOnce({ conflict }).mockResolvedValueOnce({ savedCounts: { total: 1, ranked: 1 } });
    const { result } = renderHook(() => useTierEditorSave({ tierListId: '22', listData: { ...initialListData, id: '22', unrankedBookIds: ['1'] }, dispatch: mockDispatch, isLoading: false, isReadOnly: false, setHasUnsavedChanges: mockSetHasUnsavedChanges, logger: mockLogger }), { wrapper: createWrapper() });
    let save!: Promise<boolean>;
    act(() => { save = result.current.handleSave(); });
    await waitFor(() => expect(result.current.conflict).toEqual(conflict));
    expect(apiTrackEvent).not.toHaveBeenCalled();
    await act(async () => { result.current.resolveConflict('merge'); expect(await save).toBe(true); });
    expect(tierListApi.saveTierListAtomic).toHaveBeenLastCalledWith('22', expect.objectContaining({ decisions: [{ key: 'pair', choice: 'merge' }] }));
    expect(apiTrackEvent).toHaveBeenCalledWith('tierlist_save', expect.objectContaining({ placementsCount: 1, rankedCount: 1 }));
  });

  it('при отмене не отправляет повторный запрос и оставляет черновик несохранённым', async () => {
    vi.mocked(tierListApi.saveTierListAtomic).mockResolvedValueOnce({ conflict: { kind: 'tier', key: 't', left: '1', right: '2', title: 'Дюна' } });
    const { result } = renderHook(() => useTierEditorSave({ tierListId: '22', listData: { ...initialListData, id: '22' }, dispatch: mockDispatch, isLoading: false, isReadOnly: false, setHasUnsavedChanges: mockSetHasUnsavedChanges, logger: mockLogger }), { wrapper: createWrapper() });
    let save!: Promise<boolean>;
    act(() => { save = result.current.handleSave(); });
    await waitFor(() => expect(result.current.conflict?.kind).toBe('tier'));
    await act(async () => { result.current.resolveConflict(null); expect(await save).toBe(false); });
    expect(mockSetHasUnsavedChanges).toHaveBeenLastCalledWith(true);
    expect(result.current.autoSavePaused).toBe(true);
    expect(tierListApi.saveTierListAtomic).toHaveBeenCalledTimes(1);
    expect(apiTrackEvent).not.toHaveBeenCalled();

    // Повторное ручное сохранение после исправления расстановки возобновляет поток.
    let retry!: boolean;
    await act(async () => { retry = await result.current.handleSave(); });
    expect(retry).toBe(true);
    expect(result.current.autoSavePaused).toBe(false);
    expect(tierListApi.saveTierListAtomic).toHaveBeenCalledTimes(2);
  });

  it("вызывает onFirstSaveSuccess при успешном создании нового тир-листа", async () => {
    const onFirstSaveSuccess = vi.fn();
    const onTierListCreated = vi.fn();

    vi.mocked(tierListApi.createTierList).mockResolvedValueOnce({
      id: "101",
      slug: "test-slug-101",
      title: "Тестовый список",
      description: null,
      coverImageUrl: null,
      theme: "default",
      tiers: [],
    } as any);

    vi.mocked(tierListApi.saveTierListAtomic).mockResolvedValueOnce({
      bookReplacements: [],
      tierReplacements: [],
    });

    const { result } = renderHook(
      () =>
        useTierEditorSave({
          tierListId: "new",
          listData: initialListData,
          dispatch: mockDispatch,
          isLoading: false,
          isReadOnly: false,
          setHasUnsavedChanges: mockSetHasUnsavedChanges,
          logger: mockLogger as any,
          onFirstSaveSuccess,
          onTierListCreated,
        }),
      { wrapper: createWrapper() }
    );

    let saveResult = false;
    await act(async () => {
      saveResult = await result.current.handleSave();
    });

    expect(saveResult).toBe(true);
    expect(tierListApi.createTierList).toHaveBeenCalledTimes(1);
    expect(onTierListCreated).toHaveBeenCalledWith("101");
    expect(onFirstSaveSuccess).toHaveBeenCalledWith("/tier-lists/test-slug-101");
  });

  it("НЕ вызывает onFirstSaveSuccess при повторном сохранении существующего тир-листа (числовой id)", async () => {
    const onFirstSaveSuccess = vi.fn();

    vi.mocked(tierListApi.saveTierListAtomic).mockResolvedValueOnce({
      bookReplacements: [],
      tierReplacements: [],
    });

    const existingListData: TierListData = {
      ...initialListData,
      id: "101",
    };

    const { result } = renderHook(
      () =>
        useTierEditorSave({
          tierListId: "101",
          listData: existingListData,
          dispatch: mockDispatch,
          isLoading: false,
          isReadOnly: false,
          setHasUnsavedChanges: mockSetHasUnsavedChanges,
          logger: mockLogger as any,
          onFirstSaveSuccess,
        }),
      { wrapper: createWrapper() }
    );

    let saveResult = false;
    await act(async () => {
      saveResult = await result.current.handleSave();
    });

    expect(saveResult).toBe(true);
    expect(tierListApi.createTierList).not.toHaveBeenCalled();
    expect(tierListApi.saveTierListAtomic).toHaveBeenCalledTimes(1);
    expect(onFirstSaveSuccess).not.toHaveBeenCalled();
  });

  it("сбрасывает deletedBookIds после успешного сохранения", async () => {
    vi.mocked(tierListApi.saveTierListAtomic).mockResolvedValueOnce({
      bookReplacements: [],
      tierReplacements: [],
    });

    const listWithDeleted: TierListData = {
      ...initialListData,
      id: "101",
      deletedBookIds: [777],
    };

    const { result } = renderHook(
      () =>
        useTierEditorSave({
          tierListId: "101",
          listData: listWithDeleted,
          dispatch: mockDispatch,
          isLoading: false,
          isReadOnly: false,
          setHasUnsavedChanges: mockSetHasUnsavedChanges,
          logger: mockLogger as any,
        }),
      { wrapper: createWrapper() }
    );

    await act(async () => {
      await result.current.handleSave();
    });

    expect(mockDispatch).toHaveBeenCalledWith({ type: "CLEAR_DELETED_BOOK_IDS" });
  });

  it("удаляет призрачные книги из состояния при missingBookIds в ответе", async () => {
    vi.mocked(tierListApi.saveTierListAtomic).mockResolvedValueOnce({
      bookReplacements: [],
      tierReplacements: [],
      missingBookIds: [999],
    });

    const listWithGhost: TierListData = {
      ...initialListData,
      id: "101",
      books: {
        "200": { id: "200", title: "Живая", author: "A", coverImageUrl: "u" },
        "999": { id: "999", title: "Призрак", author: "B", coverImageUrl: "u" },
      },
      tiers: {
        "10": { id: "10", title: "S", color: "#fff", bookIds: ["200", "999"] },
      },
      tierOrder: ["10"],
      unrankedBookIds: [],
    };

    const { result } = renderHook(
      () =>
        useTierEditorSave({
          tierListId: "101",
          listData: listWithGhost,
          dispatch: mockDispatch,
          isLoading: false,
          isReadOnly: false,
          setHasUnsavedChanges: mockSetHasUnsavedChanges,
          logger: mockLogger as any,
        }),
      { wrapper: createWrapper() }
    );

    await act(async () => {
      await result.current.handleSave();
    });

    expect(mockDispatch).toHaveBeenCalledWith({
      type: "PRUNE_MISSING_BOOKS",
      payload: [999],
    });
  });

  it("hasChangesToSave возвращает false после возврата книги на исходную позицию", () => {
    const twoTiersList: TierListData = {
      ...initialListData,
      id: "101",
      tiers: {
        "10": { id: "10", title: "S", color: "#ff7f7f", bookIds: ["200"] },
        "20": { id: "20", title: "A", color: "#ffbf7f", bookIds: [] },
      },
      tierOrder: ["10", "20"],
      books: {
        "200": {
          id: "200",
          title: "Книга 200",
          author: "Автор",
          coverImageUrl: "https://example.com/cover.jpg",
        },
      },
    };

    const { result, rerender } = renderHook(
      ({ data }) =>
        useTierEditorSave({
          tierListId: "101",
          listData: data,
          dispatch: mockDispatch,
          isLoading: false,
          isReadOnly: false,
          setHasUnsavedChanges: mockSetHasUnsavedChanges,
          logger: mockLogger as any,
        }),
      {
        wrapper: createWrapper(),
        initialProps: { data: twoTiersList },
      },
    );

    expect(result.current.hasChangesToSave()).toBe(false);

    // Перемещаем книгу в другой тир
    const movedList: TierListData = {
      ...twoTiersList,
      tiers: {
        "10": { ...twoTiersList.tiers["10"], bookIds: [] },
        "20": { ...twoTiersList.tiers["20"], bookIds: ["200"] },
      },
    };
    rerender({ data: movedList });
    expect(result.current.hasChangesToSave()).toBe(true);

    // Возвращаем книгу обратно на исходную полку
    rerender({ data: twoTiersList });
    expect(result.current.hasChangesToSave()).toBe(false);
  });

  it("hasChangesToSave возвращает false после сохранения новой книги и замены tempId на реальный ID", async () => {
    vi.mocked(tierListApi.saveTierListAtomic).mockResolvedValueOnce({
      bookReplacements: [{ tempId: "temp-book-1", realId: "501" }],
      tierReplacements: [],
    });

    const listWithTempBook: TierListData = {
      ...initialListData,
      id: "101",
      tiers: {
        "10": { id: "10", title: "S", color: "#ff7f7f", bookIds: ["temp-book-1"] },
      },
      tierOrder: ["10"],
      books: {
        "temp-book-1": {
          id: "temp-book-1",
          title: "Новая книга",
          author: "Автор",
          coverImageUrl: "https://example.com/cover.jpg",
        },
      },
    };

    const { result, rerender } = renderHook(
      ({ data }) =>
        useTierEditorSave({
          tierListId: "101",
          listData: data,
          dispatch: mockDispatch,
          isLoading: false,
          isReadOnly: false,
          setHasUnsavedChanges: mockSetHasUnsavedChanges,
          logger: mockLogger as any,
        }),
      {
        wrapper: createWrapper(),
        initialProps: { data: listWithTempBook },
      },
    );

    await act(async () => {
      await result.current.handleSave();
    });

    // Имитируем обновление listData после REPLACE_BOOK_IDS
    const listAfterReplace: TierListData = {
      ...listWithTempBook,
      tiers: {
        "10": { id: "10", title: "S", color: "#ff7f7f", bookIds: ["501"] },
      },
      books: {
        "501": {
          id: "501",
          title: "Новая книга",
          author: "Автор",
          coverImageUrl: "https://example.com/cover.jpg",
        },
      },
    };
    rerender({ data: listAfterReplace });

    expect(result.current.hasChangesToSave()).toBe(false);
  });

  it("инвалидирует кэш React Query и по UUID, и по slug из URL", async () => {
    vi.mocked(tierListApi.saveTierListAtomic).mockResolvedValueOnce({
      bookReplacements: [],
      tierReplacements: [],
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const uuid = "11111111-1111-1111-1111-111111111111";
    const slug = "osennij-dozhd-85k9lr";

    const { result } = renderHook(
      () =>
        useTierEditorSave({
          tierListId: slug,
          listData: { ...initialListData, id: uuid },
          dispatch: mockDispatch,
          isLoading: false,
          isReadOnly: false,
          setHasUnsavedChanges: mockSetHasUnsavedChanges,
          logger: mockLogger as any,
        }),
      { wrapper },
    );

    await act(async () => {
      await result.current.handleSave();
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["tierList", uuid] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["tierList", slug] });
  });

  it("tierlist_save содержит rankedCount отдельно от общего placementsCount", async () => {
    vi.mocked(tierListApi.saveTierListAtomic).mockResolvedValueOnce({
      bookReplacements: [],
      tierReplacements: [],
    });

    // 1 книга на полке, 1 — в пуле (tierId: null в payload)
    const mixedList: TierListData = {
      ...initialListData,
      id: "101",
      books: {
        "200": { id: "200", title: "На полке", author: "A", coverImageUrl: "u" },
        "201": { id: "201", title: "В пуле", author: "B", coverImageUrl: "u" },
      },
      tiers: {
        "10": { id: "10", title: "S", color: "#fff", bookIds: ["200"] },
      },
      tierOrder: ["10"],
      unrankedBookIds: ["201"],
    };

    const { result } = renderHook(
      () =>
        useTierEditorSave({
          tierListId: "101",
          listData: mixedList,
          dispatch: mockDispatch,
          isLoading: false,
          isReadOnly: false,
          setHasUnsavedChanges: mockSetHasUnsavedChanges,
          logger: mockLogger as any,
        }),
      { wrapper: createWrapper() },
    );

    await act(async () => {
      await result.current.handleSave();
    });

    expect(apiTrackEvent).toHaveBeenCalledWith("tierlist_save", {
      tierListId: "101",
      title: "Тестовый список",
      placementsCount: 2,
      rankedCount: 1,
    });
  });

  it("сохраняет актуальный тир или пул после переноса книги, не оставляя старое размещение", async () => {
    const movableList: TierListData = {
      ...initialListData,
      id: "101",
      tiers: {
        "10": { id: "10", title: "S", color: "#ff7f7f", bookIds: ["200"] },
        "20": { id: "20", title: "A", color: "#ffbf7f", bookIds: [] },
      },
      tierOrder: ["10", "20"],
      books: { "200": { id: "200", title: "Книга", author: "Автор", coverImageUrl: "u" } },
    };
    vi.mocked(tierListApi.saveTierListAtomic).mockResolvedValue({ bookReplacements: [], tierReplacements: [] });

    const { result } = renderHook(() => {
      const editor = useTierList(movableList);
      const saveHook = useTierEditorSave({
        tierListId: "101",
        listData: editor.listData,
        dispatch: editor.dispatch,
        isLoading: false,
        isReadOnly: false,
        setHasUnsavedChanges: mockSetHasUnsavedChanges,
        logger: mockLogger as any,
      });
      return { ...editor, ...saveHook };
    }, { wrapper: createWrapper() });

    act(() => { result.current.moveBookToContainer("200", "20"); });
    expect(result.current.listData.tiers["10"].bookIds).toEqual([]);
    expect(result.current.listData.tiers["20"].bookIds).toEqual(["200"]);
    await act(async () => { await result.current.handleSave(); });
    expect(tierListApi.saveTierListAtomic).toHaveBeenNthCalledWith(1, "101", expect.objectContaining({
      placements: [{ bookId: 200, tierId: 20, rank: 0 }],
    }));

    act(() => { result.current.moveBookToContainer("200", UNRANKED_AREA_ID); });
    expect(result.current.listData.tiers["20"].bookIds).toEqual([]);
    expect(result.current.listData.unrankedBookIds).toEqual(["200"]);
    await act(async () => { await result.current.handleSave(); });
    expect(tierListApi.saveTierListAtomic).toHaveBeenNthCalledWith(2, "101", expect.objectContaining({
      placements: [{ bookId: 200, tierId: null, rank: 0 }],
    }));
  });

  it("не отправляет удаление книги после отмены Undo и сохраняет её обратно", async () => {
    const book = { id: "123", title: "Сохранённая книга", author: "Автор", coverImageUrl: "/cover.jpg" };
    const list: TierListData = {
      ...initialListData,
      id: "101",
      books: { "123": book },
      tiers: { "10": { id: "10", title: "S", color: "#ff7f7f", bookIds: ["123"] } },
      tierOrder: ["10"],
      unrankedBookIds: [],
    };
    vi.mocked(tierListApi.saveTierListAtomic).mockResolvedValueOnce({ bookReplacements: [], tierReplacements: [] });
    const { result } = renderHook(() => {
      const editor = useTierList(list);
      const saveHook = useTierEditorSave({
        tierListId: "101",
        listData: editor.listData,
        dispatch: editor.dispatch,
        isLoading: false,
        isReadOnly: false,
        setHasUnsavedChanges: mockSetHasUnsavedChanges,
        logger: mockLogger as any,
      });
      return { ...editor, ...saveHook };
    }, { wrapper: createWrapper() });

    act(() => { result.current.deleteBook("123"); });
    expect(result.current.listData.deletedBookIds).toEqual([123]);
    act(() => { result.current.restoreBook(book, "10", 0); });
    await act(async () => { await result.current.handleSave(); });

    expect(tierListApi.saveTierListAtomic).toHaveBeenCalledWith("101", expect.objectContaining({
      deletedBookIds: [],
      placements: [{ bookId: 123, tierId: 10, rank: 0 }],
    }));
  });

  it("сохраняет переименование, оформление и порядок существующих тиров вместе с их книгами", async () => {
    const list: TierListData = {
      ...initialListData,
      id: "101",
      books: {
        "201": { id: "201", title: "Книга S", author: "A", coverImageUrl: "s" },
        "202": { id: "202", title: "Книга A", author: "B", coverImageUrl: "a" },
      },
      tiers: {
        "10": { id: "10", title: "S", color: "#ff7f7f", bookIds: ["201"] },
        "20": { id: "20", title: "A", color: "#ffbf7f", bookIds: ["202"] },
      },
      tierOrder: ["10", "20"],
      unrankedBookIds: [],
    };
    vi.mocked(tierListApi.saveTierListAtomic).mockResolvedValueOnce({ bookReplacements: [], tierReplacements: [] });
    const { result } = renderHook(() => {
      const editor = useTierList(list);
      const saveHook = useTierEditorSave({
        tierListId: "101",
        listData: editor.listData,
        dispatch: editor.dispatch,
        isLoading: false,
        isReadOnly: false,
        setHasUnsavedChanges: mockSetHasUnsavedChanges,
        logger: mockLogger as any,
      });
      return { ...editor, ...saveHook };
    }, { wrapper: createWrapper() });

    act(() => {
      result.current.renameTier("10", "Любимые");
      result.current.updateTierSettings("10", { color: "#123456", labelSize: "md" });
      result.current.dispatch({ type: "REORDER_TIERS", payload: { activeId: "10", overId: "20" } });
    });
    await act(async () => { await result.current.handleSave(); });

    expect(tierListApi.saveTierListAtomic).toHaveBeenCalledWith("101", expect.objectContaining({
      tiers: expect.objectContaining({
        updated: [
          expect.objectContaining({ id: 20, title: "A", color: "#ffbf7f", rank: 0 }),
          expect.objectContaining({ id: 10, title: "Любимые", color: "#123456", rank: 1, labelSize: "md" }),
        ],
      }),
      placements: [
        expect.objectContaining({ bookId: 202, tierId: 20, rank: 0 }),
        expect.objectContaining({ bookId: 201, tierId: 10, rank: 0 }),
      ],
    }));
  });

  it("при удалении тира отправляет книги в пул и очищает подтверждённый deleted ID", async () => {
    const list: TierListData = {
      ...initialListData,
      id: "101",
      books: { "123": { id: "123", title: "Книга", author: "Автор", coverImageUrl: "/cover.jpg" } },
      tiers: { "10": { id: "10", title: "S", color: "#ff7f7f", bookIds: ["123"] } },
      tierOrder: ["10"],
      unrankedBookIds: [],
    };
    vi.mocked(tierListApi.saveTierListAtomic)
      .mockRejectedValueOnce(new Error("Сбой сети"))
      .mockResolvedValue({ bookReplacements: [], tierReplacements: [] });
    const { result } = renderHook(() => {
      const editor = useTierList(list);
      const saveHook = useTierEditorSave({
        tierListId: "101",
        listData: editor.listData,
        dispatch: editor.dispatch,
        isLoading: false,
        isReadOnly: false,
        setHasUnsavedChanges: mockSetHasUnsavedChanges,
        logger: mockLogger as any,
      });
      return { ...editor, ...saveHook };
    }, { wrapper: createWrapper() });

    act(() => { result.current.removeTier("10"); });
    expect(result.current.listData.unrankedBookIds).toEqual(["123"]);
    expect(result.current.listData.deletedTierIds).toEqual([10]);
    let firstSave!: boolean;
    await act(async () => { firstSave = await result.current.handleSave(); });
    expect(firstSave).toBe(false);
    expect(tierListApi.saveTierListAtomic).toHaveBeenNthCalledWith(1, "101", expect.objectContaining({
      tiers: expect.objectContaining({ deletedIds: [10] }),
      placements: [{ bookId: 123, tierId: null, rank: 0 }],
    }));
    expect(result.current.listData.deletedTierIds).toEqual([10]);

    let retry!: boolean;
    await act(async () => { retry = await result.current.handleSave(); });
    expect(retry).toBe(true);
    expect(tierListApi.saveTierListAtomic).toHaveBeenNthCalledWith(2, "101", expect.objectContaining({
      tiers: expect.objectContaining({ deletedIds: [10] }),
      placements: [{ bookId: 123, tierId: null, rank: 0 }],
    }));
    expect(result.current.listData.deletedTierIds).toEqual([]);

    await act(async () => { await result.current.handleSave(); });
    expect(tierListApi.saveTierListAtomic).toHaveBeenNthCalledWith(3, "101", expect.objectContaining({
      tiers: expect.objectContaining({ deletedIds: [] }),
    }));
  });

  it("при первом сохранении маппит временные ID уровней на созданные сервером", async () => {
    vi.mocked(tierListApi.createTierList).mockResolvedValueOnce({
      id: "303",
      slug: "tier-mapping-303",
      title: "Тестовый список",
      description: null,
      coverImageUrl: null,
      theme: "default",
      tiers: [
        { id: 501, title: "S", color: "#ff7f7f", rank: 0 },
        { id: 502, title: "A", color: "#ffbf7f", rank: 1 },
      ],
    } as any);
    vi.mocked(tierListApi.saveTierListAtomic).mockResolvedValueOnce({
      bookReplacements: [],
      tierReplacements: [],
    });

    const twoTierListData: TierListData = {
      ...initialListData,
      tiers: {
        "tier-1": { ...initialListData.tiers["tier-1"], bookIds: ["book-1"] },
        "tier-2": { id: "tier-2", title: "A", color: "#ffbf7f", bookIds: ["book-2"] },
      },
      tierOrder: ["tier-1", "tier-2"],
      books: {
        ...initialListData.books,
        "book-2": { id: "book-2", title: "Книга 2", author: "Автор 2", coverImageUrl: "https://example.com/cover-2.jpg" },
      },
    };
    const { result } = renderHook(
      () => useTierEditorSave({
        tierListId: "new",
        listData: twoTierListData,
        dispatch: mockDispatch,
        isLoading: false,
        isReadOnly: false,
        setHasUnsavedChanges: mockSetHasUnsavedChanges,
        logger: mockLogger as any,
      }),
      { wrapper: createWrapper() },
    );

    let saved!: boolean;
    await act(async () => { saved = await result.current.handleSave(); });

    expect(saved).toBe(true);
    expect(tierListApi.saveTierListAtomic).toHaveBeenCalledWith(
      "303",
      expect.objectContaining({
        placements: [
          expect.objectContaining({ bookId: "book-1", tierId: 501, rank: 0 }),
          expect.objectContaining({ bookId: "book-2", tierId: 502, rank: 0 }),
        ],
        tiers: expect.objectContaining({ added: [] }),
      }),
    );
    expect(mockDispatch).toHaveBeenCalledWith({
      type: "REPLACE_TIER_IDS",
      payload: [
        { tempId: "tier-1", realId: "501" },
        { tempId: "tier-2", realId: "502" },
      ],
    });
  });

  it("повтор после ошибки первого сохранения использует созданный ID, а не создаёт дубликат", async () => {
    vi.mocked(tierListApi.createTierList).mockResolvedValueOnce({
      id: "202",
      slug: "retryable-list-202",
      title: "Тестовый список",
      description: null,
      coverImageUrl: null,
      theme: "default",
      tiers: [],
    } as any);
    vi.mocked(tierListApi.saveTierListAtomic)
      .mockRejectedValueOnce(new Error("Временная ошибка сети"))
      .mockResolvedValueOnce({ bookReplacements: [], tierReplacements: [] });

    const onTierListCreated = vi.fn();
    const onFirstSaveSuccess = vi.fn();
    const { result, rerender } = renderHook(
      ({ tierListId, listData }: { tierListId: string; listData: TierListData }) =>
        useTierEditorSave({
          tierListId,
          listData,
          dispatch: mockDispatch,
          isLoading: false,
          isReadOnly: false,
          setHasUnsavedChanges: mockSetHasUnsavedChanges,
          logger: mockLogger as any,
          onTierListCreated,
          onFirstSaveSuccess,
        }),
      {
        initialProps: { tierListId: "new", listData: initialListData },
        wrapper: createWrapper(),
      },
    );

    let firstSave!: boolean;
    await act(async () => { firstSave = await result.current.handleSave(); });
    expect(firstSave).toBe(false);
    expect(onTierListCreated).toHaveBeenCalledWith("202");
    expect(onFirstSaveSuccess).not.toHaveBeenCalled();
    expect(tierListApi.createTierList).toHaveBeenCalledTimes(1);

    // Поведение родителя после onTierListCreated: новый серверный ID становится активным.
    rerender({
      tierListId: "202",
      listData: { ...initialListData, id: "202" },
    });
    let retrySave!: boolean;
    await act(async () => { retrySave = await result.current.handleSave(); });

    expect(retrySave).toBe(true);
    expect(tierListApi.createTierList).toHaveBeenCalledTimes(1);
    expect(tierListApi.saveTierListAtomic).toHaveBeenNthCalledWith(
      2,
      "202",
      expect.objectContaining({
        newBooks: [expect.objectContaining({ tempId: "book-1" })],
        placements: [expect.objectContaining({ bookId: "book-1", tierId: "tier-1" })],
      }),
    );
    expect(onFirstSaveSuccess).toHaveBeenCalledTimes(1);
    expect(onFirstSaveSuccess).toHaveBeenCalledWith("/tier-lists/retryable-list-202");
  });

  it("не считает изменённое во время запроса состояние сохранённым", async () => {
    let resolveSave!: (value: Record<string, never>) => void;
    vi.mocked(tierListApi.saveTierListAtomic).mockImplementationOnce(
      () => new Promise((resolve) => { resolveSave = resolve; }),
    );

    const savedList: TierListData = { ...initialListData, id: "101" };
    let changeRevision = 0;
    const { result, rerender } = renderHook(
      ({ listData }: { listData: TierListData }) =>
        useTierEditorSave({
          tierListId: "101",
          listData,
          dispatch: mockDispatch,
          isLoading: false,
          isReadOnly: false,
          setHasUnsavedChanges: mockSetHasUnsavedChanges,
          getChangeRevision: () => changeRevision,
          logger: mockLogger as any,
        }),
      { initialProps: { listData: savedList }, wrapper: createWrapper() },
    );

    let save!: Promise<boolean>;
    act(() => { save = result.current.handleSave(); });
    await waitFor(() => expect(tierListApi.saveTierListAtomic).toHaveBeenCalledTimes(1));

    // Пока первый payload летит на сервер, пользователь переносит книгу с полки в пул.
    const changedDuringSave: TierListData = {
      ...savedList,
      tiers: {
        "tier-1": { ...savedList.tiers["tier-1"], bookIds: [] },
      },
      unrankedBookIds: ["book-1"],
    };
    changeRevision += 1;
    rerender({ listData: changedDuringSave });
    expect(result.current.hasChangesToSave()).toBe(true);

    await act(async () => {
      resolveSave({});
      await save;
    });

    // Ответ подтвердил только прежнее состояние. Новое перемещение обязано остаться несохранённым.
    expect(result.current.hasChangesToSave()).toBe(true);
    expect(mockSetHasUnsavedChanges).toHaveBeenLastCalledWith(true);
  });
});

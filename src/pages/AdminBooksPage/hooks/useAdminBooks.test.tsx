import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useAdminBooks } from "./useAdminBooks";
import * as adminBooksApi from "@/lib/adminBooksApi";
import { ApiRequestError } from '@/lib/api-client';

vi.mock("@/lib/adminBooksApi", () => ({
  listAdminBooks: vi.fn(),
  setBookEditorMode: vi.fn(),
  getAdminBook: vi.fn(),
  updateAdminBook: vi.fn(),
  publishAdminBook: vi.fn(),
  unpublishAdminBook: vi.fn(),
  enrichAdminBook: vi.fn(),
  mergeAdminBooks: vi.fn(),
  listAdminComments: vi.fn(),
  updateAdminComment: vi.fn(),
  deleteAdminComment: vi.fn(),
  replaceAdminBookCharacters: vi.fn(),
  createAdminBook: vi.fn(),
}));

const sileoMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sileo", () => ({ sileo: sileoMock }));

const mockedList = vi.mocked(adminBooksApi.listAdminBooks);
const mockedUpdate = vi.mocked(adminBooksApi.updateAdminBook);

function makeWrapper(queryClient: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe("useAdminBooks — инвалидация кэша трендов", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedList.mockResolvedValue({ items: [], total: 0 });
    mockedUpdate.mockResolvedValue({} as Awaited<ReturnType<typeof adminBooksApi.updateAdminBook>>);
  });

  it("после сохранения книги инвалидирует ['trending-books']", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const spy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useAdminBooks(), { wrapper: makeWrapper(queryClient) });

    await act(async () => {
      await result.current.saveMutation.mutateAsync({ id: 1, patch: { isTrending: false } });
    });

    expect(spy).toHaveBeenCalledWith({ queryKey: ["trending-books"] });
  });

  it('после сохранения режима обновляет все фильтры каталога, сохраняя списки книг', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const filteredKey = ['admin-books', 'Каштанка', 'published'];
    client.setQueryData(filteredKey, { items: [{ id: 15 }], total: 1, editorialEnabled: false });
    vi.mocked(adminBooksApi.setBookEditorMode).mockResolvedValueOnce({ editorialEnabled: true, editorialLocked: false });
    const { result } = renderHook(() => useAdminBooks(), { wrapper: makeWrapper(client) });
    await act(async () => { await result.current.editorModeMutation.mutateAsync(true); });
    expect(client.getQueryData(filteredKey)).toEqual({
      items: [{ id: 15 }], total: 1, editorialEnabled: true, editorialLocked: false,
    });
  });

  it('при переключении между двумя запросами отличает сохранённые поля от несохранённых персонажей', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useAdminBooks(), { wrapper: makeWrapper(client) });
    const conflict = new ApiRequestError('conflict', 'Откройте редактор заново из каталога', 409);
    vi.mocked(adminBooksApi.replaceAdminBookCharacters).mockRejectedValueOnce(conflict);
    await act(async () => {
      await expect(result.current.saveMutation.mutateAsync({
        id: 10, patch: { title: 'Исправленное название' }, characters: [],
      })).rejects.toThrow();
    });
    expect(mockedUpdate).toHaveBeenCalledWith(10, { title: 'Исправленное название' });
    expect(sileoMock.error).toHaveBeenCalledWith({
      title: 'Поля книги сохранены, изменения персонажей не применены',
      description: conflict.message,
    });
    expect(sileoMock.success).not.toHaveBeenCalled();
  });

  it('после смены режима обновляет каталог и оставляет открытую форму с правками', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const { result } = renderHook(() => useAdminBooks(), { wrapper: makeWrapper(client) });
    vi.mocked(adminBooksApi.getAdminBook).mockResolvedValueOnce({ id: 10 } as adminBooksApi.AdminBookDetail);
    act(() => result.current.setEditingId(10));
    const conflict = new ApiRequestError('conflict', 'Откройте редактор заново из каталога', 409);
    mockedUpdate.mockRejectedValueOnce(conflict);
    await act(async () => {
      await expect(result.current.saveMutation.mutateAsync({ id: 10, patch: { title: 'Правка' } })).rejects.toBe(conflict);
    });
    expect(result.current.editingId).toBe(10);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['admin-books'] });
    expect(sileoMock.error).toHaveBeenCalledWith(expect.objectContaining({ description: conflict.message }));
  });
});

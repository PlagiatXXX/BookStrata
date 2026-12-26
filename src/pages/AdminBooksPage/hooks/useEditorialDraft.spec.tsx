import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { apiClient, ApiRequestError } from "@/lib/api-client";
import { draftFixture } from "../editorial/fixtures.test-utils";
import { useEditorialDraft } from "./useEditorialDraft";

vi.mock("@/lib/api-client", async original => ({
  ...await original<typeof import("@/lib/api-client")>(),
  apiClient: { get: vi.fn(), put: vi.fn(), post: vi.fn(), patch: vi.fn() },
}));

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, ...renderHook(({ admin, book }) => useEditorialDraft(admin, book), {
    wrapper, initialProps: { admin: 1, book: 10 },
  }) };
}

describe("useEditorialDraft", () => {
  beforeEach(() => vi.resetAllMocks());

  it('не теряет изменения, пришедшие после отправки публикации, и не дублирует команду', async () => {
    const initial = draftFixture();
    vi.mocked(apiClient.get).mockResolvedValue(initial);
    let resolve!: (data: unknown) => void;
    vi.mocked(apiClient.post).mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    const { result } = setup();
    await waitFor(() => expect(result.current.server).toBeDefined());
    let posting!: Promise<boolean>;
    act(() => { posting = result.current.publish(); void result.current.publish(); });
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(1));
    act(() => result.current.edit({ ...initial.payload, book: { title: 'Запоздалая правка' } }));
    await act(async () => {
      resolve({ status: 'published', slug: 'published', version: 3, bookId: 10, affectedTierListIds: [], warnings: [] });
      expect(await posting).toBe(false);
    });
    await waitFor(() => expect(result.current.changes).toMatchObject({ expectedVersion: 3, payload: { book: { title: 'Запоздалая правка' } } }));
    expect(result.current.publication.data).toBeUndefined();
  });

  it("открывает по ключу редактора и книги и сохраняет только по команде одним PUT с версией GET", async () => {
    const initial = draftFixture(`catalog:${"a".repeat(64)}`);
    vi.mocked(apiClient.get).mockResolvedValue(initial);
    const { result, client } = setup();
    await waitFor(() => expect(result.current.payload).toEqual(initial.payload));
    expect(apiClient.get).toHaveBeenCalledWith("/admin/books/10/editorial-draft");
    expect(client.getQueryData(["editorial-draft", 1, 10])).toEqual(initial);
    const payload = { ...initial.payload, book: { title: "Правка" } };
    act(() => result.current.edit(payload));
    expect(apiClient.put).not.toHaveBeenCalled();
    vi.mocked(apiClient.put).mockResolvedValue({ ...draftFixture(1), payload });
    client.setQueryData(['admin-books'], { items: [] });
    await act(async () => { expect(await result.current.save()).toBe(true); });
    expect(client.getQueryState(['admin-books'])?.isInvalidated).toBe(true);
    await waitFor(() => expect(result.current.dirty).toBe(false));
    expect(result.current.payload).toEqual(payload);
    expect(apiClient.put).toHaveBeenCalledTimes(1);
    expect(apiClient.put).toHaveBeenCalledWith("/admin/books/10/editorial-draft", { expectedVersion: initial.version, payload });
    expect(apiClient.post).not.toHaveBeenCalled();
    expect(apiClient.patch).not.toHaveBeenCalled();
    expect(apiClient.get).toHaveBeenCalledTimes(1);
  });

  it("обновление кэша и конфликт сохраняют локальную форму и исходную версию", async () => {
    vi.mocked(apiClient.get).mockResolvedValue(draftFixture());
    const { result, client } = setup();
    await waitFor(() => expect(result.current.payload).toBeDefined());
    const local = { ...draftFixture().payload, book: { title: "Мой текст" } };
    act(() => result.current.edit(local));
    act(() => { client.setQueryData(["editorial-draft", 1, 10], draftFixture(3)); });
    await waitFor(() => expect(result.current.server?.version).toBe(3));
    expect(result.current.payload).toEqual(local);
    expect(result.current.changes?.expectedVersion).toBe(2);
    vi.mocked(apiClient.put).mockRejectedValue(new ApiRequestError("conflict", "Конфликт", 409));
    await act(async () => { expect(await result.current.save()).toBe(false); });
    await waitFor(() => expect(result.current.conflict).toBe(true));
    expect(result.current.payload).toEqual(local);
    expect(result.current.dirty).toBe(true);
  });

  it("защищает от двойной записи и сохраняет ввод, сделанный до ответа", async () => {
    vi.mocked(apiClient.get).mockResolvedValue(draftFixture());
    const { result } = setup();
    await waitFor(() => expect(result.current.server).toBeDefined());
    const payload = { ...draftFixture().payload, book: { title: "Вторая правка" } };
    act(() => result.current.edit({ ...payload, book: { title: "Первая" } }));
    let resolve!: (value: ReturnType<typeof draftFixture>) => void;
    vi.mocked(apiClient.put).mockReturnValue(new Promise(done => { resolve = done; }));
    let request!: Promise<boolean>;
    act(() => { request = result.current.save(); void result.current.save(); });
    act(() => result.current.edit(payload));
    await act(async () => { resolve(draftFixture(3)); await request; });
    expect(apiClient.put).toHaveBeenCalledTimes(1);
    expect(result.current.changes).toEqual({ payload, expectedVersion: 3 });
  });

  it("хранит локальные правки отдельно при переключении пользователя и книги", async () => {
    vi.mocked(apiClient.get).mockResolvedValue(draftFixture());
    const { result, rerender } = setup();
    await waitFor(() => expect(result.current.server).toBeDefined());
    act(() => result.current.edit({ ...draftFixture().payload, book: { title: "Личное" } }));
    rerender({ admin: 2, book: 10 });
    expect(result.current.dirty).toBe(false);
    expect(result.current.payload?.book.title).not.toBe("Личное");
    rerender({ admin: 2, book: 11 });
    await waitFor(() => expect(apiClient.get).toHaveBeenCalledWith("/admin/books/11/editorial-draft"));
  });
});

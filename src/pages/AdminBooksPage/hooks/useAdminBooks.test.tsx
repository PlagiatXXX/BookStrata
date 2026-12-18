import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useAdminBooks } from "./useAdminBooks";
import * as adminBooksApi from "@/lib/adminBooksApi";

vi.mock("@/lib/adminBooksApi", () => ({
  listAdminBooks: vi.fn(),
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
});

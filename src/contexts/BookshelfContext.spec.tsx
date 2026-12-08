import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/lib/shelfApi", () => ({
  fetchShelf: vi.fn(),
  apiSetShelfStatus: vi.fn(),
  apiRemoveShelfStatus: vi.fn(),
  apiRemoveShelfBooks: vi.fn(),
  apiImportShelf: vi.fn(),
}));

import { useAuth } from "@/hooks/useAuthContext";
import { fetchShelf, apiSetShelfStatus } from "@/lib/shelfApi";
import { BookshelfProvider } from "./BookshelfContext";
import { useBookshelf } from "@/hooks/useBookshelf";
import { YM_GOALS } from "@/lib/ym-goals";

function Probe() {
  const { toggleStatus } = useBookshelf();
  return (
    <button
      type="button"
      onClick={() => toggleStatus("5", "want_to_read", { title: "Книга" } as never)}
    >
      Переключить полку
    </button>
  );
}

function renderProvider() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <BookshelfProvider>
        <Probe />
      </BookshelfProvider>
    </QueryClientProvider>,
  );
}

describe("BookshelfContext — цель Метрики «Добавление на полку»", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    delete window.ym;
  });

  it("гость: цель срабатывает при добавлении и не срабатывает при снятии", async () => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: false } as never);
    const ymSpy = vi.fn();
    window.ym = ymSpy;
    const user = userEvent.setup();

    renderProvider();
    const button = await screen.findByRole("button", { name: "Переключить полку" });

    await user.click(button);
    expect(ymSpy).toHaveBeenCalledWith(109755750, "reachGoal", YM_GOALS.SHELF_ADD);

    await user.click(button);
    expect(ymSpy).toHaveBeenCalledTimes(1);
  });

  it("авторизованный: цель срабатывает при успешном ответе сервера", async () => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: true } as never);
    vi.mocked(fetchShelf).mockResolvedValue([{}, {}] as never);
    vi.mocked(apiSetShelfStatus).mockResolvedValue({ bookId: 5 } as never);
    const ymSpy = vi.fn();
    window.ym = ymSpy;
    const user = userEvent.setup();

    renderProvider();
    const button = await screen.findByRole("button", { name: "Переключить полку" });

    await user.click(button);

    await waitFor(() => {
      expect(ymSpy).toHaveBeenCalledWith(109755750, "reachGoal", YM_GOALS.SHELF_ADD);
    });
  });
});

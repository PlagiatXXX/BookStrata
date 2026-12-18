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

vi.mock("@/lib/analyticsApi", () => ({
  apiTrackEvent: vi.fn(),
}));

vi.mock("@/lib/bookApi", () => ({
  castReadingStatusVote: vi.fn().mockResolvedValue({
    counts: { wantToRead: 0, reading: 0, read: 0 },
  }),
  claimGuestReadingVotes: vi.fn().mockResolvedValue({ moved: 0 }),
}));

import { useAuth } from "@/hooks/useAuthContext";
import { fetchShelf, apiSetShelfStatus, apiRemoveShelfBooks } from "@/lib/shelfApi";
import { apiTrackEvent } from "@/lib/analyticsApi";
import {
  castReadingStatusVote,
  claimGuestReadingVotes,
} from "@/lib/bookApi";
import { BookshelfProvider } from "./BookshelfContext";
import { useBookshelf } from "@/hooks/useBookshelf";
import { YM_GOALS } from "@/lib/ym-goals";

function Probe() {
  const { toggleStatus, setStatus, removeStatus, saveGuestPlan, clearShelf, totalCount } = useBookshelf();
  return (
    <>
    <output>Книг {totalCount}</output>
    <button onClick={() => setStatus("external", "reading", { slug: "dune" }, { source: "shelf_search" })}>Из поиска</button>
    <button onClick={() => saveGuestPlan?.("5", { title: "Книга" })}>В планы</button>
    <button onClick={() => setStatus("5", "reading", undefined, { source: "shelf_page" })}>Читаю</button>
    <button onClick={() => removeStatus("5")}>Удалить</button>
    <button onClick={clearShelf}>Очистить</button>
    <button
      type="button"
      onClick={() => toggleStatus("5", "want_to_read", { title: "Книга" } as never)}
    >
      Переключить полку
    </button>
    </>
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
    vi.mocked(castReadingStatusVote).mockResolvedValue({
      counts: { wantToRead: 0, reading: 0, read: 0 },
    });
    vi.mocked(claimGuestReadingVotes).mockResolvedValue({ moved: 0 });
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
    expect(apiTrackEvent).toHaveBeenCalledWith("shelf_book_added", {
      bookId: "5",
      status: "want_to_read",
      source: "unknown",
    });

    await user.click(button);
    expect(ymSpy).toHaveBeenCalledTimes(1);
    expect(apiTrackEvent).toHaveBeenCalledWith("shelf_book_removed", {
      bookId: "5",
      status: "want_to_read",
      source: "unknown",
    });
  });

  it("гость: учитывает добавление и возврат после удаления, пропускает смену и повтор статуса", async () => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: false } as never);
    window.ym = vi.fn<NonNullable<Window["ym"]>>();
    const user = userEvent.setup();
    renderProvider();
    for (const name of ["Читаю", "Читаю", "Переключить полку", "Удалить"]) {
      await user.click(screen.getByRole("button", { name }));
      expect(window.ym).toHaveBeenCalledExactlyOnceWith(109755750, "reachGoal", YM_GOALS.SHELF_ADD);
    }
    await user.click(screen.getByText("Читаю"));
    expect(window.ym).toHaveBeenCalledTimes(2);
  });

  it("различает сохранение плана, смену статуса и удаление без дублей", async () => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: false } as never);
    window.ym = vi.fn<NonNullable<Window["ym"]>>();
    const user = userEvent.setup();
    renderProvider();
    for (const name of ["В планы", "Читаю", "Читаю", "Удалить", "Удалить"]) {
      await user.click(screen.getByRole("button", { name }));
    }
    expect(window.ym).toHaveBeenCalledExactlyOnceWith(109755750, "reachGoal", YM_GOALS.SHELF_ADD);
    expect(vi.mocked(apiTrackEvent).mock.calls).toEqual([
      ["shelf_book_added", { bookId: "5", status: "want_to_read", source: "reading_intent" }],
      ["shelf_status_changed", { bookId: "5", fromStatus: "want_to_read", toStatus: "reading", source: "shelf_page", pageType: "own" }],
      ["shelf_book_removed", { bookId: "5", status: "reading", source: "shelf_page", pageType: "own" }],
    ]);
  });

  it("учитывает очистку непустой гостевой полки один раз", async () => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: false } as never);
    const user = userEvent.setup();
    renderProvider();
    await user.click(screen.getByText("Читаю"));
    vi.mocked(apiTrackEvent).mockClear();
    await user.click(screen.getByText("Очистить"));
    await user.click(screen.getByText("Очистить"));
    expect(apiTrackEvent).toHaveBeenCalledExactlyOnceWith("shelf_books_cleared", {
      count: 1, source: "shelf_page", pageType: "own",
    });
  });

  it.each(["read", "reading"] as const)("узнаёт книгу из поиска по серверному ID, предыдущий статус %s", async (status) => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: true } as never);
    vi.mocked(fetchShelf).mockResolvedValue([{ "5": status }, {}]);
    vi.mocked(apiSetShelfStatus).mockResolvedValue({ bookId: 5 } as never);
    window.ym = vi.fn<NonNullable<Window["ym"]>>();
    const user = userEvent.setup();
    renderProvider();
    await screen.findByText("Книг 1");
    await user.click(screen.getByText("Из поиска"));
    await waitFor(() => expect(fetchShelf).toHaveBeenCalledTimes(2));
    expect(window.ym).not.toHaveBeenCalled();
    if (status === "reading") expect(apiTrackEvent).not.toHaveBeenCalled();
    else expect(apiTrackEvent).toHaveBeenCalledExactlyOnceWith("shelf_status_changed", {
      bookId: "5", fromStatus: "read", toStatus: "reading", source: "shelf_search", pageType: "own",
    });
  });

  it("учитывает только подтверждённую сервером очистку полки", async () => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: true } as never);
    vi.mocked(fetchShelf).mockResolvedValue([{ "5": "read" }, {}]);
    vi.mocked(apiRemoveShelfBooks).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(1);
    const user = userEvent.setup();
    renderProvider();
    await screen.findByText("Книг 1");
    await user.click(screen.getByText("Очистить"));
    await waitFor(() => expect(fetchShelf).toHaveBeenCalledTimes(2));
    expect(apiTrackEvent).not.toHaveBeenCalled();
    await user.click(screen.getByText("Очистить"));
    await waitFor(() => expect(apiTrackEvent).toHaveBeenCalledExactlyOnceWith("shelf_books_cleared", {
      count: 1, source: "shelf_page", pageType: "own",
    }));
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
      expect(apiTrackEvent).toHaveBeenCalledWith("shelf_book_added", {
        bookId: "5",
        status: "want_to_read",
        source: "unknown",
      });
    });
  });

  it("гость: установка статуса отправляет накопительный голос, снятие — не отправляет", async () => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: false } as never);
    const user = userEvent.setup();
    renderProvider();

    const button = await screen.findByRole("button", {
      name: "Переключить полку",
    });
    await user.click(button);
    await waitFor(() =>
      expect(castReadingStatusVote).toHaveBeenCalledWith(
        "5",
        "want_to_read",
        expect.any(String),
      ),
    );

    vi.mocked(castReadingStatusVote).mockClear();
    await user.click(button);
    expect(castReadingStatusVote).not.toHaveBeenCalled();
  });

  it("гость: голос уходит по slug, если он известен", async () => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: false } as never);
    const user = userEvent.setup();
    renderProvider();

    await user.click(await screen.findByRole("button", { name: "Из поиска" }));
    await waitFor(() =>
      expect(castReadingStatusVote).toHaveBeenCalledWith(
        "dune",
        "reading",
        expect.any(String),
      ),
    );
  });

  it("авторизованный: при входе переносит гостевые голоса и не вызывает гостевой голос при смене статуса", async () => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: true } as never);
    vi.mocked(fetchShelf).mockResolvedValue([{}, {}] as never);
    vi.mocked(apiSetShelfStatus).mockResolvedValue({ bookId: 5 } as never);
    const user = userEvent.setup();
    renderProvider();

    await waitFor(() =>
      expect(claimGuestReadingVotes).toHaveBeenCalledWith(expect.any(String)),
    );

    await user.click(await screen.findByRole("button", { name: "Из поиска" }));
    expect(castReadingStatusVote).not.toHaveBeenCalled();
  });
});

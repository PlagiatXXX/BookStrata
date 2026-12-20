import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { apiTrackEvent } from "@/lib/analyticsApi";
vi.mock("@/lib/analyticsApi", () => ({ apiTrackEvent: vi.fn() }));
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import PublicShelfPage from "./PublicShelfPage";
import { fetchPublicShelf } from "@/lib/shelfApi";
import { ApiRequestError } from "@/lib/api-client";

vi.mock("@/ui/Header", () => ({ Header: () => null }));
vi.mock("@/ui/Footer", () => ({ Footer: () => <footer>Footer</footer> }));
vi.mock("@/ui/MobileBottomNav", () => ({ MobileBottomNav: () => null }));
vi.mock("@/lib/shelfApi", () => ({
  fetchPublicShelf: vi.fn(),
}));

const owner = { id: 77, username: "owner77", avatarUrl: null, bio: null };

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/users/owner77/shelf"]}>
        <Routes>
          <Route path="/users/:username/shelf" element={<PublicShelfPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PublicShelfPage", () => {
  it("учитывает выбор вкладки и открытие книги гостем без повторного клика и закрытия", async () => {
    vi.mocked(fetchPublicShelf).mockResolvedValue({
      isPublic: true, owner,
      entries: [{ bookId: 10, status: "read", readingSessions: [], plannedStartAt: null,
        book: { id: 10, title: "Дюна", author: "Герберт", pageCount: 560, coverImageUrl: "" } }],
    } as never);
    renderPage();
    const tab = await screen.findByRole("tab", { name: /прочитано/i });
    expect(apiTrackEvent).not.toHaveBeenCalled();
    fireEvent.click(tab);
    fireEvent.click(tab);
    const book = screen.getByRole("button", { name: /дюна, .*560 страниц/i });
    fireEvent.click(book);
    fireEvent.click(book);
    expect(vi.mocked(apiTrackEvent).mock.calls).toEqual([
      ["shelf_tab_changed", { fromStatus: "all", toStatus: "read", source: "public_shelf", pageType: "public" }],
      ["shelf_book_opened", { bookId: "10", status: "read", source: "public_shelf", pageType: "public" }],
    ]);
  });

  it("показывает сетевую ошибку отдельно и позволяет повторить загрузку", async () => {
    vi.mocked(fetchPublicShelf)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ isPublic: false, owner } as never);
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: /Попробовать снова/ }));
    expect(await screen.findByRole("heading", { name: /Полка пользователя owner77 закрыта/ })).toBeInTheDocument();
  });

  it("настоящий 404 показывает состояние отсутствующей полки без кнопки повтора", async () => {
    vi.mocked(fetchPublicShelf).mockRejectedValue(new ApiRequestError("NOT_FOUND", "Не найдено", 404));
    renderPage();

    expect(await screen.findByRole("heading", { name: "Пользователь не найден" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Попробовать снова/ })).not.toBeInTheDocument();
  });

  it("закрытая полка без прав — экран «доступ закрыт», а не 404", async () => {
    vi.mocked(fetchPublicShelf).mockResolvedValue({
      isPublic: false,
      owner,
    } as never);

    renderPage();

    expect(
      await screen.findByRole("heading", { name: /Полка пользователя owner77 закрыта/ }),
    ).toBeInTheDocument();
  });

  it("закрытая полка глазами админа — превью с плашкой", async () => {
    vi.mocked(apiTrackEvent).mockClear();
    vi.mocked(fetchPublicShelf).mockResolvedValue({
      isPublic: false,
      owner,
      isStaffPreview: true,
      entries: [
        {
          bookId: 10,
          status: "read",
          plannedStartAt: null,
          readingSessions: [],
          book: {
            id: 10,
            title: "Дюна",
            author: "Фрэнк Герберт",
            authorSlug: null,
            coverImageUrl: "/dune.jpg",
            genre: null,
            description: null,
            slug: "dune",
            pageCount: 560,
            series: null,
          },
        },
      ],
    } as never);

    renderPage();

    expect(
      await screen.findByText(/вы видите её как администратор/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /дюна, .*560 страниц/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /прочитано/i }));
    fireEvent.click(screen.getByRole("button", { name: /дюна, .*560 страниц/i }));
    expect(apiTrackEvent).not.toHaveBeenCalled();
  });
});

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import PublicShelfPage from "./PublicShelfPage";
import { fetchPublicShelf } from "@/lib/shelfApi";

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
  });
});

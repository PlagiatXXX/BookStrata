import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getFeaturedCollections } from "@/lib/collectionsApi";
import { getPublicTierLists } from "@/lib/tierListApi";
import BlogPage from "./BlogPage";

vi.mock("@/lib/collectionsApi", () => ({
  getFeaturedCollections: vi.fn(),
}));

vi.mock("@/lib/tierListApi", () => ({
  getPublicTierLists: vi.fn(),
}));

vi.mock("@/ui/Footer", () => ({
  Footer: () => <footer data-testid="mock-footer" />,
}));

vi.mock("@/ui/Logo", () => ({
  Logo: () => <span>BookStrata</span>,
}));

function renderBlogPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <BlogPage />
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>,
  );
}

describe("BlogPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getFeaturedCollections).mockResolvedValue([
      {
        id: 1,
        slug: "fantasy-books",
        title: "Фэнтези, которое стоит перечитать",
        type: "curated",
        isFeatured: true,
        coverImageUrl: "/covers/fantasy.webp",
        tags: ["фэнтези"],
        isPublished: true,
        order: 1,
        createdAt: "2026-11-01",
        updatedAt: "2026-11-01",
      },
    ]);
    vi.mocked(getPublicTierLists).mockResolvedValue({
      data: [
        {
          id: "reader-list",
          slug: "reader-list",
          title: "Мои любимые романы",
          createdAt: "2026-11-01",
          updatedAt: "2026-11-01",
          isPublic: true,
          likesCount: 12,
          user: { id: 2, username: "reader" },
        },
      ],
      meta: {
        totalItems: 1,
        itemCount: 1,
        itemsPerPage: 4,
        totalPages: 1,
        currentPage: 1,
      },
    });
  });

  it("показывает настоящие статьи и данные BookStrata", async () => {
    renderBlogPage();

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Книжный вкус — больше, чем оценка",
      }),
    ).toBeInTheDocument();

    expect(
      await screen.findByRole("link", {
        name: /Фэнтези, которое стоит перечитать/,
      }),
    ).toHaveAttribute("href", "/collections/fantasy-books");

    expect(
      screen.getByRole("link", { name: /Мои любимые романы/ }),
    ).toHaveAttribute("href", "/tier-lists/reader-list");

    const storiesSection = document.getElementById("blog-stories");
    expect(storiesSection).not.toBeNull();
    expect(
      within(storiesSection!).getByRole("link", {
        name: /Какой я читатель: тест на читательский ДНК/,
      }),
    ).toHaveAttribute("href", "/blog/kakoy-ya-chitatel");
  });

  it("не дублирует заголовок статьи в постере featured-карточки", () => {
    renderBlogPage();

    const carousel = screen.getByRole("region", { name: "Избранные статьи" });
    const leadCard = within(carousel).getByRole("link", {
      name: /Почему мы не стали копировать Goodreads/,
    });

    expect(
      within(leadCard).getAllByText("Почему мы не стали копировать Goodreads", {
        exact: true,
      }),
    ).toHaveLength(1);
  });

  it("перемещает featured-карусель по кнопке", async () => {
    const user = userEvent.setup();
    renderBlogPage();

    const carousel = screen.getByRole("region", { name: "Избранные статьи" });
    const scrollBy = vi.fn();
    Object.defineProperty(carousel, "scrollBy", { value: scrollBy });

    await user.click(screen.getByRole("button", { name: "Следующая статья" }));

    await waitFor(() => {
      expect(scrollBy).toHaveBeenCalledWith(
        expect.objectContaining({ left: expect.any(Number) }),
      );
    });
  });
});

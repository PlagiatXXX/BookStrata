import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { PopularCommunityTierLists } from "./PopularCommunityTierLists";
import * as tierListApi from "@/lib/tierListApi";

vi.mock("./TrendingNow.css", () => ({}));
vi.mock("@/lib/tierListApi", async () => {
  const actual = await vi.importActual<typeof import("@/lib/tierListApi")>("@/lib/tierListApi");
  return {
    ...actual,
    getPublicTierLists: vi.fn(),
  };
});

function renderSection() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <PopularCommunityTierLists />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("PopularCommunityTierLists", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("рендерит популярные тир-листы сообщества со ссылками внутрь BookStrata и кнопкой 'Все тир-листы'", async () => {
    vi.mocked(tierListApi.getPublicTierLists).mockResolvedValue({
      data: [
        {
          id: "tl-1",
          slug: "best-sci-fi",
          title: "Лучшая научная фантастика",
          createdAt: "2026-01-01",
          updatedAt: "2026-01-01",
          isPublic: true,
          likesCount: 15,
          booksCount: 8,
          user: { id: 1, username: "alice" },
        },
      ],
      meta: { totalItems: 1, itemCount: 1, itemsPerPage: 4, totalPages: 1, currentPage: 1 },
    });

    renderSection();

    await waitFor(() => {
      expect(screen.getByText("Популярные тир-листы сообщества")).toBeInTheDocument();
    });

    const cardLink = screen.getByRole("link", { name: /лучшая научная фантастика/i });
    expect(cardLink).toHaveAttribute("href", "/tier-lists/best-sci-fi");

    const allLink = screen.getByRole("link", { name: /все тир-листы/i });
    expect(allLink).toHaveAttribute("href", "/templates?section=public");
  });

  it("не рендерит секцию при пустом списке", async () => {
    vi.mocked(tierListApi.getPublicTierLists).mockResolvedValue({
      data: [],
      meta: { totalItems: 0, itemCount: 0, itemsPerPage: 4, totalPages: 0, currentPage: 1 },
    });

    const { container } = renderSection();

    await waitFor(() => {
      expect(tierListApi.getPublicTierLists).toHaveBeenCalledWith(1, 4, "likes");
    });

    expect(container.firstChild).toBeNull();
  });
});

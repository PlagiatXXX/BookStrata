// src/pages/BookPage/comic/sections/ComicRatingPanel.spec.tsx
// Минимальная совместимость варианта B с §3: каталожная оценка не показывается,
// при нуле голосов — «Пока нет оценок».
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { ComicRatingPanel } from "./ComicRatingPanel";

vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: () => ({ user: null, isLoading: false }),
}));

const ratingsMock = vi.fn(() => ({ data: { count: 0, overall: null } }));
vi.mock("@/hooks/useBookRating", () => ({
  useBookRatings: () => ratingsMock(),
  useMyBookRating: () => ({ data: null }),
  useRateBook: () => ({ mutate: vi.fn(), isPending: false }),
}));

function renderPanel(
  externalRating?: React.ComponentProps<typeof ComicRatingPanel>["externalRating"],
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ComicRatingPanel bookId={1} externalRating={externalRating} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("ComicRatingPanel (§3-совместимость)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ratingsMock.mockReturnValue({ data: { count: 0, overall: null } } as never);
  });

  it("не показывает каталожную оценку при нуле голосов", () => {
    renderPanel();
    expect(screen.getByText("Пока нет оценок")).toBeInTheDocument();
    expect(screen.queryByText("7.4")).toBeNull();
  });

  it("показывает средний балл читателей, когда голоса есть", () => {
    ratingsMock.mockReturnValue({ data: { count: 4, overall: 6.8 } } as never);
    renderPanel();
    expect(screen.getByText("6.8")).toBeInTheDocument();
    expect(screen.queryByText("Пока нет оценок")).toBeNull();
  });

  it("показывает внешний рейтинг площадок над рейтингом сообщества (§3.3)", () => {
    renderPanel({
      value: 8.4,
      votes: 100,
      platforms: [
        { key: "goodreads", label: "Goodreads", score: 4.2, scale: 5, votes: 100, normalized: 8.4 },
      ],
    });
    expect(screen.getByText("Внешний рейтинг")).toBeInTheDocument();
    expect(screen.getByText("8.4")).toBeInTheDocument();
    expect(screen.getByText("Goodreads")).toBeInTheDocument();
  });

  it("не показывает внешний рейтинг без данных", () => {
    renderPanel(null);
    expect(screen.queryByText("Внешний рейтинг")).toBeNull();
  });
});

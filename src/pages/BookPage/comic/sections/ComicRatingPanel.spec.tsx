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

function renderPanel() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ComicRatingPanel bookId={1} defaultRating={7.4} />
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
});

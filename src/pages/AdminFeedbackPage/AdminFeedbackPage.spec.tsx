import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminFeedbackPage from "./AdminFeedbackPage";

vi.mock("@/hooks/useFeedback", () => ({
  useFeedback: () => ({
    data: {
      pages: [
        [
          {
            id: 1,
            type: "book",
            status: "pending",
            message: "Название: Белая полоса",
            pageUrl: null,
            userEmail: null,
            userId: null,
            user: null,
            createdAt: new Date().toISOString(),
          },
        ],
      ],
    },
    isLoading: false,
    isError: false,
    error: null,
    fetchNextPage: vi.fn(),
    hasNextPage: false,
    isFetchingNextPage: false,
  }),
}));

vi.mock("sileo", () => ({
  sileo: { success: vi.fn(), error: vi.fn() },
}));

describe("AdminFeedbackPage", () => {
  it("показывает тип «Заявка на книгу»", () => {
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AdminFeedbackPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByText("Заявка на книгу")).toBeInTheDocument();
  });
});

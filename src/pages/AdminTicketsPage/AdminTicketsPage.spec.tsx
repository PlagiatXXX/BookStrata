import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminTicketsPage from "./AdminTicketsPage";

vi.mock("@/lib/readingDnaApi", () => {
  const axes = {
    storyFocus: 80,
    emotionalWeight: 70,
    pace: 60,
    darkness: 50,
    scope: 75,
    complexity: 90,
  };
  return {
  getAdminTickets: vi.fn().mockResolvedValue({
    tickets: [
      {
        ticketNumber: "BS-2222-B",
        customName: "Гостевой читатель",
        archetypeName: "Архитектор смыслов",
        motto: "Читаю, чтобы понять",
        theme: "dark",
        axes,
        isPublic: false,
        isGuest: true,
        ownerUsername: null,
        viewsCount: 3,
        shareCount: 1,
        duelsCount: 2,
        createdAt: "2026-01-02T00:00:00.000Z",
      },
      {
        ticketNumber: "BS-3333-C",
        customName: "Элена",
        archetypeName: "Архивариус Бездны",
        motto: null,
        theme: "dark",
        axes,
        isPublic: true,
        isGuest: false,
        ownerUsername: "elenaowow",
        viewsCount: 10,
        shareCount: 0,
        duelsCount: 0,
        createdAt: "2026-01-03T00:00:00.000Z",
      },
    ],
    total: 2,
    limit: 20,
    offset: 0,
  }),
  };
});

describe("AdminTicketsPage", () => {
  it("показывает склад билетов: гостевой приватный и авторизованный публичный", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AdminTicketsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText("BS-2222-B")).toBeInTheDocument();
    expect(screen.getByText("Гость")).toBeInTheDocument();
    expect(screen.getByText("Приватный")).toBeInTheDocument();
    expect(screen.getByText("BS-3333-C")).toBeInTheDocument();
    expect(screen.getByText("elenaowow")).toBeInTheDocument();
    expect(screen.getByText("Архитектор смыслов")).toBeInTheDocument();

    const link = screen.getByRole("link", { name: /BS-2222-B/ });
    expect(link).toHaveAttribute("href", "/reading-dna?ticket=BS-2222-B");
  });
});

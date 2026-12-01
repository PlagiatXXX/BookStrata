import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import SeriesHubPage from "./SeriesHubPage";
import type { PublicSeriesListResult } from "@/lib/seriesApi";

const listSeriesMock = vi.fn();

vi.mock("@/lib/seriesApi", () => ({
  listSeries: (...args: unknown[]) => listSeriesMock(...args),
}));

vi.mock("@/ui/Header", () => ({ Header: () => <div data-testid="header" /> }));
vi.mock("@/ui/Footer", () => ({ Footer: () => <div data-testid="footer" /> }));
vi.mock("@/ui/MobileBottomNav", () => ({ MobileBottomNav: () => null }));

const SAMPLE_LIST: PublicSeriesListResult = {
  items: [
    {
      id: 1,
      name: "Гарри Поттер",
      slug: "garri-potter",
      description: "История юного волшебника.",
      coverImageUrl: null,
      authorId: 10,
      author: { id: 10, name: "Джоан Роулинг", slug: "dzhoan-rouling" },
      booksCount: 8,
      previewCovers: ["https://cdn.example.com/hp1.webp", "https://cdn.example.com/hp2.webp"],
      avgRating: 9.1,
      yearRange: { from: 1997, to: 2016 },
      genres: ["Фэнтези"],
      createdAt: "2026-11-28T00:00:00.000Z",
      updatedAt: "2026-11-28T00:00:00.000Z",
    },
    {
      id: 2,
      name: "Дюна",
      slug: "dyuna",
      description: null,
      coverImageUrl: "https://cdn.example.com/dune.webp",
      authorId: 11,
      author: { id: 11, name: "Фрэнк Герберт", slug: "frenk-gerbert" },
      booksCount: 6,
      previewCovers: ["https://cdn.example.com/dune.webp"],
      avgRating: 8.8,
      yearRange: { from: 1965, to: 1985 },
      genres: ["Научная фантастика"],
      createdAt: "2026-11-28T00:00:00.000Z",
      updatedAt: "2026-11-28T00:00:00.000Z",
    },
  ],
  total: 2,
  page: 1,
  limit: 48,
  availableGenres: ["Фэнтези", "Научная фантастика"],
};

function renderHub() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <HelmetProvider>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/series"]}>
          <Routes>
            <Route path="/series" element={<SeriesHubPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>,
  );
}

describe("SeriesHubPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("рендерит заголовок, карточки циклов со ссылками на /series/:slug и фильтры жанров", async () => {
    listSeriesMock.mockResolvedValue(SAMPLE_LIST);
    renderHub();

    const hpLink = await screen.findByRole("link", { name: /Гарри Поттер/i });
    expect(
      screen.getByRole("heading", { level: 1, name: /книжные циклы/i }),
    ).toBeInTheDocument();
    expect(hpLink).toHaveAttribute("href", "/series/garri-potter");
    expect(screen.getByText("8 книг")).toBeInTheDocument();
    expect(screen.getByText("1997–2016")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Фэнтези" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Научная фантастика" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Фэнтези" })).toHaveAttribute("href", "/topics/fantasy");
    expect(screen.getByRole("link", { name: "Научная фантастика" })).toHaveAttribute("href", "/topics/sci-fi");
  });

  it("переключает фильтр по жанру и сортировку через API", async () => {
    listSeriesMock.mockResolvedValue(SAMPLE_LIST);
    renderHub();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Фэнтези" })).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole("button", { name: "Фэнтези" }));
    await waitFor(() => {
      expect(listSeriesMock).toHaveBeenCalledWith(
        expect.objectContaining({ genre: "Фэнтези" }),
      );
    });

    await userEvent.click(screen.getByRole("button", { name: "По числу книг" }));
    await waitFor(() => {
      expect(listSeriesMock).toHaveBeenCalledWith(
        expect.objectContaining({ sort: "books" }),
      );
    });
  });

  it("показывает пустое состояние при отсутствии совпадений", async () => {
    listSeriesMock.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 48,
      availableGenres: [],
    });
    renderHub();

    await waitFor(() => {
      expect(
        screen.getByText(/циклы по вашему запросу не найдены/i),
      ).toBeInTheDocument();
    });
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { SeriesDetail } from "@/lib/seriesApi";
import SeriesPage from "./SeriesPage";

const { getSeriesMock } = vi.hoisted(() => ({ getSeriesMock: vi.fn() }));

vi.mock("@/lib/seriesApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/seriesApi")>()),
  getSeries: getSeriesMock,
}));
vi.mock("@/components/SEO/SEOHead", () => ({
  SEOHead: ({ description }: { description: string }) => (
    <div data-testid="seo-description" data-description={description} />
  ),
}));
vi.mock("@/ui/Header", () => ({ Header: () => null }));
vi.mock("@/ui/Footer", () => ({ Footer: () => null }));
vi.mock("@/ui/MobileBottomNav", () => ({ MobileBottomNav: () => null }));
vi.mock("@/components/SEO/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/Icon", () => ({ Icon: () => null }));
vi.mock("@/pages/NotFoundPage/NotFoundPage", () => ({ default: () => <p>Цикл не найден</p> }));

const baseSeries: SeriesDetail = {
  id: 1,
  name: "Летопись севера",
  slug: "sever",
  description: null,
  coverImageUrl: null,
  authorId: null,
  author: null,
  createdAt: "2026-12-18T00:00:00.000Z",
  updatedAt: "2026-12-18T00:00:00.000Z",
  books: [],
};

function renderSeriesPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/series/sever"]}>
          <Routes>
            <Route path="/series/:slug" element={<SeriesPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>,
  );
}

describe("SeriesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("показывает пустое состояние и согласованные SEO-метаданные без книг", async () => {
    getSeriesMock.mockResolvedValue(baseSeries);
    renderSeriesPage();

    expect(await screen.findByText("В цикле пока нет опубликованных книг.")).toBeInTheDocument();
    expect(screen.getByTestId("seo-description")).toHaveAttribute(
      "data-description",
      expect.stringContaining("пока нет опубликованных книг"),
    );
    expect(screen.getByRole("heading", { name: "В каком порядке читать" })).toBeInTheDocument();
  });

  it("показывает retry при ошибке загрузки и после повтора отображает серию", async () => {
    getSeriesMock
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({
        ...baseSeries,
        books: [{
          id: 4,
          slug: "first-book",
          title: "Первая книга",
          author: "Автор",
          coverImageUrl: "",
          genre: null,
          rating: null,
          publishedYear: null,
          ageRating: null,
          seriesOrder: 1,
        }],
      });
    renderSeriesPage();

    fireEvent.click(await screen.findByRole("button", { name: "Попробовать снова" }));

    expect(await screen.findByRole("link", { name: "Первая книга" })).toHaveAttribute(
      "href",
      "/books/first-book",
    );
    await waitFor(() => expect(getSeriesMock).toHaveBeenCalledTimes(2));
  });

  it("показывает Not Found, если API не находит цикл", async () => {
    getSeriesMock.mockResolvedValue(null);
    renderSeriesPage();

    expect(await screen.findByText("Цикл не найден")).toBeInTheDocument();
  });
});

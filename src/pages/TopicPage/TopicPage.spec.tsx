// src/pages/TopicPage/TopicPage.spec.tsx
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import TopicPage from "./TopicPage";

vi.mock("@/lib/api-client", () => ({ api: { get: vi.fn() } }));
const seoProps: Record<string, unknown> = {};
vi.mock("@/components/SEO/SEOHead", () => ({
  SEOHead: (p: Record<string, unknown>) => {
    Object.assign(seoProps, p);
    return null;
  },
}));
vi.mock("@/layouts/DashboardLayout/DashboardLayout", () => ({
  DashboardLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/CommunityComponents/CollectionCard", () => ({
  CollectionCard: ({ collection }: { collection: { title: string } }) => (
    <div>{collection.title}</div>
  ),
}));
// TopicMoodMap тянет Книжное ДНК через useMyReadingDna (нужен AuthProvider) —
// в тестах хаба ДНК не проходили
vi.mock("@/hooks/useMyReadingDna", () => ({
  useMyReadingDna: () => ({ dna: null, isLoading: false, isError: false, error: null, refetch: vi.fn() }),
  READING_DNA_ME_QUERY_KEY: ["reading-dna", "me"],
}));

import { api } from "@/lib/api-client";
import type { CollectionItem } from "@/types/collection";

const collection = (id: number, slug: string, title: string): CollectionItem =>
  ({
    id,
    slug,
    title,
    categoryId: "horror",
    type: "curated",
    isPublished: true,
    order: id,
    isFeatured: false,
    coverImageUrl: "",
    tags: [],
    excerpt: "",
    createdAt: "",
    updatedAt: "",
  }) as CollectionItem;

function renderPage(path = "/topics/horror") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/topics/:slug" element={<TopicPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  Object.keys(seoProps).forEach((k) => delete seoProps[k]);
});

describe("TopicPage — хлебные крошки на хаб /collections", () => {
  it("визуальные крошки содержат ссылку обратно на хаб «Подборки книг»", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: [collection(1, "a", "Подборка А"), collection(2, "b", "Подборка Б")],
      meta: { totalItems: 2 },
    });
    renderPage();
    const nav = await screen.findByRole("navigation", { name: "Хлебные крошки" });
    const link = within(nav).getByRole("link", { name: "Подборки книг" });
    expect(link).toHaveProperty("href", expect.stringContaining("/collections"));
  });

  it("JSON-LD breadcrumbs содержат промежуточную крошу хаба", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: [collection(1, "a", "Подборка А"), collection(2, "b", "Подборка Б")],
      meta: { totalItems: 2 },
    });
    renderPage();
    await screen.findByRole("navigation", { name: "Хлебные крошки" });
    const crumbs = seoProps.breadcrumbs as { name: string; url: string }[];
    expect(crumbs).toContainEqual({ name: "Подборки книг", url: "/collections" });
    expect(crumbs[0]).toEqual({ name: "Главная", url: "/" });
  });

  it("в пустом состоянии breadcrumbs тоже ведут на хаб", async () => {
    vi.mocked(api.get).mockResolvedValue({ data: [], meta: { totalItems: 0 } });
    renderPage();
    await screen.findByText(/пока нет подборок/i);
    const crumbs = seoProps.breadcrumbs as { name: string; url: string }[];
    expect(crumbs).toContainEqual({ name: "Подборки книг", url: "/collections" });
  });

  it("несуществующий жанр → рендерит NotFoundPage", async () => {
    renderPage("/topics/unknown-non-existent-genre");
    expect(await screen.findByRole("heading", { name: "Страница не найдена" })).toBeInTheDocument();
  });
});

describe("TopicPage — состояния запроса: ошибка ≠ «подборок нет»", () => {
  const httpError = (status: number) =>
    Object.assign(new Error(`HTTP ${status}`), { status });

  it("500 от API → экран ошибки с «Повторить», без noindex, с data-loading", async () => {
    vi.mocked(api.get).mockRejectedValue(httpError(500));
    const { container } = renderPage();
    // Экран ошибки появляется только после исчерпания ретраев (backoff ~3 с)
    expect(
      await screen.findByRole("button", { name: "Повторить" }, { timeout: 8000 }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Не удалось открыть жанр/)).toBeInTheDocument();
    expect(screen.queryByText(/пока нет подборок/i)).not.toBeInTheDocument();
    expect(seoProps.noindex).toBeFalsy();
    expect(container.querySelector("[data-loading]")).not.toBeNull();
  });

  it("404 от API → «подборок нет» и noindex (как раньше)", async () => {
    vi.mocked(api.get).mockRejectedValue(httpError(404));
    renderPage();
    expect(await screen.findByText(/пока нет подборок/i)).toBeInTheDocument();
    expect(seoProps.noindex).toBe(true);
  });

  it("кнопка «Назад» есть; без истории переходов ведёт на /collections", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: [collection(1, "a", "Подборка А"), collection(2, "b", "Подборка Б")],
      meta: { totalItems: 2 },
    });
    renderPage();
    const back = await screen.findByRole("link", { name: /Назад/ });
    expect(back).toHaveProperty("href", expect.stringContaining("/collections"));
  });

  it("счётчик подборок склоняется правильно: 2 → «2 подборки»", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: [collection(1, "a", "Подборка А"), collection(2, "b", "Подборка Б")],
      meta: { totalItems: 2 },
    });
    const { container } = renderPage();
    await screen.findByRole("navigation", { name: "Хлебные крошки" });
    expect(container.textContent).toContain("2 подборки");
    expect(container.textContent).not.toContain("2 подборок");
  });

  it("пока запрос идёт — скелетон помечен data-loading", () => {
    vi.mocked(api.get).mockReturnValue(new Promise(() => {}));
    const { container } = renderPage();
    expect(container.querySelector("[data-loading]")).not.toBeNull();
  });
});

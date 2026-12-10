import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import CollectionPage from "./CollectionPage";

vi.mock("./hooks/useCollection", () => ({
  useCollection: vi.fn(),
}));

vi.mock("@/hooks/useBookshelf", () => ({
  useBookshelf: () => ({ shelf: {}, toggleBook: vi.fn() }),
}));

vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: () => ({ user: null, isAuthenticated: false }),
}));

vi.mock("@/layouts/DashboardLayout/DashboardLayout", () => ({
  DashboardLayout: ({ children }: { children: React.ReactNode }) => <div data-testid="dashboard-layout">{children}</div>,
}));

vi.mock("./DefaultCollectionLayout", () => ({
  DefaultCollectionLayout: ({ collection }: { collection: { title: string } }) => (
    <div data-testid="default-layout">{collection.title}</div>
  ),
}));

vi.mock("@/themes/ThemeSection", () => ({
  ThemeSection: () => <div data-testid="theme-section" />,
}));

vi.mock("@/themes/ThemeDecor", () => ({
  ThemeDecor: () => null,
}));

import { useCollection } from "./hooks/useCollection";
import type { CollectionItem } from "@/types/collection";

function renderPage(slug = "horror-classics") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/collections/${slug}`]}>
        <HelmetProvider>
          <Routes>
            <Route path="/collections/:slug" element={<CollectionPage />} />
          </Routes>
        </HelmetProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function makeCollection(overrides: Partial<CollectionItem> = {}): CollectionItem {
  return {
    id: 1,
    slug: "test-collection",
    title: "Тестовая подборка",
    type: "literary",
    content: "<p>Текст статьи</p>",
    excerpt: "Описание подборки",
    isFeatured: false,
    coverImageUrl: "",
    tags: [],
    isPublished: true,
    order: 0,
    theme: null,
    createdAt: "2026-01-15T10:00:00.000Z",
    updatedAt: "2026-02-20T10:00:00.000Z",
    ...overrides,
  };
}

function getJsonLdByType(type: string) {
  return Array.from(document.querySelectorAll('script[type="application/ld+json"]'))
    .map((el) => JSON.parse(el.textContent || "{}"))
    .find((data) => data["@type"] === type);
}

describe("CollectionPage — авторство и тип разметки", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("literary: Article JSON-LD с автором и meta author", async () => {
    vi.mocked(useCollection).mockReturnValue({
      collection: makeCollection(),
      isLoading: false,
      isError: false,
    });

    renderPage("test-collection");
    expect(await screen.findByTestId("default-layout")).toBeInTheDocument();

    const articleLd = getJsonLdByType("Article");
    expect(articleLd.author).toEqual({ "@type": "Person", name: "Фёдор" });
    expect(articleLd.datePublished).toBe("2026-01-15T10:00:00.000Z");
    expect(articleLd.dateModified).toBe("2026-02-20T10:00:00.000Z");
    expect(document.querySelector('meta[name="author"]')?.getAttribute("content")).toBe("Фёдор");
  });

  it("curated: без Article и без meta author", async () => {
    vi.mocked(useCollection).mockReturnValue({
      collection: makeCollection({ type: "curated", content: undefined, tiers: {}, tierOrder: [], books: {} }),
      isLoading: false,
      isError: false,
    });

    renderPage("test-collection");
    expect(await screen.findByTestId("default-layout")).toBeInTheDocument();

    expect(getJsonLdByType("Article")).toBeUndefined();
    expect(document.querySelector('meta[name="author"]')).toBeNull();
  });

  it("literary с темой: byline автора в тематической ветке", async () => {
    vi.mocked(useCollection).mockReturnValue({
      collection: makeCollection({ theme: "autumn" }),
      isLoading: false,
      isError: false,
    });

    renderPage("test-collection");
    expect((await screen.findAllByTestId("theme-section")).length).toBeGreaterThan(0);
    expect(screen.getByText(/Автор: Фёдор/)).toBeInTheDocument();
  });
});

describe("CollectionPage — обработка 404 и ошибок", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("404 от API (collection === null) → рендерит NotFoundPage без Soft-404 редиректа", async () => {
    vi.mocked(useCollection).mockReturnValue({
      collection: null,
      isLoading: false,
      isError: false,
    });

    renderPage("non-existent-collection");

    expect(await screen.findByRole("heading", { name: "Страница не найдена" })).toBeInTheDocument();
  });

  it("ошибка сети (isError === true) → отображает экран ошибки с кнопкой повтора (не NotFoundPage)", async () => {
    vi.mocked(useCollection).mockReturnValue({
      collection: undefined,
      isLoading: false,
      isError: true,
    });

    renderPage("horror-classics");

    expect(await screen.findByText(/не удалось загрузить коллекцию/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /попробовать снова/i })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Страница не найдена" })).not.toBeInTheDocument();
  });

  it("loading: скелетон занимает минимум высоту экрана (футер ниже экрана — без CLS при загрузке)", async () => {
    vi.mocked(useCollection).mockReturnValue({
      collection: undefined,
      isLoading: true,
      isError: false,
    });

    renderPage("horror-classics");

    const skeleton = await screen.findByTestId("collection-loading-skeleton");
    expect(skeleton.className).toContain("min-h-svh");
  });
});

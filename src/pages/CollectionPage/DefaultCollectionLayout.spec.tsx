import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import type { CollectionItem } from "@/types/collection";

vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: () => ({ user: null, isAuthenticated: false }),
}));

vi.mock("@/hooks/useBookshelf", () => ({
  useBookshelf: () => ({ shelf: {}, slugShelf: {}, toggleStatus: vi.fn() }),
}));

vi.mock("@/lib/collectionsApi", () => ({
  getCollections: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/components/AiLibrarian/AiLibrarianModal", () => ({
  AiLibrarianModal: () => null,
}));

import { DefaultCollectionLayout } from "./DefaultCollectionLayout";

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

function renderLayout(collection: CollectionItem) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <HelmetProvider>
          <DefaultCollectionLayout collection={collection} />
        </HelmetProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("DefaultCollectionLayout — byline автора", () => {
  it("literary: показывает «Автор: Фёдор»", async () => {
    renderLayout(makeCollection());
    expect(await screen.findByText("Автор: Фёдор")).toBeInTheDocument();
  });

  it("curated: byline автора нет", async () => {
    renderLayout(
      makeCollection({ type: "curated", content: undefined, tiers: {}, tierOrder: [], books: {} }),
    );
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.queryByText("Автор: Фёдор")).toBeNull();
  });
});

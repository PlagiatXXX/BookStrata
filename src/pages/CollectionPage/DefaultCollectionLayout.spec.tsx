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

  it("curated: data-URI обложка не попадает в ItemList JSON-LD", async () => {
    const collection = makeCollection({
      type: "curated",
      content: undefined,
      tiers: { t1: { id: "t1", title: "S", color: "#fff", bookIds: ["b1"] } },
      tierOrder: ["t1"],
      books: {
        b1: {
          id: "b1",
          title: "Книга с большой обложкой",
          author: "Автор 1",
          coverImageUrl: "data:image/jpeg;base64," + "A".repeat(5000),
          slug: "kniga-s-bolshoy-oblozhkoy",
          genre: "Роман",
          description: "Описание книги",
        },
      } as never,
    });
    renderLayout(collection);

    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    const itemList = Array.from(
      document.querySelectorAll('script[type="application/ld+json"]'),
    )
      .map((el) => JSON.parse(el.textContent || "{}"))
      .find((data) => data["@type"] === "ItemList" && data.name === collection.title);
    expect(itemList).toBeDefined();
    expect(itemList.itemListElement[0].item.image).toBeUndefined();
  });

  it("curated: byline автора нет", async () => {
    renderLayout(
      makeCollection({ type: "curated", content: undefined, tiers: {}, tierOrder: [], books: {} }),
    );
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.queryByText("Автор: Фёдор")).toBeNull();
  });
});

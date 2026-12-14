import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import type { CollectionItem } from "@/types/collection";

vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: () => ({ user: null, isAuthenticated: false }),
}));

const toggleStatus = vi.fn();
vi.mock("@/hooks/useBookshelf", () => ({
  useBookshelf: () => ({ shelf: { "42": "reading" }, slugShelf: { dune: "reading" }, toggleStatus }),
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

  it("показывает текущий статус на обложке и в гиде по slug", async () => {
    renderLayout(makeCollection({
      type: "curated", content: undefined,
      tiers: { t1: { id: "t1", title: "S", color: "#fff", bookIds: ["b1"] } },
      tierOrder: ["t1"],
      books: { b1: { id: "b1", slug: "dune", title: "Дюна", coverImageUrl: "/d.jpg" } } as never,
    }));
    expect(await screen.findByRole("button", { name: "Читаю" })).toBeVisible();
    expect(screen.getByTitle("Читаю")).toBeInTheDocument();
  });

  it("передаёт источник при добавлении на полку из подборки", async () => {
    renderLayout(makeCollection({
      type: "curated", content: undefined,
      tiers: { t1: { id: "t1", title: "S", color: "#fff", bookIds: ["b1"] } },
      tierOrder: ["t1"],
      books: { b1: { id: "b1", title: "Дюна", coverImageUrl: "" } } as never,
    }));
    fireEvent.click(await screen.findByRole("button", { name: /хочу прочитать/i }));
    expect(toggleStatus).toHaveBeenCalledWith("b1", "want_to_read", expect.any(Object), { source: "collection" });
  });

  it("curated без отметок: призыв добавлять книги на полку, а не «отмечать прочитанные»", async () => {
    renderLayout(
      makeCollection({ type: "curated", content: undefined, tiers: {}, tierOrder: [], books: {} }),
    );

    const callout = await screen.findByText(/Сохраняйте понравившиеся книги на полку/);
    expect(callout.textContent).toContain("Сохраняйте понравившиеся книги на полку");
    expect(callout.textContent).not.toContain("как прочитанную");
  });

  it("рождественская коллекция: короткий человеческий H1 и лид вместо длинного SEO-заголовка", async () => {
    renderLayout(
      makeCollection({
        slug: "top-15-rozhdestvenskih-knig-rejting-luchshih-i-chto-pochitat-2026-2027-wcs2dx",
        type: "curated",
        title: "Топ 15 рождественских книг — рейтинг лучших и что почитать 2026-2027",
        content: undefined,
        tiers: {},
        tierOrder: [],
        books: {},
      }),
    );

    const h1 = await screen.findByRole("heading", { level: 1 });
    expect(h1.textContent).toContain("15 книг для рождественских вечеров");
    expect(h1.textContent).not.toContain("Топ 15");
    expect(screen.getByText(/От Диккенса до уютных романов про книжный магазин/)).toBeInTheDocument();
  });

  it("curated: byline автора нет", async () => {
    renderLayout(
      makeCollection({ type: "curated", content: undefined, tiers: {}, tierOrder: [], books: {} }),
    );
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.queryByText("Автор: Фёдор")).toBeNull();
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import type { CollectionItem } from "@/types/collection";

const auth = vi.hoisted(() => vi.fn((): { user: { userId: number } | null; isAuthenticated: boolean } =>
  ({ user: null, isAuthenticated: false })));
vi.mock("@/hooks/useAuthContext", () => ({ useAuth: auth }));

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
  const router = createMemoryRouter([
    { path: "/collections/:slug", element: <DefaultCollectionLayout collection={collection} /> },
    { path: "*", element: <div /> },
  ], { initialEntries: [`/collections/${collection.slug}`] });
  const result = render(
    <QueryClientProvider client={queryClient}>
      <HelmetProvider><RouterProvider router={router} /></HelmetProvider>
    </QueryClientProvider>,
  );
  return { ...result, router };
}

describe("DefaultCollectionLayout — переходы без перезагрузки", () => {
  it.each([
    ["Главная", "/"], ["Рейтинги", "/rankings"], ["Фэнтези", "/topics/fantasy"],
  ])("хлебная крошка «%s» открывает %s в роутере", (name, path) => {
    const { router } = renderLayout(makeCollection({ categoryId: "fantasy" }));
    const link = screen.getByRole("link", { name });
    expect(link).toHaveAttribute("href", path);
    fireEvent.click(link, { detail: 1 });
    expect(router.state.location.pathname).toBe(path);
  });

  it("передаёт подборку в редактор через внутренний маршрут", () => {
    auth.mockReturnValueOnce({ user: { userId: 5 }, isAuthenticated: true });
    const { router } = renderLayout(makeCurated({ slug: "my-collection" }));
    fireEvent.click(screen.getByRole("button", { name: "Составить свой рейтинг" }));
    expect(router.state.location.pathname).toBe("/tier-lists/new");
    expect(new URLSearchParams(router.state.location.search).get("fork")).toBe("my-collection");
  });
});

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
    expect(toggleStatus).toHaveBeenCalledWith("b1", "want_to_read", expect.any(Object), { pulse: true, source: "collection" });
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

function makeCurated(overrides: Partial<CollectionItem> = {}): CollectionItem {
  return makeCollection({
    type: "curated",
    content: undefined,
    tiers: {
      t1: { id: "t1", title: "Шедевр", color: "#E6B655", bookIds: ["b1"] },
      t2: { id: "t2", title: "Хорошо", color: "#6899D1", bookIds: ["b2"] },
    },
    tierOrder: ["t1", "t2"],
    books: {
      b1: {
        id: "b1",
        title: "Книга один",
        author: "Автор первый",
        coverImageUrl: "/1.jpg",
        description: "Описание первой книги.",
        quote: "Цитата первой книги",
        targetAudience: "Любителям первой книги",
      },
      b2: {
        id: "b2",
        title: "Книга два",
        author: "Автор второй",
        coverImageUrl: "/2.jpg",
        description: "Описание второй книги.",
      },
    } as never,
    ...overrides,
  });
}

describe("DefaultCollectionLayout — разворот-инспектор коллекции", () => {
  it("кнопка «Назад к подборкам» ведёт в каталог подборок, а не назад по истории", async () => {
    renderLayout(makeCurated());
    const back = await screen.findByRole("link", { name: /Назад к подборкам/ });
    expect(back).toHaveAttribute("href", "/collections");
  });

  it("разворот находится в шапке-герое наверху, а не в колонке рядом с тир-листом", async () => {
    const { container } = renderLayout(makeCurated());
    const spread = (await screen.findByRole("heading", { level: 2, name: "Книга один" }))
      .closest(".book-spread");
    expect(spread).not.toBeNull();
    expect(container.querySelector("header .book-spread")).toBe(spread);
    expect(container.querySelector(".collection-workspace .book-spread")).toBeNull();
  });

  it("заметки кураторской коллегии — в шапке под бейджем, заголовком и кнопками", async () => {
    const { container } = renderLayout(
      makeCurated({ editorialNote: "Заметка кураторской коллегии." }),
    );
    const noteHeading = await screen.findByRole("heading", {
      level: 2,
      name: "Заметки кураторской коллегии",
    });
    expect(container.querySelector("header")?.contains(noteHeading)).toBe(true);
    expect(container.querySelector(".collection-workspace")?.contains(noteHeading)).toBe(false);

    const badge = screen.getByText(/КУРАТОРСКИЙ ВЫБОР/i);
    const title = screen.getByRole("heading", { level: 1 });
    const askButton = screen.getByRole("button", { name: /Спросить у Букстража/ });
    expect(badge.compareDocumentPosition(noteHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(title.compareDocumentPosition(noteHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(askButton.compareDocumentPosition(noteHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("по умолчанию показывает в развороте первую книгу верхнего яруса", async () => {
    renderLayout(makeCurated());
    expect(
      await screen.findByRole("heading", { level: 2, name: "Книга один" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Шедевр", { selector: ".book-spread__tier" })).toBeInTheDocument();
  });

  it("клик по книге в тир-листе переключает разворот", async () => {
    renderLayout(makeCurated());
    fireEvent.click(
      await screen.findByRole("button", { name: "Выбрать книгу «Книга два»" }),
    );
    expect(screen.getByRole("heading", { level: 2, name: "Книга два" })).toBeInTheDocument();
    expect(screen.getByText("Хорошо", { selector: ".book-spread__tier" })).toBeInTheDocument();
  });

  it("клик по книге прокручивает к развороту на десктопе и планшетах", async () => {
    const scrollIntoView = vi.fn();
    const originalScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("min-width: 1024px"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as typeof window.matchMedia;

    try {
      renderLayout(makeCurated());
      fireEvent.click(
        await screen.findByRole("button", { name: "Выбрать книгу «Книга два»" }),
      );
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
    } finally {
      Element.prototype.scrollIntoView = originalScrollIntoView;
      window.matchMedia = originalMatchMedia;
    }
  });

  it("кнопка «Случайная книга» выбирает другую книгу и не повторяет текущую", async () => {
    renderLayout(makeCurated());
    fireEvent.click(await screen.findByRole("button", { name: /Случайная книга/ }));
    expect(screen.getByRole("heading", { level: 2, name: "Книга два" })).toBeInTheDocument();
  });

  it("кнопка «На полку» в развороте добавляет книгу в планы", async () => {
    toggleStatus.mockClear();
    renderLayout(makeCurated());
    fireEvent.click(await screen.findByRole("button", { name: "На полку" }));
    expect(toggleStatus).toHaveBeenCalledWith(
      "b1",
      "want_to_read",
      expect.objectContaining({ title: "Книга один" }),
      { pulse: true, source: "collection" },
    );
  });

  it("рождественская коллекция остаётся без разворота и случайной книги", async () => {
    renderLayout(
      makeCurated({
        slug: "top-15-rozhdestvenskih-knig-rejting-luchshih-i-chto-pochitat-2026-2027-wcs2dx",
      }),
    );
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Случайная книга/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Выбрать книгу/ })).toBeNull();
  });

  it("literary-подборка не получает разворот", async () => {
    renderLayout(makeCollection());
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Случайная книга/ })).toBeNull();
  });
});

/// <reference types="vitest/globals" />

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { TrendingBooksCarousel } from "./TrendingBooksCarousel";
import type { TrendingBook } from "@/lib/bookApi";

vi.mock("@/hooks/useBookshelf", () => ({
  useBookshelf: () => ({ shelf: {}, slugShelf: {}, toggleStatus: vi.fn() }),
}));
vi.mock("../lib/flyToShelf", () => ({ flyToShelf: vi.fn() }));

// happy-dom не считает scrollWidth/clientWidth — ставим метрики вручную.
// Стабы на прототипе переживают тест, поэтому чистим их в afterEach,
// чтобы не загрязнять остальные тесты файла.
function stubScrollMetrics() {
  Object.defineProperty(HTMLElement.prototype, "scrollWidth", { configurable: true, get: () => 1200 });
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 400 });
}

function clearScrollMetrics() {
  Reflect.deleteProperty(HTMLElement.prototype, "scrollWidth");
  Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
}

afterEach(() => {
  clearScrollMetrics();
});

const mockBooks: TrendingBook[] = [
  {
    id: 1,
    title: "Гарри Поттер и Философский камень",
    author: "Дж. К. Роулинг",
    coverImageUrl: "https://example.com/cover1.webp",
    slug: "harry-potter-1",
  },
  {
    id: 2,
    title: "Властелин Колец",
    author: "Дж. Р. Р. Толкин",
    coverImageUrl: "https://example.com/cover2.webp",
    slug: "lotr",
  },
];

function renderCarousel(books = mockBooks) {
  return render(
    <MemoryRouter>
      <TrendingBooksCarousel books={books} />
    </MemoryRouter>
  );
}

describe("TrendingBooksCarousel", () => {
  it("рендерит заголовок секции и названия книг", () => {
    renderCarousel();

    expect(screen.getByRole("heading", { level: 2, name: "Тренды недели" })).toBeInTheDocument();
    expect(screen.getByText("Гарри Поттер и Философский камень")).toBeInTheDocument();
    expect(screen.getByText("Властелин Колец")).toBeInTheDocument();
  });

  it("кнопки навигации имеют доступные aria-label для программ чтения с экрана", () => {
    // Стрелки рендерятся только при реальной прокрутке ленты (scrollable)
    stubScrollMetrics();
    renderCarousel();

    const prevButton = screen.getByRole("button", { name: "Предыдущие книги" });
    const nextButton = screen.getByRole("button", { name: "Следующие книги" });

    expect(prevButton).toBeInTheDocument();
    expect(nextButton).toBeInTheDocument();
  });

  it("обложки книг не дублируют alt при наличии текстового заголовка рядом", () => {
    const { container } = renderCarousel();

    const images = container.querySelectorAll("img");
    expect(images.length).toBeGreaterThanOrEqual(2);

    images.forEach((img) => {
      // alt должен быть пустым или изображение скрыто от скринридера, чтобы избежать дублирования
      expect(img.getAttribute("alt")).toBe("");
      expect(img.getAttribute("aria-hidden")).toBe("true");
    });
  });

  it("номер места: первая книга — «1», название и автор под обложкой", () => {
    renderCarousel();
    expect(screen.getByText("1", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("Дж. К. Роулинг")).toBeInTheDocument();
  });

  it("кнопка быстрой полки на каждой обложке", () => {
    renderCarousel();
    expect(screen.getByRole("button", { name: /Хочу прочитать: «Гарри Поттер/ })).toBeInTheDocument();
  });

  it("стрелки навигации появляются, когда лента реально прокручивается", () => {
    // happy-dom не считает scrollWidth — ставим метрики вручную до рендера
    Object.defineProperty(HTMLElement.prototype, "scrollWidth", { configurable: true, get: () => 1200 });
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 400 });
    renderCarousel();
    expect(screen.getByRole("button", { name: "Следующие книги" })).toBeInTheDocument();
  });
});

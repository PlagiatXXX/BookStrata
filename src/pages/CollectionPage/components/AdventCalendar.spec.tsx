import { describe, expect, it, vi } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { AdventCalendar } from "./AdventCalendar";
import type { Book } from "@/types";

const books: Book[] = [
  { id: "1", title: "Рождественская песнь в прозе", author: "Чарльз Диккенс", coverImageUrl: "/img/1.webp", slug: "b1" },
  { id: "2", title: "Медведь и соловей", author: "Кэтрин Арден", coverImageUrl: "/img/2.webp", slug: "b2" },
  { id: "3", title: "Снежная девочка", author: "Эовин Айви", coverImageUrl: "/img/3.webp", slug: "b3" },
];

describe("AdventCalendar", () => {
  it("рендерит окошко на каждую книгу; отмеченная книга — открытое окошко с обложкой", () => {
    const { container } = render(
      <AdventCalendar books={books} savedSlugs={new Set(["b2"])} onSelectBook={vi.fn()} />,
    );

    expect(container.querySelectorAll("[data-advent-window]")).toHaveLength(3);

    const closed = container.querySelector('[data-advent-window="b1"]');
    const open = container.querySelector('[data-advent-window="b2"]');
    expect(closed?.getAttribute("data-open")).toBe("false");
    expect(open?.getAttribute("data-open")).toBe("true");
    // внутри открытого окошка — обложка книги
    expect(open?.querySelector("img")).toBeTruthy();
  });

  it("показывает счётчик открытых окошек", () => {
    const { container } = render(
      <AdventCalendar books={books} savedSlugs={new Set(["b1", "b3"])} onSelectBook={vi.fn()} />,
    );
    // счётчик разбит <b> вокруг числа — проверяем по textContent родителя
    expect(container.textContent).toContain("Открыто 2 из 3");
  });

  it("клик по окошку открывает книгу", () => {
    const onSelectBook = vi.fn();
    const { container } = render(
      <AdventCalendar books={books} savedSlugs={new Set()} onSelectBook={onSelectBook} />,
    );

    fireEvent.click(container.querySelector('[data-advent-window="b3"]')!);
    expect(onSelectBook).toHaveBeenCalledWith(books[2]);
  });
});

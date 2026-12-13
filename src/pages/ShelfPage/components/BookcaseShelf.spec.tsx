import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Book } from "@/types";
import { BookcaseShelf } from "./BookcaseShelf";

const books: Book[] = Array.from({ length: 8 }, (_, i) => ({
  id: `book-${i}`,
  title: `Книга ${i}`,
  pageCount: 1000,
})) as Book[];

describe("BookcaseShelf — плотность ряда", () => {
  it("на мобильной ширине ряд заполняется на всю ширину без запаса под открытие", () => {
    Object.defineProperty(window, "innerWidth", {
      value: 390,
      configurable: true,
    });

    const { container } = render(
      <BookcaseShelf books={books} onSelect={vi.fn()} onHover={vi.fn()} />,
    );

    const firstRow = container.querySelector(".bc-rw");
    // толщина корешка 44px, ряд ~274px: 44*5 + 3*4 = 232 <= 274,
    // шестая книга (279) уже не влезает — ждём 5 книг в первом ряду
    expect(firstRow?.querySelectorAll(".bc-book")).toHaveLength(5);
  });
});

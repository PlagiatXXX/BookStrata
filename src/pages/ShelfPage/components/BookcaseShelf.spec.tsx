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

  it("книга с rowStart=true начинает новый ряд, даже если в текущем есть место", () => {
    Object.defineProperty(window, "innerWidth", {
      value: 1200,
      configurable: true,
    });
    const marked: Book[] = books.slice(0, 2).map((book, index) =>
      index === 1 ? { ...book, rowStart: true } : book,
    );

    const { container } = render(
      <BookcaseShelf books={marked} onSelect={vi.fn()} onHover={vi.fn()} />,
    );

    const rows = container.querySelectorAll(".bc-rw");
    expect(rows).toHaveLength(2);
    expect(rows[0]?.querySelectorAll(".bc-book")).toHaveLength(1);
    expect(rows[1]?.querySelectorAll(".bc-book")).toHaveLength(1);
  });

  it("по умолчанию все ряды закрыты и добавление книги в конец не раскрывает ряд", () => {
    Object.defineProperty(window, "innerWidth", {
      value: 1200,
      configurable: true,
    });
    const { container, rerender } = render(
      <BookcaseShelf
        books={books.slice(0, 2)}
        onSelect={vi.fn()}
        onHover={vi.fn()}
      />,
    );

    expect(container.querySelectorAll(".bc-book.is-open")).toHaveLength(0);
    expect(
      container.querySelectorAll('.bc-hit[aria-pressed="true"]'),
    ).toHaveLength(0);

    rerender(
      <BookcaseShelf books={books.slice(0, 3)} onSelect={vi.fn()} onHover={vi.fn()} />,
    );

    expect(container.querySelectorAll(".bc-book.is-open")).toHaveLength(0);
    expect(
      container.querySelectorAll('.bc-hit[aria-pressed="true"]'),
    ).toHaveLength(0);
  });
});

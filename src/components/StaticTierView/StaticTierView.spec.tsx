import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Book, Tier } from "@/types";
import { StaticTierView } from "./StaticTierView";

describe("StaticTierView", () => {
  it("marks read-only tier rows for the mobile stacked layout", () => {
    const tiers: Record<string, Tier> = {
      s: { id: "s", title: "Лучшие", color: "#f00", bookIds: ["book-1"] },
    };
    const books: Record<string, Book> = {
      "book-1": {
        id: "book-1",
        title: "Книга",
        author: "Автор",
        coverImageUrl: "/cover.jpg",
      },
    };

    const { container } = render(
      <StaticTierView tiers={tiers} tierOrder={["s"]} books={books} />,
    );

    expect(container.querySelector(".static-tier-view--mobile-stacked")).not.toBeNull();
    expect(container.querySelector(".nb-tier-row .nb-rank-box")).not.toBeNull();
    expect(container.querySelector(".nb-tier-row .nb-book-track")).not.toBeNull();
  });
});

describe("StaticTierView — выбор книги для разворота", () => {
  const tiers: Record<string, Tier> = {
    s: { id: "s", title: "Лучшие", color: "#f00", bookIds: ["book-1"] },
  };
  const books: Record<string, Book> = {
    "book-1": {
      id: "book-1",
      title: "Книга",
      author: "Автор",
      coverImageUrl: "/cover.jpg",
      slug: "kniga",
      status: "published",
    },
  };

  it("клик по книге вызывает onSelectBook, а не onViewBook", () => {
    const onSelectBook = vi.fn();
    const onViewBook = vi.fn();
    render(
      <StaticTierView
        tiers={tiers}
        tierOrder={["s"]}
        books={books}
        onViewBook={onViewBook}
        onSelectBook={onSelectBook}
        linkToBook
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Выбрать книгу «Книга»" }));
    expect(onSelectBook).toHaveBeenCalledWith(books["book-1"]);
    expect(onViewBook).not.toHaveBeenCalled();
  });

  it("в режиме выбора не рендерит ссылку на страницу книги", () => {
    const { container } = render(
      <StaticTierView
        tiers={tiers}
        tierOrder={["s"]}
        books={books}
        onSelectBook={vi.fn()}
        linkToBook
      />,
    );
    expect(container.querySelector("a")).toBeNull();
  });

  it("помечает выбранную книгу через aria-pressed", () => {
    render(
      <StaticTierView
        tiers={tiers}
        tierOrder={["s"]}
        books={books}
        onSelectBook={vi.fn()}
        selectedBookId="book-1"
      />,
    );
    expect(screen.getByRole("button", { name: "Выбрать книгу «Книга»" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("выбирает книгу с клавиатуры по Enter и Space", () => {
    const onSelectBook = vi.fn();
    render(
      <StaticTierView
        tiers={tiers}
        tierOrder={["s"]}
        books={books}
        onSelectBook={onSelectBook}
      />,
    );
    const button = screen.getByRole("button", { name: "Выбрать книгу «Книга»" });
    fireEvent.keyDown(button, { key: "Enter" });
    fireEvent.keyDown(button, { key: " " });
    expect(onSelectBook).toHaveBeenCalledTimes(2);
  });
});

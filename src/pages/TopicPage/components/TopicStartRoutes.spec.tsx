import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { TopicStartRoutes } from "./TopicStartRoutes";
import type { TopicBook } from "@/types/topic";

const book = (id: number, slug: string): TopicBook => ({
  id,
  slug,
  title: `Книга ${id}`,
  author: "Автор",
  authorRef: null,
  series: null,
  coverImageUrl: "",
  publishedYear: 2020,
  tags: [],
  editorialRating: null,
  collectionsCount: 1,
  mood: null,
  stats: { votes: 0, overall: null, stddev: null, histogram: [0, 0, 0, 0, 0], readers: 0, shelved: 0, dropped: 0 },
});

const routes = [
  { id: "first", title: "Первый маршрут", bookSlugs: ["a", "b", "c"] },
  { id: "second", title: "Второй маршрут", bookSlugs: ["x"] },
];

describe("TopicStartRoutes", () => {
  it("показывает маршрут с ≥2 найденными книгами, второй (1 книга) скрывает", () => {
    render(
      <MemoryRouter>
        <TopicStartRoutes routes={routes} books={[book(1, "a"), book(2, "b"), book(3, "x")]} />
      </MemoryRouter>,
    );
    expect(screen.getByText("Первый маршрут")).toBeInTheDocument();
    expect(screen.getByText("Книга 1")).toBeInTheDocument();
    expect(screen.queryByText("Второй маршрут")).not.toBeInTheDocument();
  });

  it("без маршрутов или без книг — ничего не рендерит", () => {
    const { container, rerender } = render(
      <MemoryRouter>
        <TopicStartRoutes routes={undefined} books={[book(1, "a")]} />
      </MemoryRouter>,
    );
    expect(container.textContent).toBe("");

    rerender(
      <MemoryRouter>
        <TopicStartRoutes routes={routes} books={[]} />
      </MemoryRouter>,
    );
    expect(container.textContent).toBe("");
  });
});

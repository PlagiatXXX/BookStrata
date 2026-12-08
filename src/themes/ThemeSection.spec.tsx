import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CollectionItem } from "@/types/collection";
import { ThemeSection } from "./ThemeSection";

const collection: CollectionItem = {
  id: 1,
  slug: "best-books-list",
  title: "Лучшие книги",
  type: "curated",
  excerpt: "",
  isFeatured: false,
  coverImageUrl: "",
  bookCovers: [],
  tags: [],
  isPublished: true,
  order: 0,
  theme: "autumn",
  tiers: {},
  tierOrder: [],
  books: {},
  unrankedBookIds: [],
  createdAt: "2026-09-08T10:31:40.897Z",
  updatedAt: "2026-10-19T10:00:00.000Z",
};

describe("ThemeSection — автор в hero-секциях", () => {
  it("hero-split: автор — «Команда BookStrata», а не маскот", () => {
    render(<ThemeSection type="hero-split" collection={collection} />);
    expect(screen.getByText("Команда BookStrata")).toBeInTheDocument();
    expect(screen.queryByText("Букстраж")).toBeNull();
  });

  it("hero-full: автор — «Команда BookStrata», а не маскот", () => {
    render(<ThemeSection type="hero-full" collection={collection} />);
    expect(screen.getByText("Команда BookStrata")).toBeInTheDocument();
    expect(screen.queryByText("Букстраж")).toBeNull();
  });
});

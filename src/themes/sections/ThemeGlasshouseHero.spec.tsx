import { render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CollectionItem } from "@/types/collection";
import ThemeGlasshouseHero from "./ThemeGlasshouseHero";

const collection: CollectionItem = {
  id: 1,
  slug: "uyutnye-knigi",
  title: "Тёплая подборка",
  type: "curated",
  categoryId: "cozy",
  excerpt: "",
  isFeatured: false,
  coverImageUrl: "",
  bookCovers: [],
  tags: [],
  isPublished: true,
  order: 0,
  theme: "glasshouse",
  createdAt: "2026-09-08T10:31:40.897Z",
  updatedAt: "2026-10-19T10:00:00.000Z",
};

describe("ThemeGlasshouseHero (prerender fallback)", () => {
  it("в prerender-режиме отдаёт fallback-картинку без абсолютного URL хоста", async () => {
    window.__PRERENDER__ = true;
    const { container } = render(<ThemeGlasshouseHero collection={collection} />);

    const img = await waitFor(() => {
      const el = container.querySelector<HTMLImageElement>(".cd-fallback img");
      if (!el) throw new Error("fallback img ещё нет");
      return el;
    });

    expect(img.getAttribute("src")).toContain("greenhouse");
    expect(img.getAttribute("src")).not.toMatch(/^(https?:)?\/\//);
    expect(img.getAttribute("src")).not.toContain("127.0.0.1");
  });

  it("отдаёт ровно один H1 с заголовком коллекции (canvas-заголовок не в DOM)", () => {
    window.__PRERENDER__ = true;
    const { container } = render(<ThemeGlasshouseHero collection={collection} />);

    const headings = container.querySelectorAll("h1");
    expect(headings).toHaveLength(1);
    expect(headings[0].textContent).toBe(collection.title);
    expect(headings[0].className).toContain("sr-only");
  });
});

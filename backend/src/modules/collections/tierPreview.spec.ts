import { describe, it, expect } from "vitest";
import { buildTierPreview, buildLightBooks } from "./tierPreview.js";

const books = {
  "b-1": { title: "Оно", author: "Кинг", slug: "ono", coverImageUrl: "https://cdn/ono.webp" },
  "b-2": { title: "Сияние", author: "Кинг", slug: null, coverImageUrl: "https://cdn/shining.webp" },
  "b-3": { title: "Дракула", author: "Стокер", slug: "drakula", coverImageUrl: "" },
  "b-4": { title: "Франкенштейн", author: "Шелли", slug: "frank", coverImageUrl: "https://cdn/frank.webp" },
};

describe("buildTierPreview", () => {
  it("берёт первые два непустых тира с обложками в порядке tierOrder, total — все книги тира", () => {
    const tiers = {
      tier_s: { title: "S", color: "#ff3b5c", bookIds: ["b-2", "b-x", "b-1"] },
      tier_a: { title: "A", color: "#ff8a3d", bookIds: ["b-3", "b-4"] },
      tier_b: { title: "B", color: "#3ddc97", bookIds: ["b-4"] },
    };
    const preview = buildTierPreview(tiers, ["tier_s", "tier_a", "tier_b"], books);
    expect(preview).toHaveLength(2);
    expect(preview[0]).toMatchObject({ id: "tier_s", title: "S", color: "#ff3b5c", total: 2 });
    expect(preview[0].books.map((b) => b.key)).toEqual(["b-2", "b-1"]);
    // b-3 без обложки отсекается из books, но попадает в total
    expect(preview[1]).toMatchObject({ id: "tier_a", total: 2 });
    expect(preview[1].books.map((b) => b.key)).toEqual(["b-4"]);
  });

  it("тир без единого coverImageUrl пропускается целиком", () => {
    const tiers = {
      tier_s: { title: "S", color: "#f00", bookIds: ["b-3"] },
      tier_a: { title: "A", color: "#0f0", bookIds: ["b-1"] },
    };
    const preview = buildTierPreview(tiers, ["tier_s", "tier_a"], books);
    expect(preview.map((t) => t.id)).toEqual(["tier_a"]);
  });

  it("без tierOrder сортирует тиры по rank", () => {
    const tiers = {
      t2: { title: "A", color: "#0f0", rank: 2, bookIds: ["b-1"] },
      t1: { title: "S", color: "#f00", rank: 1, bookIds: ["b-2"] },
    };
    expect(buildTierPreview(tiers, undefined, books).map((t) => t.id)).toEqual(["t1", "t2"]);
  });

  it("null/undefined на входе -> пустой массив, лимит книг на тир работает", () => {
    expect(buildTierPreview(undefined, undefined, undefined)).toEqual([]);
    const many = Object.fromEntries(
      Array.from({ length: 12 }, (_, i) => [`b-${i}`, { title: `T${i}`, coverImageUrl: `c${i}` }]),
    );
    const preview = buildTierPreview({ t: { bookIds: Object.keys(many) } }, ["t"], many);
    expect(preview[0].books).toHaveLength(8);
    expect(preview[0].total).toBe(12);
  });
});

describe("buildLightBooks", () => {
  it("оставляет только id и slug, slug отсутствующей книги -> null", () => {
    expect(buildLightBooks({ "b-1": books["b-1"], "b-9": { title: "Без slug" } })).toEqual({
      "b-1": { id: "b-1", slug: "ono" },
      "b-9": { id: "b-9", slug: null },
    });
    expect(buildLightBooks(undefined)).toEqual({});
  });
});

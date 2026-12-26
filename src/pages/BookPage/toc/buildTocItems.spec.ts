// src/pages/BookPage/toc/buildTocItems.spec.ts
import { describe, expect, it } from "vitest";
import { buildTocItems, type TocSource } from "./buildTocItems";

const empty: TocSource = {
  hasContext: false,
  hasGuide: false,
  insights: null,
  charactersCount: 0,
  hasMatch: false,
  commentsTotal: 0,
  hasOtherBooksByAuthor: false,
  similarBooksCount: 0,
  tierListsCount: 0,
  collectionsCount: 0,
  celebritiesCount: 0,
};

describe("buildTocItems", () => {
  it("на пустой книге остаются только отзывы — всегда", () => {
    expect(buildTocItems(empty)).toEqual([
      {
        id: "discussion",
        label: "Отзывы и обсуждение",
        count: 0,
        countLabel: "в обсуждении",
      },
    ]);
  });

  it("порядок пунктов совпадает с порядком разделов §1", () => {
    const items = buildTocItems({
      ...empty,
      hasContext: true,
      hasGuide: true,
      insights: {
        terms: [{ term: "Т", definition: "Д" }],
        frameworks: [{ name: "Ф", description: "Д" }],
        practices: [{ title: "П", description: "Д" }],
        evidence: { strength: "moderate", summary: "Есть данные" },
        questions: ["Вопрос?"],
      } as never,
      charactersCount: 3,
      hasMatch: true,
      commentsTotal: 12,
      hasOtherBooksByAuthor: true,
      similarBooksCount: 4,
      tierListsCount: 2,
      collectionsCount: 1,
    });

    expect(items.map((item) => item.id)).toEqual([
      "guide",
      "match",
      "context",
      "terms",
      "frameworks",
      "practices",
      "evidence",
      "questions",
      "characters",
      "discussion",
      "author-books",
      "similar",
      "tier-lists",
      "collections",
    ]);
  });

  it("счётчики: отзывы, герои и тир-листы", () => {
    const items = buildTocItems({
      ...empty,
      charactersCount: 5,
      commentsTotal: 7,
      tierListsCount: 3,
    });
    expect(items.find((i) => i.id === "discussion")?.count).toBe(7);
    expect(items.find((i) => i.id === "characters")?.count).toBe(5);
    expect(items.find((i) => i.id === "tier-lists")?.count).toBe(3);
  });

  it("пустые смысловые блоки не дают пунктов", () => {
    const items = buildTocItems({
      ...empty,
      insights: {
        terms: [],
        frameworks: [],
        practices: [],
        questions: [],
      } as never,
    });
    expect(items.map((i) => i.id)).toEqual(["discussion"]);
  });

  it("без подборок оглавление ведёт прямо к рекомендациям", () => {
    const items = buildTocItems({ ...empty, celebritiesCount: 2 });
    expect(items).toContainEqual({ id: "celebrities", label: "Кто рекомендует" });
  });

  it("«Отзывы и обсуждение» — подпись пункта обсуждения (решение 24.12)", () => {
    const [discussion] = buildTocItems(empty);
    expect(discussion.label).toBe("Отзывы и обсуждение");
    expect(discussion.id).toBe("discussion");
  });

  it("BookMatch идёт выше углублённого разбора, разбор — до героев", () => {
    const items = buildTocItems({
      ...empty,
      hasGuide: true,
      hasContext: true,
      insights: { terms: [{ term: "Т", definition: "Д" }] } as never,
      charactersCount: 1,
      hasMatch: true,
    });
    const ids = items.map((i) => i.id);
    expect(ids.indexOf("guide")).toBeLessThan(ids.indexOf("match"));
    expect(ids.indexOf("match")).toBeLessThan(ids.indexOf("context"));
    expect(ids.indexOf("context")).toBeLessThan(ids.indexOf("terms"));
    expect(ids.indexOf("terms")).toBeLessThan(ids.indexOf("characters"));
  });
});

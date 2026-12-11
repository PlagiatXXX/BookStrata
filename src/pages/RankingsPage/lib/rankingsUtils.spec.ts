import { describe, it, expect } from "vitest";
import {
  pluralRu, formatBooksCount, shortCollectionTitle, getCollectionAccent,
  readableTextOn, isRecentlyUpdated, getSeasonality, arrangeCollections,
} from "./rankingsUtils";
import type { CollectionItem } from "@/types/collection";

const col = (patch: Partial<CollectionItem>): CollectionItem =>
  ({ id: 1, slug: "s", title: "Т", type: "curated", tags: [], isFeatured: true,
     coverImageUrl: "", isPublished: true, order: 0, createdAt: "", updatedAt: "",
     ...patch }) as CollectionItem;

describe("склонения и заголовки", () => {
  it("pluralRu: 1/2/5/21/11", () => {
    const f: [string, string, string] = ["книга", "книги", "книг"];
    expect([1, 2, 5, 21, 11].map((n) => pluralRu(n, f))).toEqual(
      ["книга", "книги", "книг", "книга", "книг"]);
    expect(formatBooksCount(3)).toBe("3 книги");
  });

  it("shortCollectionTitle срезает SEO-хвост, короткий заголовок не трогает", () => {
    expect(shortCollectionTitle("Топ детективов и триллеров — рейтинг книг 2026"))
      .toBe("Топ детективов и триллеров");
    expect(shortCollectionTitle("Ужасы")).toBe("Ужасы");
  });
});

describe("акценты", () => {
  it("accentColor в приоритете, фолбэк по жанру, дефолт — бирюзовый", () => {
    expect(getCollectionAccent(col({ accentColor: "#ff0000", categoryId: "horror" }))).toBe("#ff0000");
    expect(getCollectionAccent(col({ categoryId: "horror" }))).toBe("#ff3b5c");
    expect(getCollectionAccent(col({ categoryId: "unknown-genre" }))).toBe("#00dbe9");
    expect(getCollectionAccent(col({ accentColor: "не-цвет" }))).toBe("#00dbe9");
  });

  it("categoryId из Object.prototype не протекает: «constructor» → дефолт", () => {
    expect(getCollectionAccent(col({ categoryId: "constructor" }))).toBe("#00dbe9");
  });

  it("readableTextOn: светлый фон -> тёмный текст и наоборот", () => {
    expect(readableTextOn("#ffffff")).toBe("#0b0d14");
    expect(readableTextOn("#000000")).toBe("#ffffff");
    expect(readableTextOn("#f00")).toBe("#0b0d14");
  });
});

describe("свежесть и сезонность", () => {
  const dec = new Date(2026, 11, 11);
  const oct = new Date(2026, 9, 11);

  it("isRecentlyUpdated: 13 дней — да, 15 — нет, пустая дата — нет", () => {
    expect(isRecentlyUpdated("2026-11-29T00:00:00Z", 14, dec)).toBe(true);
    expect(isRecentlyUpdated("2026-11-26T00:00:00Z", 14, dec)).toBe(false);
    expect(isRecentlyUpdated(undefined, 14, dec)).toBe(false);
  });

  it("getSeasonality: theme/tags против месяца", () => {
    expect(getSeasonality(col({ theme: "christmas" }), dec)).toBe("in");
    expect(getSeasonality(col({ theme: "halloween" }), dec)).toBe("out");
    expect(getSeasonality(col({ theme: "halloween" }), oct)).toBe("in");
    expect(getSeasonality(col({ tags: ["winter"] }), dec)).toBe("in");
    expect(getSeasonality(col({ theme: "horror" }), dec)).toBe("none");
  });

  it("тег «constructor» из Object.prototype не крашит и даёт «none»", () => {
    expect(() => getSeasonality(col({ tags: ["constructor"] }), dec)).not.toThrow();
    expect(getSeasonality(col({ tags: ["constructor"] }), dec)).toBe("none");
  });

  it("arrangeCollections: in -> none -> out, featured только у первой сезонной", () => {
    const list = [
      col({ id: 1, theme: "halloween" }),
      col({ id: 2 }),
      col({ id: 3, theme: "christmas" }),
      col({ id: 4, theme: "christmas" }),
    ];
    const arranged = arrangeCollections(list, dec);
    expect(arranged.map((a) => a.collection.id)).toEqual([3, 4, 2, 1]);
    expect(arranged.map((a) => a.featured)).toEqual([true, false, false, false]);
  });
});

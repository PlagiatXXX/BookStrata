import { describe, expect, it } from "vitest";
import {
  isLowValueTierListTitle,
  isTierListIndexable,
} from "./tierListSeoFilter.js";

describe("isLowValueTierListTitle", () => {
  it("помечает названия с хвостом (копия)/(copy) как low-value", () => {
    expect(isLowValueTierListTitle("Моя библиотека (копия)")).toBe(true);
    expect(isLowValueTierListTitle("My list (Copy)")).toBe(true);
  });

  it("не помечает осмысленные названия", () => {
    expect(isLowValueTierListTitle("Моя библиотека")).toBe(false);
    expect(isLowValueTierListTitle("Книги (1)")).toBe(false);
  });
});

describe("isTierListIndexable", () => {
  it("индексирует публичный тир-лист с >= 5 осмысленными книгами независимо от названия", () => {
    expect(
      isTierListIndexable({ isPublic: true, title: "2026", placedBooksCount: 21 }),
    ).toBe(true);
    expect(
      isTierListIndexable({ isPublic: true, title: "Тир-лист", placedBooksCount: 23 }),
    ).toBe(true);
    expect(
      isTierListIndexable({
        isPublic: true,
        title: "да",
        placedBooksCount: 8,
        description: null,
        hasThoughts: false,
      }),
    ).toBe(true);
  });

  it("не индексирует приватные, без названия и с < 5 осмысленными книгами", () => {
    expect(
      isTierListIndexable({ isPublic: false, title: "Топ книг", placedBooksCount: 10 }),
    ).toBe(false);
    expect(
      isTierListIndexable({ isPublic: true, title: "", placedBooksCount: 10 }),
    ).toBe(false);
    expect(
      isTierListIndexable({ isPublic: true, title: "Топ книг", placedBooksCount: 4 }),
    ).toBe(false);
  });
});

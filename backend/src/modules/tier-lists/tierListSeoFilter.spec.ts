import { describe, expect, it } from "vitest";
import { isLowValueTierListTitle } from "./tierListSeoFilter.js";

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

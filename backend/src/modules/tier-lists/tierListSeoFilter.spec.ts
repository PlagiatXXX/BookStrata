import { describe, expect, it } from "vitest";
import { isLowValueTierListTitle, stripCopySuffix } from "./tierListSeoFilter.js";

describe("stripCopySuffix", () => {
  it("снимает хвост (копия)", () => {
    expect(stripCopySuffix("Моя библиотека (копия)")).toBe("Моя библиотека");
  });

  it("снимает все повторяющиеся хвосты", () => {
    expect(stripCopySuffix("Моя библиотека (копия) (копия)")).toBe(
      "Моя библиотека",
    );
  });

  it("снимает (copy) и учитывает регистр", () => {
    expect(stripCopySuffix("My list (Copy)")).toBe("My list");
    expect(stripCopySuffix("My list (КОПИЯ)   ")).toBe("My list");
  });

  it("не ломает обычные названия", () => {
    expect(stripCopySuffix("Копия книги")).toBe("Копия книги");
    expect(stripCopySuffix("Моя библиотека")).toBe("Моя библиотека");
    expect(stripCopySuffix("Книги (1) (копия)")).toBe("Книги (1)");
  });

  it("возвращает исходное название, если остаётся пустая строка", () => {
    expect(stripCopySuffix("(копия)")).toBe("(копия)");
  });

  it("после снятия суффикса название перестаёт быть low-value", () => {
    expect(isLowValueTierListTitle("Моя библиотека (копия)")).toBe(true);
    expect(isLowValueTierListTitle(stripCopySuffix("Моя библиотека (копия)"))).toBe(
      false,
    );
  });
});

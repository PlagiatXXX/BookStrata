import { describe, expect, it } from "vitest";
import {
  buildLinearGradient,
  getPrimaryTierColor,
  getTextColorForBackground,
  isGradientColor,
  parseGradientStops,
} from "./colorUtils";

describe("isGradientColor", () => {
  it("распознаёт linear-gradient строку", () => {
    expect(isGradientColor("linear-gradient(180deg, #ef4444, #f59e0b)")).toBe(true);
  });

  it("обычный hex — не градиент", () => {
    expect(isGradientColor("#ef4444")).toBe(false);
  });
});

describe("buildLinearGradient", () => {
  it("собирает вертикальный градиент из 2 стопов", () => {
    expect(buildLinearGradient(["#ef4444", "#f59e0b"])).toBe(
      "linear-gradient(180deg, #ef4444, #f59e0b)",
    );
  });

  it("собирает градиент из 3 стопов", () => {
    expect(buildLinearGradient(["#ef4444", "#f59e0b", "#22c55e"])).toBe(
      "linear-gradient(180deg, #ef4444, #f59e0b, #22c55e)",
    );
  });

  it("один стоп — деградирует в обычный hex", () => {
    expect(buildLinearGradient(["#ef4444"])).toBe("#ef4444");
  });
});

describe("parseGradientStops", () => {
  it("достаёт hex-стопы из градиента", () => {
    expect(
      parseGradientStops("linear-gradient(180deg, #ef4444, #F59E0B, #22c55e)"),
    ).toEqual(["#ef4444", "#f59e0b", "#22c55e"]);
  });

  it("для обычного hex возвращает его самого", () => {
    expect(parseGradientStops("#ef4444")).toEqual(["#ef4444"]);
  });
});

describe("getPrimaryTierColor", () => {
  it("для градиента возвращает первый стоп маленькими буквами", () => {
    expect(
      getPrimaryTierColor("linear-gradient(180deg, #EF4444, #f59e0b)"),
    ).toBe("#ef4444");
  });

  it("для обычного hex возвращает его как есть (lowercase)", () => {
    expect(getPrimaryTierColor("#EF4444")).toBe("#ef4444");
  });

  it("для пустого значения возвращает fallback", () => {
    expect(getPrimaryTierColor("")).toBe("#f59e0b");
    expect(getPrimaryTierColor(undefined)).toBe("#f59e0b");
  });
});

describe("getTextColorForBackground с градиентом", () => {
  it("светлый градиент → чёрный текст", () => {
    expect(
      getTextColorForBackground("linear-gradient(180deg, #ffffff, #fde68a)"),
    ).toBe("black");
  });

  it("тёмный градиент → белый текст", () => {
    expect(
      getTextColorForBackground("linear-gradient(180deg, #111827, #1e3a8a)"),
    ).toBe("white");
  });

  it("обычный hex работает как раньше", () => {
    expect(getTextColorForBackground("#ffffff")).toBe("black");
    expect(getTextColorForBackground("#000000")).toBe("white");
  });
});

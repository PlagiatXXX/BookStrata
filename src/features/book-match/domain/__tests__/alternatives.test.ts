import { describe, it, expect } from "vitest";
import { alternativesMode } from "../alternatives";

describe("alternativesMode (§5)", () => {
  it("90–100 % и 75–89 % — альтернативы скрыты", () => {
    expect(alternativesMode(100)).toBe("hidden");
    expect(alternativesMode(90)).toBe("hidden");
    expect(alternativesMode(89)).toBe("hidden");
    expect(alternativesMode(75)).toBe("hidden");
  });

  it("55–74 % — свёрнуты за кнопкой", () => {
    expect(alternativesMode(74)).toBe("collapsed");
    expect(alternativesMode(55)).toBe("collapsed");
  });

  it("35–54 % и 0–34 % — раскрыты сразу", () => {
    expect(alternativesMode(54)).toBe("expanded");
    expect(alternativesMode(35)).toBe("expanded");
    expect(alternativesMode(0)).toBe("expanded");
  });

  it("без расчёта показывать нечего", () => {
    expect(alternativesMode(null)).toBe("hidden");
    expect(alternativesMode(undefined)).toBe("hidden");
  });
});

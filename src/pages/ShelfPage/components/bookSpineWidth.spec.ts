import { describe, expect, it } from "vitest";
import { getBookSpineWidth } from "./bookSpineWidth";

describe("getBookSpineWidth", () => {
  it("makes books with more pages thicker", () => {
    expect(getBookSpineWidth(700)).toBeGreaterThan(getBookSpineWidth(120));
  });

  it("clamps extreme page counts to the supported width range", () => {
    expect(getBookSpineWidth(1)).toBe(16);
    expect(getBookSpineWidth(5000)).toBe(44);
  });

  it("uses a neutral width when page count is unknown", () => {
    expect(getBookSpineWidth(null)).toBe(28);
  });
});

import { describe, expect, it } from "vitest";
import { pluralize, booksCountText } from "./plural";

describe("pluralize", () => {
  const forms: [string, string, string] = ["книга", "книги", "книг"];

  it.each([
    [1, "книга"],
    [2, "книги"],
    [3, "книги"],
    [4, "книги"],
    [5, "книг"],
    [11, "книг"],
    [12, "книг"],
    [14, "книг"],
    [21, "книга"],
    [22, "книги"],
    [24, "книги"],
    [25, "книг"],
    [31, "книга"],
    [32, "книги"],
    [101, "книга"],
    [111, "книг"],
    [0, "книг"],
  ])("pluralize(%i) → %s", (n, expected) => {
    expect(pluralize(n, forms)).toBe(expected);
  });

  it("дробные и отрицательные — через trunc/abs", () => {
    expect(pluralize(-21, forms)).toBe("книга");
    expect(pluralize(1.9, forms)).toBe("книга");
  });
});

describe("booksCountText", () => {
  it("число + слово", () => {
    expect(booksCountText(1)).toBe("1 книга");
    expect(booksCountText(21)).toBe("21 книга");
    expect(booksCountText(5)).toBe("5 книг");
  });
});

import { describe, expect, it } from "vitest";
import { buildApiBaseUrl } from "./config";

describe("buildApiBaseUrl", () => {
  it("без VITE_API_URL отдаёт относительный /api", () => {
    expect(buildApiBaseUrl(undefined)).toBe("/api");
    expect(buildApiBaseUrl("")).toBe("/api");
  });

  it("добавляет /api к заданному origin", () => {
    expect(buildApiBaseUrl("https://api.bookstrata.ru")).toBe(
      "https://api.bookstrata.ru/api",
    );
  });
});

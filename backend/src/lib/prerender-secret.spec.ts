import { describe, it, expect } from "vitest";
import {
  resolvePrerenderSecret,
  KNOWN_DEFAULT_PRERENDER_SECRET,
} from "./prerender-secret.js";

describe("resolvePrerenderSecret (P7)", () => {
  it("production с явным уникальным секретом → как есть", () => {
    expect(resolvePrerenderSecret("production", "s3cr3t-unique-123")).toBe("s3cr3t-unique-123");
  });

  it("production без секрета → ошибка (сервер не стартует с публичным дефолтом)", () => {
    expect(() => resolvePrerenderSecret("production", undefined)).toThrow(/PRERENDER_SECRET/);
    expect(() => resolvePrerenderSecret("production", "")).toThrow(/PRERENDER_SECRET/);
  });

  it("production с известным дефолтным значением → ошибка", () => {
    expect(() =>
      resolvePrerenderSecret("production", KNOWN_DEFAULT_PRERENDER_SECRET),
    ).toThrow(/PRERENDER_SECRET/);
  });

  it("dev/test без секрета → прежний дефолт (локальная разработка не ломается)", () => {
    expect(resolvePrerenderSecret("development", undefined)).toBe(
      KNOWN_DEFAULT_PRERENDER_SECRET,
    );
    expect(resolvePrerenderSecret("test", "")).toBe(KNOWN_DEFAULT_PRERENDER_SECRET);
  });

  it("dev с явным секретом → явный", () => {
    expect(resolvePrerenderSecret("development", "dev-secret")).toBe("dev-secret");
  });
});

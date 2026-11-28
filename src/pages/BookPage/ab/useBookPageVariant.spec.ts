import { describe, it, expect } from "vitest";
import {
  hashToBucket,
  resolveBookPageVariant,
} from "./useBookPageVariant";

describe("useBookPageVariant / resolveBookPageVariant", () => {
  it("детерминированно возвращает один и тот же вариант для одного anonymousId", () => {
    const first = resolveBookPageVariant("anon-user-12345", null);
    const second = resolveBookPageVariant("anon-user-12345", null);
    expect(first).toEqual(second);
    expect(first.isOverride).toBe(false);
  });

  it("делит 1000 разных anonymousId близко к 50/50", () => {
    let countA = 0;
    let countB = 0;
    for (let i = 0; i < 1000; i += 1) {
      const { variant } = resolveBookPageVariant(`visitor-${i}-uuid`, null);
      if (variant === "A") countA += 1;
      else countB += 1;
    }
    expect(countA).toBeGreaterThan(430);
    expect(countB).toBeGreaterThan(430);
    expect(countA + countB).toBe(1000);
  });

  it("hashToBucket всегда возвращает число в диапазоне 0..99", () => {
    for (const sample of ["", "a", "user-1", "long-uuid-9f8e7d6c5b4a"]) {
      const b = hashToBucket(sample);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThan(100);
    }
  });

  it("при пререндере или webdriver всегда отдаёт контрольный вариант A", () => {
    // Найдём ID, который обычно попадает в B
    let idForB = "test-0";
    for (let i = 0; i < 200; i += 1) {
      const candidate = `test-${i}`;
      if (resolveBookPageVariant(candidate, null).variant === "B") {
        idForB = candidate;
        break;
      }
    }
    expect(resolveBookPageVariant(idForB, null).variant).toBe("B");
    expect(
      resolveBookPageVariant(idForB, null, { isPrerender: true }),
    ).toEqual({ variant: "A", isOverride: false });
    expect(
      resolveBookPageVariant(idForB, null, { isWebdriver: true }),
    ).toEqual({ variant: "A", isOverride: false });
  });

  it("поддерживает ручной QA-оверрайд ?ab_book=A и ?ab_book=B с флагом isOverride", () => {
    expect(resolveBookPageVariant("any-id", "a")).toEqual({
      variant: "A",
      isOverride: true,
    });
    expect(resolveBookPageVariant("any-id", "B")).toEqual({
      variant: "B",
      isOverride: true,
    });
    // Некорректное значение игнорируется
    expect(resolveBookPageVariant("any-id", "C").isOverride).toBe(false);
  });
});

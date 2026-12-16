import { describe, it, expect } from "vitest";
import { DAILY_QUESTIONS } from "./dailyQuestions.data.js";
import type { DnaAxisKey } from "./archetypes.data.js";

const AXES: DnaAxisKey[] = [
  "storyFocus", "emotionalWeight", "pace", "darkness", "scope", "complexity",
];

describe("DAILY_QUESTIONS (пилот)", () => {
  it("содержит не меньше 12 шаблонов с уникальными id", () => {
    expect(DAILY_QUESTIONS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(DAILY_QUESTIONS.map((q) => q.id)).size).toBe(DAILY_QUESTIONS.length);
  });

  it("у каждого шаблона ≥3 вариантов и минимум один нулевой", () => {
    for (const q of DAILY_QUESTIONS) {
      expect(q.options.length).toBeGreaterThanOrEqual(3);
      expect(q.options.some((o) => Object.keys(o.signals).length === 0)).toBe(true);
      for (const o of q.options) {
        expect(o.label.trim().length).toBeGreaterThan(0);
        expect(o.effectText.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("сигналы — только валидные оси и только ±1", () => {
    for (const q of DAILY_QUESTIONS) {
      for (const axis of q.axes) expect(AXES).toContain(axis);
      for (const o of q.options) {
        for (const [axis, value] of Object.entries(o.signals)) {
          expect(AXES).toContain(axis);
          expect(value === 1 || value === -1).toBe(true);
        }
      }
    }
  });

  it("каждая ось покрыта минимум двумя шаблонами", () => {
    for (const axis of AXES) {
      const count = DAILY_QUESTIONS.filter((q) => q.axes.includes(axis)).length;
      expect(count).toBeGreaterThanOrEqual(2);
    }
  });
});

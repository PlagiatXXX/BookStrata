import { describe, it, expect } from "vitest";
import { DAILY_QUESTIONS } from "./dailyQuestions.data.js";
import type { DnaAxisKey } from "./archetypes.data.js";

const AXES: DnaAxisKey[] = [
  "storyFocus", "emotionalWeight", "pace", "darkness", "scope", "complexity",
];

describe("DAILY_QUESTIONS", () => {
  it("содержит не меньше 48 шаблонов с уникальными непустыми id", () => {
    expect(DAILY_QUESTIONS.length).toBeGreaterThanOrEqual(48);
    expect(new Set(DAILY_QUESTIONS.map((q) => q.id)).size).toBe(DAILY_QUESTIONS.length);
    for (const q of DAILY_QUESTIONS) {
      expect(q.id.trim().length).toBeGreaterThan(0);
      expect(q.text.trim().length).toBeGreaterThan(0);
    }
  });

  it("у каждого шаблона ≥3 вариантов и ровно один нулевой", () => {
    for (const q of DAILY_QUESTIONS) {
      expect(q.options.length).toBeGreaterThanOrEqual(3);
      const zeroOptions = q.options.filter(
        (o) => Object.keys(o.signals).length === 0,
      );
      expect(zeroOptions.length, q.id).toBe(1);
      for (const o of q.options) {
        expect(o.label.trim().length).toBeGreaterThan(0);
        expect(o.effectText.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("сигналы — только валидные оси, только ±1 и только оси самого шаблона", () => {
    for (const q of DAILY_QUESTIONS) {
      for (const axis of q.axes) expect(AXES).toContain(axis);
      for (const o of q.options) {
        for (const [axis, value] of Object.entries(o.signals)) {
          expect(AXES).toContain(axis);
          expect(q.axes).toContain(axis as DnaAxisKey);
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

  it("покрывает все 15 пар осей минимум двумя сценариями", () => {
    // пара засчитывается шаблону, только если обе её оси входят в его axes
    for (let i = 0; i < AXES.length; i++) {
      for (let j = i + 1; j < AXES.length; j++) {
        const axisA = AXES[i];
        const axisB = AXES[j];
        const count = DAILY_QUESTIONS.filter(
          (q) => q.axes.includes(axisA) && q.axes.includes(axisB),
        ).length;
        expect(count, `${axisA}+${axisB}`).toBeGreaterThanOrEqual(2);
      }
    }
  });
});

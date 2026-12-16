import { describe, it, expect } from "vitest";
import {
  computeDailyAdjustment,
  pickNextTemplateId,
  isValidLocalDate,
} from "./readingDnaDaily.logic.js";
import { DAILY_QUESTIONS } from "./dailyQuestions.data.js";

describe("computeDailyAdjustment", () => {
  it("пустой вход — пустой агрегат", () => {
    expect(computeDailyAdjustment([])).toEqual({});
  });

  it("порог 4: net +3 не двигает ось", () => {
    const answers = Array(3).fill({ signals: { pace: 1 } });
    expect(computeDailyAdjustment(answers)).toEqual({});
  });

  it("net +5 даёт +5, кап ±6", () => {
    const five = Array(5).fill({ signals: { pace: 1 } });
    expect(computeDailyAdjustment(five)).toEqual({ pace: 5 });
    const ten = Array(10).fill({ signals: { pace: 1 } });
    expect(computeDailyAdjustment(ten)).toEqual({ pace: 6 });
  });

  it("противоположные голоса вычитаются; нулевые не двигают", () => {
    const answers = [
      ...Array(5).fill({ signals: { darkness: 1 } }),
      ...Array(2).fill({ signals: { darkness: -1 } }),
      { signals: {} },
    ];
    expect(computeDailyAdjustment(answers)).toEqual({}); // net = +3 < 4
  });
});

describe("isValidLocalDate", () => {
  it("принимает корректную дату не дальше завтрашней", () => {
    expect(isValidLocalDate("2026-12-16", "2026-12-16")).toBe(true);
    expect(isValidLocalDate("2026-12-17", "2026-12-16")).toBe(true);
    expect(isValidLocalDate("2026-12-18", "2026-12-16")).toBe(false);
    expect(isValidLocalDate("16.12.2026", "2026-12-16")).toBe(false);
    expect(isValidLocalDate("2026-13-01", "2026-12-16")).toBe(false);
  });
});

describe("pickNextTemplateId", () => {
  const zeroCoverage = {
    storyFocus: 0, emotionalWeight: 0, pace: 0, darkness: 0, scope: 0, complexity: 0,
  };

  it("не возвращает отвеченные и исключённый шаблоны", () => {
    const picked = pickNextTemplateId({
      dnaId: 1, profileVersion: 1, issuedCount: 1,
      answeredTemplateIds: new Set(["slow-plot-alive-heroes"]),
      excludeTemplateId: "draining-book",
      coverageByAxis: zeroCoverage,
    });
    expect(picked).not.toBe("slow-plot-alive-heroes");
    expect(picked).not.toBe("draining-book");
    expect(picked).not.toBeNull();
  });

  it("детерминирован для одинаковых входных данных", () => {
    const input = {
      dnaId: 42, profileVersion: 2, issuedCount: 3,
      answeredTemplateIds: new Set<string>(), coverageByAxis: zeroCoverage,
    };
    expect(pickNextTemplateId(input)).toBe(pickNextTemplateId(input));
  });

  it("исчерпанный банк — null", () => {
    const all = DAILY_QUESTIONS.map((q) => q.id);
    expect(pickNextTemplateId({
      dnaId: 1, profileVersion: 1, issuedCount: 99,
      answeredTemplateIds: new Set(all), coverageByAxis: zeroCoverage,
    })).toBeNull();
  });
});

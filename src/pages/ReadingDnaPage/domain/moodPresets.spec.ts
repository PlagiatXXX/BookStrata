import { describe, it, expect } from "vitest";
import { applyMoodPreset, MOOD_PRESETS } from "./moodPresets";
import type { DnaAxesData } from "@/lib/readingDnaApi";

const axes: DnaAxesData = {
  storyFocus: 78, emotionalWeight: 58, pace: 54,
  darkness: 50, scope: 100, complexity: 40,
};

describe("moodPresets", () => {
  it("содержит три пресета с русскими подписями", () => {
    expect(MOOD_PRESETS.map((p) => p.label)).toEqual([
      "Для эпики", "В дорогу", "Перезагрузка",
    ]);
  });

  it("epic возвращает оси без изменений и не мутирует вход", () => {
    const snapshot = { ...axes };
    const result = applyMoodPreset(axes, "epic");
    expect(result).toEqual(axes);
    expect(result).not.toBe(axes);
    expect(axes).toEqual(snapshot);
  });

  it("road поднимает сюжет/темп и снижает сложность/масштаб", () => {
    expect(applyMoodPreset(axes, "road")).toEqual({
      storyFocus: 93, emotionalWeight: 58, pace: 74,
      darkness: 50, scope: 90, complexity: 25,
    });
  });

  it("reset приглушает мрачность и тяжесть", () => {
    expect(applyMoodPreset(axes, "reset")).toEqual({
      storyFocus: 78, emotionalWeight: 38, pace: 54,
      darkness: 25, scope: 100, complexity: 40,
    });
  });

  it("clamp ограничивает значения диапазоном 0–100", () => {
    const edge: DnaAxesData = {
      storyFocus: 95, emotionalWeight: 10, pace: 95,
      darkness: 10, scope: 5, complexity: 5,
    };
    const road = applyMoodPreset(edge, "road");
    expect(road.storyFocus).toBe(100);
    expect(road.pace).toBe(100);
    expect(road.complexity).toBe(0);
    expect(road.scope).toBe(0);
    const reset = applyMoodPreset(edge, "reset");
    expect(reset.darkness).toBe(0);
    expect(reset.emotionalWeight).toBe(0);
  });
});

import type { DnaAxesData } from "@/lib/readingDnaApi";
import type { MoodParams } from "@/lib/matchApi";

export type MoodPresetId = "epic" | "road" | "reset";

export const MOOD_PRESETS: { id: MoodPresetId; label: string }[] = [
  { id: "epic", label: "Для эпики" },
  { id: "road", label: "В дорогу" },
  { id: "reset", label: "Перезагрузка" },
];

const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

export function applyMoodPreset(axes: DnaAxesData, preset: MoodPresetId): MoodParams {
  if (preset === "epic") return { ...axes };
  if (preset === "road") {
    return {
      ...axes,
      storyFocus: clamp(axes.storyFocus + 15),
      pace: clamp(axes.pace + 20),
      complexity: clamp(axes.complexity - 15),
      scope: clamp(axes.scope - 10),
    };
  }
  return {
    ...axes,
    darkness: clamp(axes.darkness - 25),
    emotionalWeight: clamp(axes.emotionalWeight - 20),
  };
}

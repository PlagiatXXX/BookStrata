import type { DnaAxisKey } from "./archetypes.data.js";
import { DAILY_QUESTIONS } from "./dailyQuestions.data.js";

export const DAILY_ADJUSTMENT_THRESHOLD = 4;
export const DAILY_ADJUSTMENT_CAP = 6;

export type DailySignals = Partial<Record<DnaAxisKey, 1 | -1>>;

export function computeDailyAdjustment(
  answers: Array<{ signals: DailySignals }>,
): Partial<Record<DnaAxisKey, number>> {
  const net = new Map<DnaAxisKey, number>();
  for (const a of answers) {
    for (const [axis, value] of Object.entries(a.signals) as Array<[DnaAxisKey, 1 | -1]>) {
      net.set(axis, (net.get(axis) ?? 0) + value);
    }
  }
  const result: Partial<Record<DnaAxisKey, number>> = {};
  for (const [axis, value] of net) {
    if (Math.abs(value) >= DAILY_ADJUSTMENT_THRESHOLD) {
      result[axis] = Math.max(-DAILY_ADJUSTMENT_CAP, Math.min(DAILY_ADJUSTMENT_CAP, value));
    }
  }
  return result;
}

function seedIndex(dnaId: number, profileVersion: number, issuedCount: number, modulo: number): number {
  let hash = 5381;
  const seed = `${dnaId}:${profileVersion}:${issuedCount}`;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) + hash + seed.charCodeAt(i)) | 0;
  }
  return ((hash >>> 0) % modulo + modulo) % modulo;
}

export function pickNextTemplateId(input: {
  dnaId: number;
  profileVersion: number;
  issuedCount: number;
  answeredTemplateIds: ReadonlySet<string>;
  excludeTemplateId?: string | null;
  coverageByAxis: Record<DnaAxisKey, number>;
}): string | null {
  const candidates = DAILY_QUESTIONS.filter(
    (q) => !input.answeredTemplateIds.has(q.id) && q.id !== input.excludeTemplateId,
  );
  if (candidates.length === 0) return null;

  const score = (axes: DnaAxisKey[]) =>
    axes.reduce((sum, axis) => sum + (input.coverageByAxis[axis] ?? 0), 0);
  const minScore = Math.min(...candidates.map((q) => score(q.axes)));
  const pool = candidates.filter((q) => score(q.axes) === minScore);
  const picked = pool[seedIndex(input.dnaId, input.profileVersion, input.issuedCount, pool.length)];
  return picked?.id ?? null;
}

export function isValidLocalDate(value: string, todayUtc: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  return value <= addOneDay(todayUtc);
}

function addOneDay(yyyyMmDd: string): string {
  const d = new Date(`${yyyyMmDd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

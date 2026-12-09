import type { CSSProperties } from "react";

/*
  Декоративный рельеф: полосы осадочных слоёв и контурные линии.
  Генерация детерминированная (без Math.random) — пререндер и клиент
  рисуют одинаковые пути.
*/

const W = 1440;

function wave(x: number, seed: number, amp: number): number {
  return Math.sin(x / 140 + seed) * amp + Math.sin(x / 57 + seed * 2.3) * amp * 0.35;
}

function wavePath(base: number, seed: number, amp: number, step: number): string {
  let d = "";
  for (let x = 0; x <= W; x += step) {
    d += `${x === 0 ? "M" : "L"}${x} ${(base + wave(x, seed, amp)).toFixed(1)}`;
  }
  return d;
}

interface StrataBandsProps {
  height: number;
  /** y первой волны */
  top: number;
  /** расстояние между слоями */
  gap: number;
  amp: number;
  seed?: number;
  className?: string;
  style?: CSSProperties;
}

export function StrataBands({ height, top, gap, amp, seed = 0, className = "lp-strata", style }: StrataBandsProps) {
  const paths = [0, 1, 2].map(
    (k) => `${wavePath(top + k * gap, seed + k * 1.7, amp, 20)}L${W} ${height}L0 ${height}Z`,
  );
  return (
    <svg className={className} style={style} viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {paths.map((d, k) => (
        <path key={k} d={d} className={`lp-strata__l${k + 1}`} />
      ))}
    </svg>
  );
}


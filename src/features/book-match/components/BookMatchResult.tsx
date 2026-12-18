// src/features/book-match/components/BookMatchResult.tsx
// Объяснения совпадения: отсортированные строки по осям (включая жанровую) и сброс.
// Счёт и уровень рендерит BookMatch под диаграммой.

import { CheckCircle2, AlertTriangle, XCircle, RotateCcw } from "lucide-react";
import { sortDiffsForDisplay, describeAxisVerdict } from "../domain/explainMatch";
import type { MatchResult } from "../domain/types";

interface BookMatchResultProps {
  result: MatchResult;
  onReset: () => void;
  /** Показывать ли кнопку сброса (в базовом режиме ДНК сбрасывать нечего) */
  canReset?: boolean;
}

export function BookMatchResult({ result, onReset, canReset = true }: BookMatchResultProps) {
  const rows = sortDiffsForDisplay(result.diffs);
  return (
    <div className="space-y-2 mt-4">
      {rows.map((d) => {
        const isGenre = d.axis === "genre";
        const isGood = isGenre ? d.bookValue >= 70 : d.absDiff < 20;
        const isBad = isGenre ? d.bookValue < 40 : d.absDiff >= 40;
        const Icon = isGood ? CheckCircle2 : isBad ? XCircle : AlertTriangle;
        const iconClass = isGood ? "text-emerald-400" : isBad ? "text-red-400" : "text-amber-400";
        return (
          <div key={d.axis} className="flex items-start gap-2 text-sm">
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconClass}`} />
            <span className="text-white/70">
              <span className="text-white/90 font-medium">
                {isGenre ? "Жанр" : d.label.split(" ↔ ")[1]}
              </span>
              {" — "}
              {isGenre
                ? d.direction
                : `вы ${d.userValue}, книга ${d.bookValue}: ${describeAxisVerdict(d)}`}
            </span>
          </div>
        );
      })}
      {canReset && (
        <div className="text-center pt-2">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-(--bp-primary)/30 px-3.5 py-2 text-xs font-medium text-(--bp-primary) transition-all duration-200 hover:bg-(--bp-primary)/10 hover:border-(--bp-primary)/50 hover:shadow-[0_0_15px_rgba(255,183,135,0.15)] active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Сбросить настройки
          </button>
        </div>
      )}
    </div>
  );
}

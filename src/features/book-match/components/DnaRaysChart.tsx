// src/features/book-match/components/DnaRaysChart.tsx
// Лучевая диаграмма «вы ↔ книга»: шесть лучей по осям, мини-обложки книги на лучах,
// янтарные точки владельца, обложка книги в центре. Декоративный SVG (aria-hidden):
// текстовой альтернативой служит список объяснений рядом.

import { useId } from "react";
import type { ReadingProfile, SliderAxis } from "../domain/types";
import { AXIS_LABELS } from "../domain/types";

const AXES: SliderAxis[] = ["storyFocus", "emotionalWeight", "pace", "darkness", "scope", "complexity"];

const CX = 210;
const CY = 190;
const R = 126;

function polar(axisIndex: number, value: number): [number, number] {
  const angle = ((-90 + axisIndex * 60) * Math.PI) / 180;
  const r = (R * Math.min(100, Math.max(0, value))) / 100;
  return [CX + r * Math.cos(angle), CY + r * Math.sin(angle)];
}

interface DnaRaysChartProps {
  userAxes: Partial<Record<SliderAxis, number>>;
  book: ReadingProfile;
  bookTitle: string;
  coverUrl?: string | null;
}

export function DnaRaysChart({ userAxes, book, bookTitle, coverUrl }: DnaRaysChartProps) {
  const clipId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const centerClip = `rays-center-${clipId}`;
  const markerClip = `rays-marker-${clipId}`;

  const renderCover = (
    x: number, y: number, w: number, h: number, clip: string, key: string,
  ) =>
    coverUrl ? (
      <>
        <rect key={`${key}-bg`} x={x} y={y} width={w} height={h} rx={3} fill="#3b2d22" />
        <image key={`${key}-img`} href={coverUrl} x={x} y={y} width={w} height={h}
          preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clip})`} />
        <rect key={`${key}-stroke`} x={x} y={y} width={w} height={h} rx={3} fill="none"
          stroke="rgba(255,255,255,.65)" strokeWidth="1.2" />
      </>
    ) : (
      <rect key={key} x={x} y={y} width={w} height={h} rx={3} fill="#3b2d22"
        stroke="rgba(255,255,255,.65)" strokeWidth="1.2" />
    );

  return (
    <svg viewBox="0 0 420 380" className="w-full" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={centerClip}><rect x={CX - 17} y={CY - 26} width={34} height={52} rx={3} /></clipPath>
        <clipPath id={markerClip}><rect x={-10} y={-15} width={20} height={30} rx={2.5} /></clipPath>
      </defs>

      {/* Лучи и деления 25/50/75 */}
      {AXES.map((axis, i) => {
        const [x2, y2] = polar(i, 100);
        return (
          <g key={axis}>
            <line x1={CX} y1={CY} x2={x2} y2={y2} stroke="rgba(245,239,230,.28)" strokeWidth="1.4" />
            {[25, 50, 75].map((tick) => {
              const angle = ((-90 + i * 60) * Math.PI) / 180;
              const [tx, ty] = polar(i, tick);
              return (
                <line key={tick}
                  x1={tx + Math.sin(angle) * 4} y1={ty - Math.cos(angle) * 4}
                  x2={tx - Math.sin(angle) * 4} y2={ty + Math.cos(angle) * 4}
                  stroke="rgba(245,239,230,.4)" strokeWidth="1.4" />
              );
            })}
          </g>
        );
      })}

      {/* Подписи правых полюсов у внешних концов лучей */}
      {AXES.map((axis, i) => {
        const [lx, ly] = polar(i, 100);
        const angle = ((-90 + i * 60) * Math.PI) / 180;
        const labelX = lx + Math.cos(angle) * 22;
        const labelY = ly + Math.sin(angle) * 22;
        const anchor = Math.abs(labelX - CX) < 24 ? "middle" : labelX > CX ? "start" : "end";
        return (
          <text key={axis} x={labelX} y={labelY + 4} textAnchor={anchor}
            fill="rgba(245,239,230,.88)" fontSize="13" fontWeight="600">
            {AXIS_LABELS[axis].right}
          </text>
        );
      })}

      {/* Центр: обложка книги */}
      <circle cx={CX} cy={CY} r={34} fill="rgba(245,158,11,.14)"
        stroke="rgba(245,158,11,.55)" strokeDasharray="3 3" />
      {renderCover(CX - 17, CY - 26, 34, 52, centerClip, "center")}

      {/* Мини-обложки книги на лучах */}
      {AXES.map((axis, i) => {
        const [x, y] = polar(i, book[axis]);
        return (
          <g key={axis} data-book-marker={axis} transform={`translate(${x} ${y})`}>
            <g clipPath={`url(#${markerClip})`}>
              {renderCover(-10, -15, 20, 30, markerClip, `marker-${axis}`)}
            </g>
          </g>
        );
      })}

      {/* Точки владельца — только заданные оси */}
      {AXES.map((axis, i) => {
        const value = userAxes[axis];
        if (typeof value !== "number") return null;
        const [x, y] = polar(i, value);
        return (
          <circle key={axis} data-user-dot={axis} cx={x} cy={y} r={5}
            fill="#f59e0b" stroke="#171310" strokeWidth="1.6" />
        );
      })}
    </svg>
  );
}

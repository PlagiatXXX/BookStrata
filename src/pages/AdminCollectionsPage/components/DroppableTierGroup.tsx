import { memo } from "react";
import { useDroppable } from "@dnd-kit/core";
import { getPrimaryTierColor, isGradientColor } from "@/utils/colorUtils";

interface DroppableTierGroupProps {
  tierId: string;
  label: string;
  color: string;
  unranked?: boolean;
  children: React.ReactNode;
}

export const DroppableTierGroup = memo(function DroppableTierGroup({
  tierId,
  label,
  color,
  unranked,
  children,
}: DroppableTierGroupProps) {
  const { setNodeRef, isOver } = useDroppable({ id: tierId });
  // Бордер градиентом не нарисуешь — для градиентных уровней берём первый стоп
  const borderColor = isGradientColor(color) ? getPrimaryTierColor(color) : color;

  return (
    <div
      ref={setNodeRef}
      className={`curated-editor-tier-group ${isOver ? "curated-editor-tier-group--drag-over" : ""}`}
      style={isOver ? { borderColor: borderColor || "var(--accent-main)" } : undefined}
    >
      <div
        className={`curated-editor-tier-label ${unranked ? "unranked" : ""}`}
        style={unranked ? undefined : { borderLeftColor: borderColor }}
      >
        {label}
      </div>
      {children}
    </div>
  );
});

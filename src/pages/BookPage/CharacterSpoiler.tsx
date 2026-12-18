// src/pages/BookPage/CharacterSpoiler.tsx
// Спойлер в карточке героя (вариант A, Nocturne Editorial).
// Текст всегда остаётся в DOM — скрывается только визуально (blur),
// чтобы SEO-пререндер видел полное описание.
import { useState } from "react";

export interface CharacterSpoilerProps {
  text: string;
  className?: string;
}

export function CharacterSpoiler({
  text,
  className = "",
}: CharacterSpoilerProps) {
  const [open, setOpen] = useState(false);

  const toggle = () => setOpen((prev) => !prev);

  return (
    <div
      role="button"
      tabIndex={0}
      aria-expanded={open}
      aria-label={open ? "Скрыть спойлер" : "Показать спойлер"}
      onClick={toggle}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggle();
        }
      }}
      className={`relative rounded-lg border border-dashed px-3.5 pt-4 pb-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--bp-primary) ${
        open
          ? "border-(--bp-primary)/70"
          : "border-white/30 hover:border-(--bp-primary)/70"
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`absolute -top-2.5 right-3 rounded-sm px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] select-none transition-colors ${
          open
            ? "bg-(--bp-primary) text-(--bp-on-primary)"
            : "bg-(--bp-surface-container-highest) text-white/70"
        }`}
      >
        {open ? "Спойлер · открыт" : "Спойлер · жми"}
      </span>
      <div
        className={`text-[15px] leading-[23px] text-(--bp-on-surface) transition-[filter] duration-200 ${
          open ? "blur-none select-text" : "blur-[6px] select-none"
        }`}
      >
        {text}
      </div>
    </div>
  );
}

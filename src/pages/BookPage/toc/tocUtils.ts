// src/pages/BookPage/toc/tocUtils.ts
// Вспомогательные функции оглавления вынесены из компонента:
// react-refresh требует, чтобы файл с компонентом экспортировал только компоненты.
import { pluralize } from "@/lib/plural";
import type { TocItem } from "./buildTocItems";

/** Плавная прокрутка к секции с учётом prefers-reduced-motion */
export function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const reduce =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

/** Подпись счётчика пункта: «12 мыслей» у отзывов, «3» у героев */
export function formatTocCount(item: TocItem): string | null {
  if (item.count === undefined) return null;
  if (item.id === "characters") return String(item.count);
  return `${item.count} ${pluralize(item.count, ["мысль", "мысли", "мыслей"])}`;
}

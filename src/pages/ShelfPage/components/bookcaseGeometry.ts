import { getBookSpineWidth } from "./bookSpineWidth";

// Чистая геометрия шкафа: без React и DOM, покрывается vitest.

/** Зазор между закрытыми книгами, px */
export const GAP = 3;
/** Дополнительный зазор вокруг открытой книги, px */
export const OPEN_GAP = 16;
/** Ширина обложки / высота книги. 390×590 ≈ 0.66 */
export const COVER_RATIO = 0.66;

/**
 * Настройки ряда для диапазона ширины КОНТЕЙНЕРА (не окна).
 * Числа книг в ряд здесь нет: ряд заполняется по ширине целиком
 * (минус запас под открытие, см. openReserve) — иначе полка пустеет.
 */
export interface Breakpoint {
  minWidth: number;
  height: number;
}

export const DEFAULT_BREAKPOINTS: Breakpoint[] = [
  { minWidth: 0, height: 240 },
  { minWidth: 640, height: 280 },
  { minWidth: 1024, height: 300 },
];

export function pickBreakpoint(
  width: number,
  list: Breakpoint[] = DEFAULT_BREAKPOINTS,
): Breakpoint {
  let picked = list[0]!;
  for (const bp of list) if (width >= bp.minWidth) picked = bp;
  return picked;
}

/**
 * Запас ширины ряда под открытие книги, px. Худший случай — самая тонкая
 * книга в середине ряда: её корешок (minThickness) разворачивается в обложку
 * (coverWidth), а зазоры с обеих сторон растут с GAP до OPEN_GAP.
 * Если ряд заполнен до (rowWidth − openReserve), открытие любой книги
 * не выталкивает последнюю за края ряда.
 */
export function openReserve(coverWidth: number, minThickness: number): number {
  return Math.max(0, coverWidth - minThickness + 2 * (OPEN_GAP - GAP));
}

/** Жадно раскладывает книги по рядам: ряд заполняется до maxWidth целиком */
export function chunkRows<T extends { thickness: number }>(
  items: readonly T[],
  maxWidth: number,
): T[][] {
  const rows: T[][] = [];
  let row: T[] = [];
  let width = 0;
  for (const item of items) {
    const add = (row.length ? GAP : 0) + item.thickness;
    if (row.length && width + add > maxWidth) {
      rows.push(row);
      row = [];
      width = 0;
    }
    width += (row.length ? GAP : 0) + item.thickness;
    row.push(item);
  }
  if (row.length) rows.push(row);
  return rows;
}

export interface RowLayout {
  /** left каждой книги внутри ряда (до центрирования), px */
  slots: number[];
  /** полная ширина ряда с учётом открытой книги */
  width: number;
}

/** Позиции книг; открытая книга занимает ширину обложки и раздвигает соседей */
export function layoutRow(
  thicknesses: readonly number[],
  openIndex: number,
  cover: number,
): RowLayout {
  const slots: number[] = [];
  let x = 0;
  thicknesses.forEach((t, i) => {
    const open = i === openIndex;
    if (i > 0) x += open || i - 1 === openIndex ? OPEN_GAP : GAP;
    slots.push(x);
    x += open ? cover : t;
  });
  return { slots, width: x };
}

/** Сдвиг ряда: книги заполняют ряд слева направо; если открытая книга не влезла — центрируем её, но не выходим за края */
export function rowOffset(
  layout: RowLayout,
  rowWidth: number,
  openIndex: number,
  cover: number,
): number {
  if (openIndex >= 0 && layout.width > rowWidth) {
    const centered = rowWidth / 2 - (layout.slots[openIndex]! + cover / 2);
    return Math.min(0, Math.max(rowWidth - layout.width, centered));
  }
  return 0;
}

// ── Значения по умолчанию, если у книги нет цвета/толщины ──

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const SPINE_PALETTE = [
  "#7a1f2b", "#2f3e46", "#5a4a2e", "#234e52", "#6b705c", "#5b3a29",
  "#3d405b", "#a44a3f", "#1d4e6b", "#3a2f6b", "#2a6f6a", "#8b5e1a",
];

export const colorFor = (id: string): string =>
  SPINE_PALETTE[hash(id) % SPINE_PALETTE.length]!;

/** Детерминированная толщина 28–52 px: у одной книги везде одинаковая */
export const thicknessFor = (id: string): number => 28 + (hash(id + "t") % 25);

/**
 * Толщина корешка книги: от числа страниц (как раньше, минимум 26 px,
 * чтобы вертикальный текст читался), без pageCount — детерминированный хэш.
 */
export function thicknessForBook(
  id: string,
  pageCount: number | null | undefined,
): number {
  if (
    pageCount == null ||
    !Number.isSafeInteger(pageCount) ||
    pageCount <= 0
  ) {
    return thicknessFor(id);
  }
  return Math.max(26, getBookSpineWidth(pageCount));
}

/** Тёмный или светлый текст по яркости фона (только #rgb / #rrggbb) */
export function readableText(color: string): string {
  const m = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1];
  if (!m) return "#fafaf9";
  const full = m.length === 3 ? m.replace(/./g, (c) => c + c) : m;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! > 0.55 ? "#1c1917" : "#fafaf9";
}

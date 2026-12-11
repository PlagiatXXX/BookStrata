import type { CollectionItem } from "@/types/collection";

/* ───────────────────────── Склонения ───────────────────────── */

export function pluralRu(n: number, forms: [string, string, string]): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last === 1) return forms[0];
  if (last >= 2 && last <= 4) return forms[1];
  return forms[2];
}

export const formatBooksCount = (n: number) =>
  `${n} ${pluralRu(n, ["книга", "книги", "книг"])}`;

/* ───────────────────────── Заголовки ───────────────────────── */

/**
 * «Топ детективов и триллеров — рейтинг книг 2026» → «Топ детективов и триллеров».
 * Полный SEO-заголовок остаётся в aria-label, на обороте и на странице подборки.
 */
export function shortCollectionTitle(title: string): string {
  const [head] = title.split(/\s[—–]\s/);
  const trimmed = (head ?? "").trim();
  return trimmed.length >= 8 ? trimmed : title;
}

/* ───────────────────────── Цвета ───────────────────────── */

const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Запасной акцент по жанру, если у подборки не задан accentColor */
const GENRE_ACCENTS: Record<string, string> = {
  fantasy: "#bd00ff",
  "slavic-fantasy": "#ff7a45",
  "sci-fi": "#00dbe9",
  cyberpunk: "#00dbe9",
  dystopia: "#8b9cff",
  horror: "#ff3b5c",
  thriller: "#ff8a3d",
  romance: "#ff6fae",
  classics: "#ffba20",
  "russian-classics": "#ffba20",
  historical: "#d9a35b",
  "non-fiction": "#3ddc97",
  "young-adult": "#7c8cff",
  fiction: "#ecb2ff",
  "foreign-prose": "#ecb2ff",
  adventure: "#3ddc97",
  japanese: "#ff8fb1",
  military: "#9fb36b",
  myths: "#b18cff",
};

export const DEFAULT_ACCENT = "#00dbe9";

export function getCollectionAccent(collection: CollectionItem): string {
  const own = collection.accentColor?.trim();
  if (own && HEX_RE.test(own)) return own;
  const categoryId = collection.categoryId;
  // hasOwn: «constructor»/«toString» в categoryId не должны тянуть значения из прототипа
  if (categoryId && Object.hasOwn(GENRE_ACCENTS, categoryId)) return GENRE_ACCENTS[categoryId];
  return DEFAULT_ACCENT;
}

/** Цвет текста, читаемый на заданном фоне (буква тира на цветной плашке) */
export function readableTextOn(hex: string): string {
  const raw = hex.replace("#", "");
  const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  if (!/^[0-9a-f]{6}$/i.test(full)) return "#ffffff";
  const [r, g, b] = [0, 2, 4]
    .map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.179 ? "#0b0d14" : "#ffffff";
}

/* ───────────────────────── Свежесть ───────────────────────── */

export function isRecentlyUpdated(updatedAt: string | undefined, days = 14, now = new Date()): boolean {
  if (!updatedAt) return false;
  const ts = Date.parse(updatedAt);
  if (Number.isNaN(ts)) return false;
  return now.getTime() - ts < days * 24 * 60 * 60 * 1000;
}

/* ───────────────────────── Сезонность ───────────────────────── */

/**
 * Ключ (theme или тег подборки) → месяцы (1–12), когда подборка «в сезоне».
 * Дополняйте под свои значения theme/tags. «horror» сюда сознательно не входит:
 * это жанровая тема оформления, а не сезон.
 */
export const SEASONAL_KEYS: Record<string, number[]> = {
  christmas: [11, 12, 1],
  "new-year": [12, 1],
  newyear: [12, 1],
  winter: [12, 1, 2],
  halloween: [10],
  autumn: [9, 10, 11],
  fall: [9, 10, 11],
  spring: [3, 4, 5],
  summer: [6, 7, 8],
};

export type Seasonality = "in" | "out" | "none";

export function getSeasonality(collection: CollectionItem, now = new Date()): Seasonality {
  const keys = [collection.theme, ...(collection.tags ?? [])]
    .filter((k): k is string => typeof k === "string" && k.length > 0)
    .map((k) => k.toLowerCase());
  const month = now.getMonth() + 1;
  let isSeasonal = false;
  for (const key of keys) {
    // hasOwn: тег «constructor»/«toString» иначе вернёт значение прототипа и уронит .includes
    if (!Object.hasOwn(SEASONAL_KEYS, key)) continue;
    const months = SEASONAL_KEYS[key];
    isSeasonal = true;
    if (months.includes(month)) return "in";
  }
  return isSeasonal ? "out" : "none";
}

export interface ArrangedCollection {
  collection: CollectionItem;
  seasonality: Seasonality;
  /** Первая подборка «в сезоне» — широкая карточка на 2 колонки */
  featured: boolean;
}

/**
 * Порядок сетки: сначала «в сезоне», затем обычные, в конце — несезонные
 * (Хэллоуин в декабре). Внутри групп сохраняется исходный order.
 */
export function arrangeCollections(list: CollectionItem[], now = new Date()): ArrangedCollection[] {
  const weight: Record<Seasonality, number> = { in: 0, none: 1, out: 2 };
  let featuredGiven = false;
  return list
    .map((collection, index) => ({ collection, index, seasonality: getSeasonality(collection, now) }))
    .sort((a, b) => weight[a.seasonality] - weight[b.seasonality] || a.index - b.index)
    .map(({ collection, seasonality }) => {
      const featured = !featuredGiven && seasonality === "in";
      if (featured) featuredGiven = true;
      return { collection, seasonality, featured };
    });
}

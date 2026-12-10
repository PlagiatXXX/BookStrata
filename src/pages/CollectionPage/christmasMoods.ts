/**
 * Настроения («mood-фильтры») рождественской подборки и чипы Букстража.
 *
 * Кураторская разметка по slug'ам каталога: жанровые теги книг не покрывают
 * настроения вида «с юмором» / «на один вечер», а выдумывать их автоматически
 * нельзя — это ручная редакционная разметка конкретной подборки.
 */

export const CHRISTMAS_COLLECTION_SLUG =
  "top-15-rozhdestvenskih-knig-rejting-luchshih-i-chto-pochitat-2026-2027-wcs2dx";

export type ChristmasMood = "cozy" | "magic" | "classic" | "love" | "short" | "teen" | "fun";

export type ChristmasMoodFilter = "all" | ChristmasMood;

export const MOOD_ORDER: ChristmasMood[] = [
  "cozy",
  "magic",
  "classic",
  "love",
  "short",
  "teen",
  "fun",
];

export const MOOD_LABELS: Record<ChristmasMood, string> = {
  cozy: "☕ Уютно",
  magic: "✨ Магия и зима",
  classic: "📜 Классика",
  love: "❤️ Романтика",
  short: "⏱ На один вечер",
  teen: "🎒 Подросткам",
  fun: "😄 С юмором",
};

/** slug книги каталога → настроения */
export const BOOK_MOODS: Record<string, ChristmasMood[]> = {
  "rozhdestvenskaya-pesn-v-proze-charlz-dikkens": ["classic", "short", "magic"],
  "medved-i-solovey-ketrin-arden": ["magic"],
  "novyy-god-s-asey-lavrinovich": ["cozy", "love", "short"],
  "duh-rozhdestva-bk-borison": ["love", "magic", "fun"],
  "spasti-rozhdestvo-lyusi-skour": ["love", "fun"],
  "zagrobnaya-zhizn-holli-cheyz-sintiya-hend": ["teen", "fun", "magic"],
  "snezhnaya-devochka-eovin-ayvi": ["magic"],
  "rozhdestvenskiy-knizhnyy-magazin-dzhenni-kolgan": ["cozy", "short"],
  "ferma-lavlayt-b-k-borison": ["love", "cozy"],
  "motiv-omely-hloya-lieze": ["love", "cozy"],
  "odin-den-v-dekabre-dzhozi-silver": ["love"],
  "polnoch-v-rozhdestvenskom-knizhnom-magazine-dzhenni-kolgan": ["cozy", "short"],
  "pust-idet-sneg-dzhon-grin-morin-dzhonson-loren-mirakl": ["teen", "short", "fun"],
  "v-prazdnichnom-vostorge-kristina-loren": ["love", "fun"],
  "rozhdestvenskiy-obmen-meggi-noks": ["love", "short", "fun"],
};

export function getBookMoods(slug: string | null | undefined): ChristmasMood[] {
  if (!slug) return [];
  return BOOK_MOODS[slug] ?? [];
}

export function matchesMood(
  slug: string | null | undefined,
  mood: ChristmasMoodFilter,
): boolean {
  if (mood === "all") return true;
  return getBookMoods(slug).includes(mood);
}

export interface StrazhChip {
  key: ChristmasMood;
  label: string;
  prompt: string;
}

/** Готовые подсказки Букстражу под полкой: открывают модал с пресетным промптом */
export const STRAZH_CHIPS: StrazhChip[] = [
  {
    key: "short",
    label: "что-то короткое",
    prompt: "Посоветуй из этой подборки что-то короткое — книгу на один вечер.",
  },
  {
    key: "magic",
    label: "хочу волшебства",
    prompt: "Посоветуй из этой подборки книгу с волшебством и зимней магией.",
  },
  {
    key: "fun",
    label: "чтобы посмеяться",
    prompt: "Посоветуй из этой подборки самую смешную и лёгкую книгу.",
  },
];

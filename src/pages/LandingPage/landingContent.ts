/* =========================================================
   Контент нового лендинга BookStrata («слои»).
   Старый landingData.tsx не трогаем, пока не проверим,
   что его экспорты (plans, allFeatures и др.) больше нигде не нужны.
   ========================================================= */

export type TierKey = "S" | "A" | "B" | "C" | "D";
export type TierLayout = Record<TierKey, string[]>;

export interface LandingBook {
  id: string;
  title: string;
  author: string;
  cover?: string;
  /** Оттенок типографской обложки-фолбэка (0–360) */
  hue: number;
}

export const TIER_KEYS: TierKey[] = ["S", "A", "B", "C", "D"];

export const TIER_LABELS: Record<TierKey, string> = {
  S: "шедевр",
  A: "очень круто",
  B: "хорошо",
  C: "так себе",
  D: "не моё",
};

const img = (slug: string) => `/images/books/${slug}.webp`;

export const LANDING_BOOKS: Record<string, LandingBook> = {
  mm: { id: "mm", title: "Мастер и Маргарита", author: "Булгаков", cover: img("master-i-margarita"), hue: 350 },
  sl: { id: "sl", title: "Сто лет одиночества", author: "Маркес", cover: img("sto-let-odinochestva"), hue: 35 },
  pn: { id: "pn", title: "Преступление и наказание", author: "Достоевский", cover: img("prestuplenie-i-nakazanie"), hue: 5 },
  iv: { id: "iv", title: "Имя ветра", author: "Ротфусс", cover: img("imya-vetra"), hue: 200 },
  vk: { id: "vk", title: "Властелин Колец", author: "Толкин", cover: img("vlastelin-kolets"), hue: 45 },
  hp: { id: "hp", title: "Гарри Поттер и философский камень", author: "Роулинг", cover: img("garri-potter-i-filosofskiy-kamen"), hue: 260 },
  ak: { id: "ak", title: "Анна Каренина", author: "Толстой", cover: img("anna-karenina"), hue: 330 },
  ved: { id: "ved", title: "Ведьмак. Последнее желание", author: "Сапковский", cover: img("vedmak-poslednee-zhelanie"), hue: 120 },
  vm: { id: "vm", title: "Война и мир", author: "Толстой", cover: img("voyna-i-mir"), hue: 25 },
  sh: { id: "sh", title: "Шантарам", author: "Робертс", cover: img("shantaram"), hue: 15 },
};

// Одинаковые книги на доске и в шаблонах должны использовать один URL из кеша.
const thumbnailSources = new Set([
  ...Object.values(LANDING_BOOKS).map((book) => book.cover),
  img("bratya-karamazovy"),
  img("ubit-peresmeshnika"),
  img("shadow-wind"),
  img("zhizn-pi"),
  img("circus"),
  img("khroniki-narnii-lev-koldunya-i-platyanoy"),
]);

export function landingCoverSrc(src: string): string {
  return thumbnailSources.has(src) ? src.replace(/\.webp$/, "-200.webp") : src;
}

/** Стартовая раскладка доски на первом экране */
export const HERO_START: TierLayout = {
  S: ["mm", "sl"],
  A: ["pn", "iv", "vk"],
  B: ["hp", "ak", "ved"],
  C: ["vm", "sh"],
  D: [],
};

export const HERO_POOL: string[] = Object.keys(LANDING_BOOKS);

/** Шаблон, в который ведёт кнопка «Сохранить» с доски */
export const HERO_TEMPLATE_ID = 101;

/* ---------- ИИ-прожарка: «градус снобизма» — иллюстрация в карточке «три входа» (заменить на реальные фразы) ---------- */
export const ROAST_LEVELS = [
  { label: "мягко", text: "«Отличная подборка! Может, разбавить классику чем-то, написанным после 1950-го?»" },
  { label: "честно", text: "«Толстой, Толстой и снова Толстой. Вы читатель или памятник у входа в библиотеку?»" },
  { label: "беспощадно", text: "«„Шантарам“ в S-классе. Мы не осуждаем. Ладно, осуждаем — и очень громко.»" },
] as const;

/* ---------- Реальная картинка Книжного ДНК (из старого лендинга, public/screenshots) ---------- */
export const DNA_IMAGE = "/screenshots/dna.webp?v=20261207";

export const DNA_FACTS = [
  { big: "6", title: "дилемм вкуса", text: "Темп, мрак, масштаб, глубина — без «правильных» ответов." },
  { big: "16", title: "архетипов в 4 Орденах", text: "С девизами, титулами и персональным номером билета." },
  { big: "1:1", title: "литературные дуэли", text: "Сравните читательские формулы с друзьями — без спойлеров." },
];

export const STEPS: { n: string; tier: TierKey; title: string; text: string }[] = [
  { n: "01", tier: "S", title: "Найдите книги", text: "Поиск по Google Books с обложками и описаниями — или импорт «прочитанного» с LiveLib в один клик." },
  { n: "02", tier: "B", title: "Разложите по рядам", text: "Перетаскивание S–D, свои названия рядов, темы и обложки. Всё сохраняется само, пока вы думаете." },
  { n: "03", tier: "D", title: "Покажите миру", text: "PNG для сторис, ссылка для друзей и процент совпадения вкусов с каждым, кто откроет ваш список." },
];

export const FAQ_ITEMS = [
  { q: "Это правда бесплатно?", a: "Да. Безлимитные тир-листы, приватные списки, ИИ-рекомендации, Книжный ДНК и экспорт в PNG — без подписок и скрытых платежей." },
  { q: "Нужна ли регистрация?", a: "Чтобы попробовать — нет: тир-лист можно собрать гостем. Аккаунт нужен, чтобы сохранить его, вести полку и сравнивать вкусы. Гостевые книги переедут в аккаунт автоматически." },
  { q: "Можно перенести книги с LiveLib?", a: "Да, импорт списков «Прочитанное» и «Хочу прочитать» занимает пару минут." },
  { q: "Что такое тир-лист книг?", a: "Это рейтинг по уровням: S — шедевры, A — очень круто, B — хорошо, C — так себе, D — не моё. Вкус видно с одного взгляда." },
  { q: "Как работают ИИ-рекомендации?", a: "Букстраж анализирует ваши тир-листы и лайки и подбирает книги под вкус и настроение, а не общий список бестселлеров." },
];

/** Стабильный оттенок из строки (для обложек без картинки) */
export function hueFromString(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i++) h = (h * 31 + value.charCodeAt(i)) % 360;
  return h;
}

/** Тир-листы с «пустыми» названиями не показываем на стене */
export function isPresentableTitle(title: string | undefined | null): boolean {
  const t = (title ?? "").trim();
  if (t.length < 6) return false;
  return !/^(новый\s+)?(тир[-\s]?лист|tier[-\s]?list|без названия)$/i.test(t);
}

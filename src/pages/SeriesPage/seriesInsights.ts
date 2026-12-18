import type {
  SeriesBookDnaAxes,
  SeriesBookItem,
  SeriesBookReadingMeta,
  SeriesDetail,
} from "@/lib/seriesApi";
import { pluralize } from "@/lib/plural";
import { CATEGORY_IDS } from "@/data/categories";
import { parseBookGenre } from "@/data/genre-taxonomy";
import { TAG_TO_CATEGORY } from "@/data/tag-to-category";
import type { SeriesRole } from "@/lib/seriesRoles";

/** Основная линия цикла: основная книга, сиквел или роль не задана. */
function isMainLineSeriesRole(role?: SeriesRole | null): boolean {
  return role == null || role === "main" || role === "sequel";
}

/** Мапит название жанра книги на существующий топик (/topics/:id) или null. */
export function resolveGenreTopicHref(genre: string | null | undefined): string | null {
  const trimmed = genre?.trim();
  if (!trimmed) return null;

  const tagMatched = TAG_TO_CATEGORY[trimmed];
  if (tagMatched === "slavic-fantasy" && CATEGORY_IDS.includes(tagMatched)) {
    return `/topics/${tagMatched}`;
  }

  const parsed = parseBookGenre(trimmed).find((id) => CATEGORY_IDS.includes(id));
  if (parsed) {
    return `/topics/${parsed}`;
  }

  if (tagMatched && CATEGORY_IDS.includes(tagMatched)) {
    return `/topics/${tagMatched}`;
  }

  return null;
}

export interface SeriesStats {
  totalBooks: number;
  mainBooksCount: number;
  prequelsCount: number;
  spinOffsCount: number;
  yearRange: { from: number; to: number } | null;
  avgRating: number | null;
  genres: string[];
  ageRatings: string[];
}

export interface SeriesDnaProfileSummary {
  booksAnalyzed: number;
  averages: SeriesBookDnaAxes;
  shifts: string[];
}

export interface SeriesFaqItem {
  question: string;
  answer: string;
}

/** Вычисляет агрегированную статистику цикла по опубликованным книгам. */
export function computeSeriesStats(series: SeriesDetail): SeriesStats {
  const { books } = series;
  const totalBooks = books.length;
  const prequelsCount = books.filter((b) => b.seriesRole === "prequel").length;
  const spinOffsCount = books.filter((b) => b.seriesRole === "spin_off").length;
  const mainBooksCount = books.filter((b) => isMainLineSeriesRole(b.seriesRole)).length;

  const years = books
    .map((b) => b.publishedYear)
    .filter((y): y is number => typeof y === "number" && y > 0);
  const yearRange =
    years.length > 0
      ? { from: Math.min(...years), to: Math.max(...years) }
      : null;

  const ratings = books
    .map((b) => b.rating)
    .filter((r): r is number => typeof r === "number" && r > 0);
  const avgRating =
    ratings.length > 0
      ? Math.round((ratings.reduce((sum, r) => sum + r, 0) / ratings.length) * 10) / 10
      : null;

  const genreCounts = new Map<string, number>();
  for (const book of books) {
    const g = book.genre?.trim();
    if (!g) continue;
    genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
  }
  const genres = Array.from(genreCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([g]) => g);

  const ageSet = new Set<string>();
  for (const book of books) {
    const age = book.ageRating?.trim();
    if (age) ageSet.add(age);
  }
  const ageRatings = Array.from(ageSet).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));

  return {
    totalBooks,
    mainBooksCount,
    prequelsCount,
    spinOffsCount,
    yearRange,
    avgRating,
    genres,
    ageRatings,
  };
}

/** Формирует информативный авто-лид цикла, если ручное описание не заполнено. */
export function buildSeriesAutoSummary(series: SeriesDetail): string {
  const stats = computeSeriesStats(series);
  const authorPart = series.author ? ` (${series.author.name})` : "";

  if (stats.totalBooks === 0) {
    return `Цикл «${series.name}»${authorPart} на BookStrata: хронология книг и порядок чтения.`;
  }

  const booksWord = pluralize(stats.totalBooks, ["книгу", "книги", "книг"]);
  const sideParts: string[] = [];
  if (stats.prequelsCount > 0) {
    sideParts.push(
      `${stats.prequelsCount} ${pluralize(stats.prequelsCount, ["приквел", "приквела", "приквелов"])}`,
    );
  }
  if (stats.spinOffsCount > 0) {
    sideParts.push(
      `${stats.spinOffsCount} ${pluralize(stats.spinOffsCount, ["спин-офф", "спин-оффа", "спин-оффов"])}`,
    );
  }
  const prequelPart =
    sideParts.length > 0 ? ` (в том числе ${sideParts.join(" и ")})` : "";

  let yearPart = "";
  if (stats.yearRange) {
    yearPart =
      stats.yearRange.from === stats.yearRange.to
        ? `, вышедших в ${stats.yearRange.from} году`
        : `, выходивших с ${stats.yearRange.from} по ${stats.yearRange.to} год`;
  }

  const firstSentence = `Цикл «${series.name}»${authorPart} включает ${stats.totalBooks} ${booksWord}${prequelPart}${yearPart}.`;

  const tailParts: string[] = [];
  if (stats.genres.length > 0) {
    const genreLabel = stats.genres.length === 1 ? "Основной жанр" : "Основные жанры";
    tailParts.push(`${genreLabel}: ${stats.genres.slice(0, 3).join(", ")}`);
  }
  if (stats.avgRating !== null) {
    tailParts.push(`средний рейтинг читателей — ${stats.avgRating.toFixed(1)} из 10`);
  }

  if (tailParts.length === 0) return firstSentence;
  const secondSentence = `${tailParts.join("; ")}.`;
  return `${firstSentence} ${secondSentence.charAt(0).toUpperCase()}${secondSentence.slice(1)}`;
}

/** Выбирает до 3 лаконичных тегов характера книги из readingMeta и dnaAxes. */
export function pickBookMoodBadges(
  dnaAxes: SeriesBookDnaAxes | null | undefined,
  readingMeta: SeriesBookReadingMeta | null | undefined,
): string[] {
  const badges: string[] = [];
  const pushUnique = (label: string | undefined) => {
    if (!label) return;
    const trimmed = label.trim();
    if (!trimmed || badges.includes(trimmed) || badges.length >= 3) return;
    badges.push(trimmed);
  };

  pushUnique(readingMeta?.pace);
  pushUnique(readingMeta?.difficulty);

  if (dnaAxes && badges.length < 3) {
    if (dnaAxes.darkness >= 65) pushUnique("Мрачная атмосфера");
    else if (dnaAxes.darkness <= 35) pushUnique("Светлый тон");

    if (dnaAxes.scope >= 70) pushUnique("Эпический масштаб");
    else if (dnaAxes.scope <= 30) pushUnique("Камерная история");

    if (dnaAxes.emotionalWeight >= 68) pushUnique("Высокий эмоциональный накал");

    if (dnaAxes.storyFocus <= 35) pushUnique("Фокус на сюжете");
    else if (dnaAxes.storyFocus >= 65) pushUnique("Глубокая рефлексия");
  }

  if (badges.length < 3) {
    pushUnique(readingMeta?.vibe);
  }

  return badges.slice(0, 3);
}

const DNA_AXES_KEYS: (keyof SeriesBookDnaAxes)[] = [
  "storyFocus",
  "emotionalWeight",
  "pace",
  "darkness",
  "scope",
  "complexity",
];

/** Считает усреднённый Reading DNA профиль цикла и сдвиги от начала к финалу. */
export function computeSeriesDnaProfile(
  books: SeriesBookItem[],
): SeriesDnaProfileSummary | null {
  const analyzed = books.filter(
    (b): b is SeriesBookItem & { dnaAxes: SeriesBookDnaAxes } => Boolean(b.dnaAxes),
  );
  if (analyzed.length < 2) return null;

  const sums: SeriesBookDnaAxes = {
    storyFocus: 0,
    emotionalWeight: 0,
    pace: 0,
    darkness: 0,
    scope: 0,
    complexity: 0,
  };

  for (const book of analyzed) {
    for (const key of DNA_AXES_KEYS) {
      sums[key] += book.dnaAxes[key];
    }
  }

  const averages: SeriesBookDnaAxes = {
    storyFocus: Math.round(sums.storyFocus / analyzed.length),
    emotionalWeight: Math.round(sums.emotionalWeight / analyzed.length),
    pace: Math.round(sums.pace / analyzed.length),
    darkness: Math.round(sums.darkness / analyzed.length),
    scope: Math.round(sums.scope / analyzed.length),
    complexity: Math.round(sums.complexity / analyzed.length),
  };

  const mainAnalyzed = analyzed.filter((b) => isMainLineSeriesRole(b.seriesRole));
  const sequence = mainAnalyzed.length >= 2 ? mainAnalyzed : analyzed;
  const first = sequence[0]!.dnaAxes;
  const last = sequence[sequence.length - 1]!.dnaAxes;

  const shifts: string[] = [];
  const darknessDelta = last.darkness - first.darkness;
  if (darknessDelta >= 15) {
    shifts.push("К финалу атмосфера цикла становится заметно мрачнее и тревожнее.");
  } else if (darknessDelta <= -15) {
    shifts.push("Тон повествования к финалу становится светлее и спокойнее.");
  }

  const emotionalDelta = last.emotionalWeight - first.emotionalWeight;
  if (emotionalDelta >= 15) {
    shifts.push("Эмоциональный накал и драматизм ощутимо растут от первых книг к развязке.");
  }

  const scopeDelta = last.scope - first.scope;
  if (scopeDelta >= 15) {
    shifts.push("Масштаб истории расширяется от локальных событий к эпическим столкновениям.");
  }

  const complexityDelta = last.complexity - first.complexity;
  if (complexityDelta >= 15) {
    shifts.push("Текст и структура усложняются по мере развития цикла.");
  }

  return {
    booksAnalyzed: analyzed.length,
    averages,
    shifts,
  };
}

/** Генерирует структурированный FAQ по циклу строго на основе фактических данных. */
export function buildSeriesFaq(series: SeriesDetail): SeriesFaqItem[] {
  if (series.books.length === 0) return [];

  const stats = computeSeriesStats(series);
  const prequels = series.books.filter((b) => b.seriesRole === "prequel");
  const spinOffs = series.books.filter((b) => b.seriesRole === "spin_off");
  const mainBooks = series.books.filter((b) => isMainLineSeriesRole(b.seriesRole));
  const firstMain =
    mainBooks.find((b) => b.seriesOrder === 1) ?? mainBooks[0] ?? series.books[0]!;

  const totalWord = pluralize(stats.totalBooks, ["книга", "книги", "книг"]);
  const yearsText = stats.yearRange
    ? stats.yearRange.from === stats.yearRange.to
      ? ` Книги вышли в ${stats.yearRange.from} году.`
      : ` Произведения публиковались с ${stats.yearRange.from} по ${stats.yearRange.to} год.`
    : "";
  const detailParts: string[] = [];
  if (prequels.length > 0 || spinOffs.length > 0) {
    detailParts.push(
      `${stats.mainBooksCount} ${pluralize(stats.mainBooksCount, ["основная книга", "основные книги", "основных книг"])}`,
    );
  }
  if (prequels.length > 0) {
    detailParts.push(
      `${prequels.length} ${pluralize(prequels.length, ["приквел", "приквела", "приквелов"])}`,
    );
  }
  if (spinOffs.length > 0) {
    detailParts.push(
      `${spinOffs.length} ${pluralize(spinOffs.length, ["спин-офф", "спин-оффа", "спин-оффов"])}`,
    );
  }
  const prequelsDetail =
    detailParts.length > 0 ? ` Из них ${detailParts.join(" и ")}.` : "";

  const q1: SeriesFaqItem = {
    question: `Сколько книг в цикле «${series.name}»?`,
    answer: `В цикле «${series.name}» представлено ${stats.totalBooks} ${totalWord}.${prequelsDetail}${yearsText}`,
  };

  const orderedTitles = series.books
    .slice(0, 5)
    .map((b, idx) => `${b.seriesOrder != null ? `№${b.seriesOrder}` : `${idx + 1}.`} «${b.title}»`)
    .join(", ");
  const hasMore = series.books.length > 5 ? ` и далее до ${series.books.length}-й книги` : "";
  const prequelTip =
    prequels.length > 0
      ? ` Приквелы (${prequels.map((p) => `«${p.title}»`).join(", ")}) можно читать как по внутренней хронологии событий, так и после основных томов в порядке публикации.`
      : "";
  const spinOffTip =
    spinOffs.length > 0
      ? ` Спин-оффы (${spinOffs.map((p) => `«${p.title}»`).join(", ")}) развивают ответвления основной истории и читаются после знакомства с основной линией.`
      : "";

  const q2: SeriesFaqItem = {
    question: `В каком порядке читать цикл «${series.name}»?`,
    answer: `Рекомендуемый порядок чтения: ${orderedTitles}${hasMore}.${prequelTip}${spinOffTip}`,
  };

  const startTip =
    prequels.length > 0
      ? ` Знакомство лучше начинать с первой основной книги «${firstMain.title}» — приквелы («${prequels[0]!.title}») комфортнее воспринимаются после погружения в мир цикла.`
      : ` Начинать знакомство лучше всего с первого тома — «${firstMain.title}»${firstMain.publishedYear ? ` (${firstMain.publishedYear} г.)` : ""}.`;

  const q3: SeriesFaqItem = {
    question: `С какой книги лучше начать цикл «${series.name}»?`,
    answer: startTip.trim(),
  };

  return [q1, q2, q3];
}

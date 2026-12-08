// src/pages/AuthorPage/seo.ts
// SEO-хелперы страницы автора /authors/:slug
// (паттерны: CollectionPage/seo.ts, BookPage/seo.ts)
import { booksCountText } from "@/lib/plural";

const DEFAULT_DESCRIPTION =
  "Полная библиография, рейтинги книг и тир-листы автора на BookStrata — читайте, оценивайте, составляйте свои списки.";

/** Факты автора для шаблонного описания, когда готового текста нет */
export interface AuthorDescriptionContext {
  name: string;
  bookCount: number;
  genres?: string[];
  topBookTitles?: string[];
}

/**
 * <title> страницы автора. Бренд «| BookStrata» добавит SEOHead
 * (hideSiteName не передаём — бренд в title страницам авторов нужен).
 */
export function buildAuthorSeoTitle(name: string): string {
  return `${name} — все книги: рейтинг и библиография`;
}

/** Обрезка до ~155 символов по границе слова с многоточием в конце */
function truncateDescription(text: string): string {
  if (text.length <= 155) return text;
  return text.slice(0, 155).replace(/\s+\S*$/, "") + "…";
}

/**
 * Уникальное описание из фактов автора (имя, счётчик книг, жанры,
 * названия топ-книг) — для авторов без готового seoDescription/aboutText.
 * Собирается при рендере из живых данных, в БД не хранится.
 * null — фактов недостаточно (нет имени или книг), нужен общий фолбэк.
 */
function buildGeneratedDescription(context: AuthorDescriptionContext): string | null {
  const name = context.name?.trim();
  if (!name || context.bookCount <= 0) return null;

  const titles = (context.topBookTitles ?? [])
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 2);

  if (context.bookCount === 1 && titles.length > 0) {
    return `${name} — книга «${titles[0]}» и её рейтинг на BookStrata: библиография автора, оценки и тир-листы читателей.`;
  }

  const genres = (context.genres ?? [])
    .map((g) => g.trim())
    .filter(Boolean)
    .slice(0, 2);
  const genresPart = genres.length > 0 ? ` в жанрах ${genres.join(", ")}` : "";
  const titlesPart = titles.length > 0 ? `, среди них ${titles.map((t) => `«${t}»`).join(" и ")}` : "";
  return `${name} — книги и рейтинги на BookStrata: ${booksCountText(context.bookCount)}${genresPart}${titlesPart}. Полная библиография и тир-листы читателей.`;
}

/**
 * meta description: первый абзац seoDescription (или aboutText из админки —
 * решает вызывающий код), максимум ~155 символов с обрезкой по границе
 * слова (как buildDescriptionSnippet на BookPage). Без готового текста,
 * при переданном контексте автора описание собирается из его фактов;
 * без контекста и фактов — общий фолбэк.
 */
export function buildAuthorDescription(
  seoDescription: string | null | undefined,
  context?: AuthorDescriptionContext,
): string {
  const first = (seoDescription ?? "").split(/\n+/)[0].replace(/\s+/g, " ").trim();
  if (first) return truncateDescription(first);
  const generated = context ? buildGeneratedDescription(context) : null;
  return truncateDescription(generated ?? DEFAULT_DESCRIPTION);
}

// Person JSON-LD отдаёт готовый проп `person` в SEOHead
// (name + url + description, без aggregateRating — решение проекта).
// Свой buildAuthorJsonLd здесь не нужен — дублировал бы разметку.

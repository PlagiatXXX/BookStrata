// backend/src/modules/collections/topicRedirect.service.ts
// Логика публичного фолбэка /topics/:categoryId[/:tropeId] (без /api префикса).
// nginx отдаёт пререндер-файл при наличии, иначе проксирует сюда:
//   1) пререндер-файл на диске → готовый HTML,
//   2) у категории есть опубликованные коллекции → SEO-фолбэк (spa-каркас + meta),
//   3) троп существует и у него ≥ MIN_TROPE_BOOKS книг в жанре → SEO-фолбэк,
//   4) иначе → честный 404 с noindex (не soft-404 со скелетоном).
// Раньше фолбэка не было: nginx отдавал =404 любому топику без файла,
// включая категории, появившиеся в БД после деплоя, и это ломало sitemap.
import * as fs from "node:fs";
import * as path from "node:path";
import { prisma } from "../../lib/prisma.js";
import { config } from "../../config/env.js";
import { GENRE_CATEGORIES } from "../books/genreTaxonomy.js";
import { TROPE_DEFINITIONS, MIN_TROPE_BOOKS } from "../sitemap/trope-definitions.js";

const SAFE_SEGMENT_RE = /^[a-z0-9-]+$/;

/** Сегменты топика — только [a-z0-9-] (защита от path traversal в путях к файлам). */
export function isSafeTopicSegment(value: string): boolean {
  return SAFE_SEGMENT_RE.test(value);
}

export function topicCategoryLabel(categoryId: string): string {
  return GENRE_CATEGORIES.find((c) => c.id === categoryId)?.label ?? categoryId;
}

/** Есть ли у категории хотя бы одна опубликованная подборка. */
export async function hasPublishedCollections(categoryId: string): Promise<boolean> {
  const collection = await prisma.collection.findFirst({
    where: { categoryId, isPublished: true },
    select: { id: true },
  });
  return Boolean(collection);
}

/** Тропа индексируется, только если в жанре ≥ MIN_TROPE_BOOKS её книг (как в sitemap). */
export async function tropeHasEnoughBooks(
  categoryId: string,
  tropeId: string,
): Promise<boolean> {
  const slugs = TROPE_DEFINITIONS[categoryId]?.[tropeId];
  if (!slugs || slugs.length === 0) return false;
  const count = await prisma.book.count({
    where: {
      slug: { in: slugs },
      status: "published",
      userId: null,
      mergedIntoId: null,
    },
  });
  return count >= MIN_TROPE_BOOKS;
}

/** Пререндеренный HTML топика: <DIST_DIR>/topics/:categoryId[/:tropeId]/index.html. */
export function getPrerenderedTopicPage(
  categoryId: string,
  tropeId?: string,
): string | null {
  if (!config.DIST_DIR) return null;
  const file = tropeId
    ? path.join(config.DIST_DIR, "topics", categoryId, tropeId, "index.html")
    : path.join(config.DIST_DIR, "topics", categoryId, "index.html");
  try {
    if (!fs.existsSync(file)) return null;
    return fs.readFileSync(file, "utf-8");
  } catch {
    return null;
  }
}

/**
 * SEO-фолбэк: spa-каркас с meta-тегами категории/тропы. Если каркас недоступен
 * (dev без DIST_DIR) — минимальный standalone HTML с теми же тегами.
 */
export function buildTopicSeoFallbackHtml(
  categoryId: string,
  tropeId?: string,
): string {
  const siteUrl = config.CLIENT_URL;
  const label = topicCategoryLabel(categoryId);
  const pagePath = tropeId
    ? `/topics/${categoryId}/${tropeId}`
    : `/topics/${categoryId}`;
  const pageUrl = `${siteUrl}${pagePath}`;
  const title = tropeId
    ? `${label}: ${tropeId} — подборки книг | BookStrata`
    : `${label} — подборки книг | BookStrata`;
  const description = tropeId
    ? `Подборки книг в жанре «${label}»: ${tropeId} — рейтинг читателей и рекомендации на BookStrata.`
    : `Подборки книг в жанре «${label}» — рейтинг читателей, отзывы и рекомендации на BookStrata.`;
  const ogImage = `${siteUrl}/og-landing.webp`;

  const metaTags = [
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<link rel="canonical" href="${pageUrl}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${pageUrl}" />`,
    `<meta property="og:image" content="${escapeHtml(ogImage)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`,
    `<meta name="robots" content="index, follow" />`,
  ].join("\n    ");

  const spaShell = getSpaIndexHtml();
  if (spaShell) {
    if (!/<title>[^<]*<\/title>/.test(spaShell)) {
      const head = `<title>${escapeHtml(title)}</title>\n    ${metaTags}`;
      return spaShell.replace(/<head[^>]*>/, `$&\n    ${head}`);
    }
    const withTitle = spaShell.replace(
      /<title>[^<]*<\/title>/,
      `<title>${escapeHtml(title)}</title>`,
    );
    return withTitle.replace(/<\/head>/, `    ${metaTags}\n  </head>`);
  }

  return `<!DOCTYPE html>
<html lang="ru">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    ${metaTags}
  </head>
  <body>
    <main style="max-width:720px;margin:80px auto;padding:0 24px;font-family:system-ui,sans-serif">
      <h1>${escapeHtml(label)}</h1>
      <p>${escapeHtml(description)}</p>
      <p><a href="/">BookStrata</a></p>
    </main>
  </body>
</html>`;
}

/** HTML «Тема не найдена» со status 404 и noindex. */
export function buildTopicNotFoundHtml(): string {
  return `<!DOCTYPE html>
<html lang="ru">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Тема не найдена — BookStrata</title>
    <meta name="robots" content="noindex" />
  </head>
  <body>
    <main style="max-width:720px;margin:80px auto;padding:0 24px;font-family:system-ui,sans-serif">
      <h1>Тема не найдена</h1>
      <p><a href="/">На главную</a></p>
    </main>
  </body>
</html>`;
}

function getSpaIndexHtml(): string | null {
  if (!config.DIST_DIR) return null;
  const file = path.join(config.DIST_DIR, "spa-index.html");
  try {
    if (!fs.existsSync(file)) return null;
    return fs.readFileSync(file, "utf-8");
  } catch {
    return null;
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

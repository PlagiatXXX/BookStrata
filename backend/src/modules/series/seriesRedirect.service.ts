import * as fs from "node:fs";
import * as path from "node:path";
import { config } from "../../config/env.js";
import type { getSeriesBySlug } from "./series.service.js";

export const SAFE_SERIES_SLUG_RE = /^[a-z0-9-]+$/;

type SeriesDetailResult = NonNullable<Awaited<ReturnType<typeof getSeriesBySlug>>>;

export function isSafeSeriesSlug(slug: string): boolean {
  return SAFE_SERIES_SLUG_RE.test(slug);
}

function readDistFile(...segments: string[]): string | null {
  if (!config.DIST_DIR) return null;
  const file = path.join(config.DIST_DIR, ...segments);
  try {
    if (!fs.existsSync(file)) return null;
    return fs.readFileSync(file, "utf-8");
  } catch {
    return null;
  }
}

export function getPrerenderedSeriesHubPage(): string | null {
  return readDistFile("series", "index.html");
}

export function getPrerenderedSeriesPage(slug: string): string | null {
  return readDistFile("series", slug, "index.html");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function injectIntoSpaShell(params: {
  title: string;
  description: string;
  canonicalUrl: string;
  ogImage: string;
  robots: string;
  standaloneBody: string;
}): string {
  const { title, description, canonicalUrl, ogImage, robots, standaloneBody } = params;
  const metaTags = [
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
    `<meta property="og:image" content="${escapeHtml(ogImage)}" />`,
    `<meta name="robots" content="${escapeHtml(robots)}" />`,
  ].join("\n    ");

  const spaShell = readDistFile("spa-index.html");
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
    ${standaloneBody}
  </body>
</html>`;
}

export function buildSeriesHubFallbackHtml(): string {
  const siteUrl = config.CLIENT_URL;
  const title = "Книжные циклы и серии книг — в каком порядке читать | BookStrata";
  const description =
    "Полный каталог книжных циклов и серий на BookStrata: в каком порядке читать книги, роль приквелов, годы выхода и разбор Reading DNA.";

  return injectIntoSpaShell({
    title,
    description,
    canonicalUrl: `${siteUrl}/series`,
    ogImage: `${siteUrl}/og-landing.webp`,
    robots: "index, follow",
    standaloneBody: `<main><h1>Книжные циклы и серии книг</h1><p>${escapeHtml(description)}</p><p><a href="/">BookStrata</a></p></main>`,
  });
}

export function buildSeriesSeoFallbackHtml(series: SeriesDetailResult): string {
  const siteUrl = config.CLIENT_URL;
  const pageUrl = `${siteUrl}/series/${series.slug}`;
  const title = `${series.name} — все книги цикла по порядку | BookStrata`;
  const description =
    series.description?.trim().slice(0, 240) ||
    `В каком порядке читать цикл (серию книг) «${series.name}»${
      series.author ? ` (${series.author.name})` : ""
    }: полный список книг по порядку на BookStrata.`;

  const rawCover = series.coverImageUrl || series.books[0]?.coverImageUrl || null;
  const ogImage =
    rawCover && !rawCover.includes("encrypted-tbn0.gstatic.com")
      ? rawCover.startsWith("http")
        ? rawCover
        : `${siteUrl}${rawCover}`
      : `${siteUrl}/og-landing.webp`;

  const robots = series.books.length >= 2 ? "index, follow" : "noindex, nofollow";
  const booksList = series.books
    .map(
      (b) =>
        `<li>${b.seriesOrder != null ? `№${b.seriesOrder} ` : ""}${escapeHtml(b.title)}</li>`,
    )
    .join("");

  return injectIntoSpaShell({
    title,
    description,
    canonicalUrl: pageUrl,
    ogImage,
    robots,
    standaloneBody: `<main><h1>${escapeHtml(series.name)}</h1><p>${escapeHtml(description)}</p>${booksList ? `<ol>${booksList}</ol>` : ""}<p><a href="/series">Все циклы книг</a></p></main>`,
  });
}

export function buildSeriesNotFoundHtml(): string {
  return `<!DOCTYPE html>
<html lang="ru">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Цикл книг не найден — BookStrata</title>
    <meta name="robots" content="noindex" />
  </head>
  <body>
    <main style="max-width:720px;margin:80px auto;padding:0 24px;font-family:system-ui,sans-serif">
      <h1>Цикл книг не найден</h1>
      <p><a href="/series">Все циклы книг</a> · <a href="/">На главную</a></p>
    </main>
  </body>
</html>`;
}

// backend/src/modules/shelf/shelfOg.service.ts
// OG-картинка публичной полки 1200×630: книжный шкаф с корешками книг
// пользователя (или серые корешки, если полка закрыта). По образцу readingDnaOg.
import sharp from "sharp";
import { config } from "../../config/env.js";
import { NotFoundError } from "../../lib/errors.js";
import { getSpaIndexHtml } from "../tier-lists/tierListRedirect.service.js";
import {
  getPublicShelfByUsername,
  type PublicShelfResult,
} from "./shelf.service.js";

const SPINE_PALETTE = [
  "#7a1f2b", "#2f3e46", "#5a4a2e", "#234e52", "#6b705c", "#5b3a29",
  "#3d405b", "#a44a3f", "#1d4e6b", "#3a2f6b", "#2a6f6a", "#8b5e1a",
];

const OG_CACHE_MAX = 200;
const ogPngCache = new Map<string, Buffer>();

function setOgCache(key: string, buf: Buffer): void {
  if (ogPngCache.has(key)) ogPngCache.delete(key);
  else if (ogPngCache.size >= OG_CACHE_MAX) {
    const oldest = ogPngCache.keys().next().value;
    if (oldest !== undefined) ogPngCache.delete(oldest);
  }
  ogPngCache.set(key, buf);
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildShelfOgSvg(shelf: PublicShelfResult): string {
  const { owner } = shelf;
  const entries = shelf.isPublic ? shelf.entries : [];
  const counts = { read: 0, reading: 0, want_to_read: 0, anhol: 0 };
  for (const entry of entries) counts[entry.status] += 1;
  const total = entries.length;

  const title = shelf.isPublic
    ? `Полка пользователя ${owner.username}`
    : `Полка ${owner.username} закрыта`;
  const subtitle = shelf.isPublic
    ? `${total} книг на полке · ${counts.read} прочитано · ${counts.reading} читаю · ${counts.want_to_read} в планах`
    : "Владелец ещё не открыл свою полку для гостей";

  const plankY = 468;
  let cursorX = 64;
  const spines: string[] = [];
  for (const entry of entries.slice(0, 16)) {
    const h = hash(String(entry.bookId));
    const w = 44 + (h % 5) * 9;
    const height = 196 + (h % 4) * 24;
    const y = plankY - height;
    const fill = SPINE_PALETTE[h % SPINE_PALETTE.length]!;
    const cx = cursorX + w / 2;
    const maxChars = Math.max(8, Math.floor((height - 36) / 9.5));
    const label =
      entry.book.title.length > maxChars
        ? `${entry.book.title.slice(0, maxChars - 1)}…`
        : entry.book.title;
    spines.push(`
      <rect x="${cursorX}" y="${y}" width="${w}" height="${height}" rx="3" fill="${fill}" stroke="rgba(0,0,0,0.3)" stroke-width="1.5" />
      <text x="${cx}" y="${plankY - 16}" transform="rotate(-90 ${cx} ${plankY - 16})" fill="#fafaf9" font-family="DejaVu Serif, Georgia, serif" font-size="17" font-weight="bold">${escapeXml(label)}</text>`);
    cursorX += w + 6;
    if (cursorX > 1120) break;
  }
  // Закрытая полка: серые анонимные корешки
  if (!shelf.isPublic) {
    let x = 64;
    for (let i = 0; i < 14; i++) {
      const w = 52 + ((i * 37) % 4) * 10;
      const height = 200 + ((i * 53) % 4) * 22;
      spines.push(
        `<rect x="${x}" y="${plankY - height}" width="${w}" height="${height}" rx="3" fill="#a79f92" stroke="rgba(0,0,0,0.25)" stroke-width="1.5" />`,
      );
      x += w + 6;
      if (x > 1120) break;
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f7f1e3" />
      <stop offset="1" stop-color="#e9dfc9" />
    </linearGradient>
    <linearGradient id="plank" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#c9a479" />
      <stop offset="1" stop-color="#7d5e3d" />
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)" />
  <text x="1136" y="66" text-anchor="end" fill="#8a7d6b" font-family="DejaVu Sans, sans-serif" font-size="19" font-weight="bold" letter-spacing="3">BOOKSTRATA</text>
  <text x="64" y="104" fill="#3b3226" font-family="DejaVu Sans, sans-serif" font-size="46" font-weight="bold">${escapeXml(title)}</text>
  <text x="64" y="146" fill="#8a7d6b" font-family="DejaVu Sans, sans-serif" font-size="24">${escapeXml(subtitle)}</text>
  ${spines.join("\n  ")}
  <rect x="50" y="${plankY}" width="1100" height="24" rx="4" fill="url(#plank)" stroke="#5c4b3a" stroke-width="1.5" />
  <text x="64" y="566" fill="#8a7d6b" font-family="DejaVu Sans, sans-serif" font-size="21">Загляни в гости на книжную полку BookStrata</text>
</svg>`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function upsertMeta(html: string, pattern: RegExp, tag: string): string {
  if (pattern.test(html)) return html.replace(pattern, tag);
  return html.replace(/<\/head>/i, `    ${tag}\n  </head>`);
}

/**
 * SEO-фолбэк для ботов мессенджеров/поисковиков: SPA-каркас с OG-мета
 * из БД — работает сразу, не дожидаясь prerender'а на деплое.
 */
export async function buildPublicShelfSeoHtml(
  username: string,
): Promise<{ html: string; status: 200 | 404 }> {
  let shelf: PublicShelfResult;
  try {
    shelf = await getPublicShelfByUsername(username);
  } catch (err) {
    if (err instanceof NotFoundError) {
      return {
        status: 404,
        html: `<!DOCTYPE html>
<html lang="ru">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Пользователь не найден — BookStrata</title>
    <meta name="robots" content="noindex" />
  </head>
  <body>
    <main style="max-width:720px;margin:80px auto;padding:0 24px;font-family:system-ui,sans-serif">
      <h1>Пользователь не найден</h1>
      <p>Возможно, ссылка устарела или имя пользователя указано неверно.</p>
      <p><a href="/">На главную</a></p>
    </main>
  </body>
</html>`,
      };
    }
    throw err;
  }

  const siteUrl = config.CLIENT_URL;
  const pageUrl = `${siteUrl}/users/${encodeURIComponent(username)}/shelf`;
  const ogImage = `${siteUrl}/api/shelf/public/${encodeURIComponent(username)}/og-image.png`;

  const counts = { read: 0, reading: 0, want_to_read: 0, anhol: 0 };
  if (shelf.isPublic) {
    for (const entry of shelf.entries) counts[entry.status] += 1;
  }
  const total = counts.read + counts.reading + counts.want_to_read;

  const title = shelf.isPublic
    ? `Полка ${username} — ${total} книг | BookStrata`
    : `Полка ${username} закрыта — BookStrata`;
  const description = shelf.isPublic
    ? `Полка пользователя ${username} на BookStrata: ${total} книг — ${counts.read} прочитано, ${counts.reading} читаю, ${counts.want_to_read} в планах. Загляни в гости!`
    : `Пользователь ${username} закрыл доступ к своей полке на BookStrata.`;
  const robots = shelf.isPublic
    ? "index, follow, max-image-preview:large"
    : "noindex, nofollow";

  const metaTags: Array<[RegExp, string]> = [
    [
      /<meta\s+name=["']description["'][^>]*>/i,
      `<meta name="description" content="${escapeHtml(description)}" />`,
    ],
    [
      /<link\s+rel=["']canonical["'][^>]*>/i,
      `<link rel="canonical" href="${pageUrl}" />`,
    ],
    [
      /<meta\s+property=["']og:title["'][^>]*>/i,
      `<meta property="og:title" content="${escapeHtml(title)}" />`,
    ],
    [
      /<meta\s+property=["']og:description["'][^>]*>/i,
      `<meta property="og:description" content="${escapeHtml(description)}" />`,
    ],
    [
      /<meta\s+property=["']og:url["'][^>]*>/i,
      `<meta property="og:url" content="${pageUrl}" />`,
    ],
    [
      /<meta\s+property=["']og:image["'][^>]*>/i,
      `<meta property="og:image" content="${escapeHtml(ogImage)}" />`,
    ],
    [
      /<meta\s+property=["']og:image:width["'][^>]*>/i,
      `<meta property="og:image:width" content="1200" />`,
    ],
    [
      /<meta\s+property=["']og:image:height["'][^>]*>/i,
      `<meta property="og:image:height" content="630" />`,
    ],
    [
      /<meta\s+name=["']twitter:card["'][^>]*>/i,
      `<meta name="twitter:card" content="summary_large_image" />`,
    ],
    [
      /<meta\s+name=["']twitter:title["'][^>]*>/i,
      `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    ],
    [
      /<meta\s+name=["']twitter:description["'][^>]*>/i,
      `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    ],
    [
      /<meta\s+name=["']twitter:image["'][^>]*>/i,
      `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`,
    ],
    [
      /<meta\s+name=["']robots["'][^>]*>/i,
      `<meta name="robots" content="${robots}" />`,
    ],
  ];

  const spaShell = getSpaIndexHtml();
  if (spaShell) {
    let html = /<title>[^<]*<\/title>/.test(spaShell)
      ? spaShell.replace(
          /<title>[^<]*<\/title>/,
          `<title>${escapeHtml(title)}</title>`,
        )
      : spaShell.replace(
          /<head[^>]*>/i,
          `$&\n    <title>${escapeHtml(title)}</title>`,
        );
    for (const [pattern, tag] of metaTags) {
      html = upsertMeta(html, pattern, tag);
    }
    return { html, status: 200 };
  }

  const allMeta = metaTags.map(([, tag]) => tag).join("\n    ");
  return {
    status: 200,
    html: `<!DOCTYPE html>
<html lang="ru">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    ${allMeta}
  </head>
  <body>
    <main style="max-width:720px;margin:80px auto;padding:0 24px;font-family:system-ui,sans-serif">
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(description)}</p>
      <p><a href="${pageUrl}">Открыть полку</a></p>
    </main>
  </body>
</html>`,
  };
}

/** PNG публичной полки по username (404 — если пользователя нет). */
export async function generatePublicShelfOgPng(
  username: string,
): Promise<Buffer> {
  const shelf = await getPublicShelfByUsername(username);
  const signature = shelf.isPublic
    ? shelf.entries.slice(0, 16).map((e) => `${e.bookId}:${e.status}`).join(",")
    : "closed";
  const cacheKey = `${username}:${signature}`;
  const cached = ogPngCache.get(cacheKey);
  if (cached) return cached;

  const png = await sharp(Buffer.from(buildShelfOgSvg(shelf)))
    .png()
    .toBuffer();
  setOgCache(cacheKey, png);
  return png;
}

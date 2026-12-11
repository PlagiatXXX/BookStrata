/**
 * Прокси для изображений.
 *
 * 1. S3/CDN → собственный домен (нормализация базового URL)
 * 2. Внешние обложки (Amazon, Goodreads, Livelib) → WebP-конвертация через /api/images/proxy
 * 3. Локальные URL — как есть
 *
 * Если передан width — изображение ресайзится через /api/images/proxy
 * и кэшируется на S3 (повторные запросы — с CDN, без нагрузки на бэкенд).
 */

// Собственный домен раздачи картинок (nginx проксирует /img/ в S3).
// CDN отключён: сырой S3-хост недоступен части клиентов (VPN/гео).
const MEDIA_BASE = import.meta.env.VITE_MEDIA_PUBLIC_URL ?? "https://bookstrata.ru/img";
// Граница пути: /image-cache или /imgfoo на нашем домене — не медиа-URL
const MEDIA_PREFIX = MEDIA_BASE.endsWith("/") ? MEDIA_BASE : `${MEDIA_BASE}/`;
const S3_PREFIX = "https://s3.twcstorage.ru/bookstrata/";
const CDN_PREFIX = "https://re406cj9uj.cdn.twcstorage.ru/";

/** Допустимые ширины ресайза (защита от перебора S3 разными размерами) */
const ALLOWED_RESIZE_WIDTHS = [64, 300, 400, 730] as const;
type AllowedResizeWidth = typeof ALLOWED_RESIZE_WIDTHS[number];

function clampWidth(width: number): AllowedResizeWidth {
  // Округляем до ближайшего разрешённого значения
  const sorted = [...ALLOWED_RESIZE_WIDTHS].sort((a, b) => a - b);
  let closest = sorted[0];
  let minDiff = Math.abs(width - closest);

  for (const w of sorted) {
    const diff = Math.abs(width - w);
    if (diff < minDiff) {
      minDiff = diff;
      closest = w;
    }
  }
  return closest as AllowedResizeWidth;
}

/** Домены внешних источников, которые можно проксировать через WebP */
const EXTERNAL_DOMAINS = [
  "m.media-amazon.com",
  "images-na.ssl-images-amazon.com",
  "i.gr-assets.com",
  "covers.openlibrary.org",
  "lh3.googleusercontent.com",
  "books.google.com",
  "googleapis.com",
  "s1.livelib.ru",
  "s2.livelib.ru",
  "s3.livelib.ru",
  "s4.livelib.ru",
  "cdn.litres.ru",
  "cdn1.litres.ru",
  "www.litres.ru",
  "litres.ru",
  "upload.wikimedia.org",
  "wikimedia.org",
  "encrypted-tbn0.gstatic.com",
  "encrypted-tbn1.gstatic.com",
  "encrypted-tbn2.gstatic.com",
  "encrypted-tbn3.gstatic.com",
  "www.chitai-gorod.ru",
  "chitai-gorod.ru",
  "libcat.ru",
  "www.libcat.ru",
  "cdn.azbooka.ru",
  "azbooka.ru",
  "content.img-gorod.ru",
  "img-gorod.ru",
  "imo10.labirint.ru",
  "labirint.ru",
  "cdn.eksmo.ru",
  "eksmo.ru",
  "fantlab.ru",
  "mnogobookaf.ru",
  "corpus.ru",
  "irecommend.ru",
  "moscowbooks.ru",
];

/**
 * Проверяет, выполняется ли код на сервере (prerender/SSR).
 */
function isServerSide(): boolean {
  return typeof window === "undefined" || !!(window as Window & { __PRERENDER__?: boolean }).__PRERENDER__;
}

/**
 * Определяет, является ли URL внешним (требует прокси).
 */
function isExternalUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.toLowerCase();
    return EXTERNAL_DOMAINS.some(
      (domain) => hostname === domain || hostname.endsWith("." + domain),
    );
  } catch {
    return false;
  }
}

/**
 * Проксирует URL изображения:
 * - S3 → CDN (замена хоста)
 * - Внешние обложки (Amazon, Goodreads, Livelib) → /api/images/proxy
 * - Локальные — без изменений
 *
 * Если передан width — изображение ресайзится под нужную ширину
 * через /api/images/proxy (с кэшированием на S3).
 *
 * На сервере (prerender) прокси не вызывается — отдаём оригинал.
 */
export function proxyImageUrl(
  url: string | null | undefined,
  width?: number,
): string {
  if (!url) return "";

  const isLocal = url.startsWith("/");
  const finalWidth = width ? clampWidth(width) : undefined;

  // Свои медиа (наш домен /img/, старые S3/CDN URL, относительный img/…):
  // ключ объекта в бакете — после префикса.
  const mediaKey = url.startsWith(MEDIA_PREFIX)
    ? url.slice(MEDIA_PREFIX.length)
    : url.startsWith(S3_PREFIX)
      ? url.slice(S3_PREFIX.length)
      : url.startsWith(CDN_PREFIX)
        ? url.slice(CDN_PREFIX.length)
        : url.startsWith("img/")
          ? url.slice("img/".length)
          : url.startsWith("/img/")
            ? url.slice("/img/".length)
            : null;

  if (mediaKey !== null) {
    // Без ширины или на сервере (пререндер) — прямой URL собственного домена:
    // файлы уже WebP, а round-trip к прокси добавляет latency к LCP.
    if (!finalWidth || isServerSide()) {
      return `${MEDIA_BASE}/${mediaKey}`;
    }
    // С шириной — ресайз через прокси с кэшем вариантов в S3
    // (s3.twcstorage.ru в ALLOWED_HOSTS бэкенда).
    const sourceUrl = `${S3_PREFIX}${mediaKey}`;
    return `/api/images/proxy?url=${encodeURIComponent(sourceUrl)}&width=${finalWidth}&quality=80`;
  }

  // Локальные URL — не трогаем (будут нарезаны статически)
  if (isLocal) {
    return url;
  }

  // Внешние URL — через WebP-прокси (только на клиенте)
  if (isExternalUrl(url)) {
    if (isServerSide()) {
      return url;
    }
    const w = finalWidth ?? 300;
    return `/api/images/proxy?url=${encodeURIComponent(url)}&width=${w}&quality=80`;
  }

  // Относительный путь без ведущего слэша (битые данные в БД) —
  // нормализуем, иначе браузер резолвит его от текущего маршрута (404)
  if (
    !url.startsWith("/") &&
    !url.startsWith("data:") &&
    !/^[a-z][a-z0-9+.-]*:\/\//i.test(url)
  ) {
    return `/${url}`;
  }

  return url;
}

/**
 * Проксирует URL или возвращает null.
 */
export function proxyImageUrlOrNull(
  url: string | null | undefined,
  width?: number,
): string | null {
  if (!url) return null;
  return proxyImageUrl(url, width) || null;
}

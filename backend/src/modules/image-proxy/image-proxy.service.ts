import { createHash } from "node:crypto";
import {
  S3Client,
  HeadObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import sharp from "sharp";
import { createLogger } from "../../lib/logger.js";
import { config } from "../../config/env.js";
import { mediaUrl } from "../../lib/media-url.js";
import { safeFetchToBuffer, assertSafeImageUrl } from "../../lib/safe-fetch.js";
import { degradeGoogleCoverUrl } from "../../lib/google-covers.js";

const logger = createLogger("ImageProxy", { color: "cyan" });

// ── Белый список доменов для прокси ──
const ALLOWED_HOSTS = [
  "m.media-amazon.com",
  "images-na.ssl-images-amazon.com",
  "i.gr-assets.com",
  "covers.openlibrary.org",
  "s1.livelib.ru",
  "s2.livelib.ru",
  "s3.livelib.ru",
  "s4.livelib.ru",
  "lh3.googleusercontent.com",
  "books.google.com",
  "googleapis.com",
  "s3.twcstorage.ru",
  "cdn.twcstorage.ru",
  "re406cj9uj.cdn.twcstorage.ru",
  "cdn.litres.ru",
  "cdn1.litres.ru",
  "www.litres.ru",
  "litres.ru",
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
  "upload.wikimedia.org",
  "wikimedia.org",
  "fantlab.ru",
  "mnogobookaf.ru",
  "corpus.ru",
  "irecommend.ru",
  "moscowbooks.ru",
  "api.bookmate.ru",
];

// ── Разрешённые протоколы ──
const ALLOWED_PROTOCOLS = ["https:", "http:"];

// ── S3 клиент (аналогично s3-storage.ts) ──
const S3_BUCKET = config.S3_BUCKET;
const s3Client = new S3Client({
  endpoint: config.S3_ENDPOINT,
  region: config.S3_REGION,
  credentials: {
    accessKeyId: config.S3_ACCESS_KEY_ID!,
    secretAccessKey: config.S3_SECRET_ACCESS_KEY!,
  },
  forcePathStyle: false,
});

// ── Публичный URL закэшированных изображений ──
// Раздача через собственный домен (nginx проксирует /img/ в S3) — доступен
// клиентам глобально; raw-S3-хост у части пользователей (VPN/гео) не открывался.
function publicUrl(key: string): string {
  return mediaUrl(key);
}

// ── In-memory кэш URL → S3 URL ──
// Сбрасывается при перезапуске сервера — не критично, S3 постоянный
const URL_CACHE_MAX = 5000;
const CACHE_FOLDER = "image-cache";
const urlCache = new Map<string, string>();

function urlCacheSet(key: string, value: string): void {
  if (urlCache.size >= URL_CACHE_MAX) {
    const firstKey = urlCache.keys().next().value;
    if (firstKey !== undefined) urlCache.delete(firstKey);
  }
  urlCache.set(key, value);
}

/**
 * Проверяет, разрешён ли URL для проксирования.
 */
export function isAllowedUrl(url: string): boolean {
  try {
    const parsed = new URL(url);

    if (!ALLOWED_PROTOCOLS.includes(parsed.protocol)) return false;

    const hostname = parsed.hostname.toLowerCase();

    return ALLOWED_HOSTS.some(
      (allowed) => hostname === allowed || hostname.endsWith("." + allowed),
    );
  } catch {
    return false;
  }
}

/**
 * Хэш URL для использования в качестве имени файла на S3.
 */
function urlHash(url: string, width: number, quality: number): string {
  const snappedWidth = [200, 300, 400, 800, 1200].reduce((prev, curr) =>
    Math.abs(curr - width) < Math.abs(prev - width) ? curr : prev,
  );
  const snappedQuality = [75, 80, 85].reduce((prev, curr) =>
    Math.abs(curr - quality) < Math.abs(prev - quality) ? curr : prev,
  );
  return createHash("md5")
    .update(`${url}|${snappedWidth}|${snappedQuality}`)
    .digest("hex");
}

/**
 * S3-ключ для кэшированного изображения.
 */
function cacheKey(hash: string): string {
  return `${CACHE_FOLDER}/${hash}.webp`;
}

/**
 * Проверяет, существует ли объект на S3 по ключу.
 */
async function existsOnS3(key: string): Promise<boolean> {
  try {
    await s3Client.send(
      new HeadObjectCommand({
        Bucket: S3_BUCKET,
        Key: key,
      }),
    );
    return true;
  } catch (err: unknown) {
    // 404 = не найдено, всё остальное — ошибка
    if (
      err instanceof S3ServiceException &&
      (err.name === "NotFound" || err.$metadata.httpStatusCode === 404)
    ) {
      return false;
    }
    // При других ошибках (сеть, нет доступа) — логируем и считаем что не найдено
    logger.warn(
      `S3 HeadObject error for ${key}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
    return false;
  }
}

/**
 * Загружает сконвертированный buffer на S3.
 */
async function uploadToS3(buffer: Buffer, key: string): Promise<string> {
  await s3Client.send(
    new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: key,
      Body: buffer,
      ContentType: "image/webp",
      ACL: "public-read",
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );

  const url = publicUrl(key);
  logger.info(`Uploaded to S3: ${url}`);
  return url;
}

/**
 * Ключ объекта в НАШЕМ бакете, если url указывает на него (S3-хост/CDN-хост).
 * Такие объекты читаем напрямую через S3-клиент: публичный fetch за своим
 * же бакетом зависит от DNS (внутри DC может резолвиться в private IP и
 * блокироваться SSRF-защитой), а прямой GetObject надёжен и быстрее.
 */
function ownBucketKey(url: string): { bucket: string; key: string } | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const ownHosts = [
    config.S3_PUBLIC_HOST,
    "s3.twcstorage.ru",
    config.CDN_PUBLIC_HOST,
  ].filter(Boolean);
  if (!ownHosts.includes(parsed.hostname)) return null;

  const segments = parsed.pathname
    .split("/")
    .filter(Boolean)
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    });
  if (parsed.hostname === config.CDN_PUBLIC_HOST) {
    return segments.length > 0
      ? { bucket: S3_BUCKET ?? "", key: segments.join("/") }
      : null;
  }
  // S3-хост: первый сегмент — бакет
  if (segments.length < 2) return null;
  const [bucket, ...keyParts] = segments;
  if (!bucket) return null;
  if (S3_BUCKET && bucket !== S3_BUCKET) return null;
  return { bucket, key: keyParts.join("/") };
}

/**
 * Скачивает исходник обложки с фолбэком на размер по умолчанию для Google Books.
 * Максимальный рендер (zoom=0) есть не у всех книг: Google может ответить
 * ошибкой — тогда повторяем с исходной миниатюрой (zoom=1), а не отдаём битую.
 */
async function fetchSourceImage(
  url: string,
): Promise<{ buffer: Buffer; contentType: string | null }> {
  const options = {
    allowHttp: true, // часть внешних CDN (litres и др.) отдаёт http
    allowRedirects: true, // covers.openlibrary.org и др. отвечают 302-редиректом
    timeoutMs: 15_000,
    maxBytes: 20 * 1024 * 1024,
    headers: {
      "User-Agent": "BookStrata/1.0 ImageProxy",
      Referer: "https://bookstrata.ru",
    },
  };

  try {
    return await safeFetchToBuffer(url, options);
  } catch (error) {
    const fallbackUrl = degradeGoogleCoverUrl(url);
    if (!fallbackUrl || fallbackUrl === url) throw error;

    logger.warn(`Google zoom=0 недоступен, пробуем zoom=1: ${url}`);
    return await safeFetchToBuffer(fallbackUrl, options);
  }
}

/**
 * Скачивает изображение по URL, конвертирует в WebP.
 * SSRF-защита: DNS-resolve против private IP + запрет редиректов +
 * лимит размера тела — через единый safeFetchToBuffer (lib/safe-fetch).
 * Свой бакет читаем напрямую через S3 (см. ownBucketKey).
 */
async function convertToWebP(
  url: string,
  width: number,
  quality: number,
): Promise<Buffer> {
  logger.info(`Fetching: ${url}`);

  const own = ownBucketKey(url);
  if (own) {
    const obj = await s3Client.send(
      new GetObjectCommand({ Bucket: own.bucket, Key: own.key }),
    );
    const bytes = await obj.Body!.transformToByteArray();
    const inputBuffer = Buffer.from(bytes);
    logger.info(
      `Own bucket ${own.key}: ${(inputBuffer.length / 1024).toFixed(0)} KB → WebP (${width}px, q${quality})`,
    );
    return sharp(inputBuffer)
      .resize(width, undefined, { fit: "inside", withoutEnlargement: true })
      .webp({ quality })
      .toBuffer();
  }

  const { buffer: inputBuffer, contentType } = await fetchSourceImage(url);

  // Некоторые CDN (cdn.litres.ru и др.) отдают картинки БЕЗ заголовка
  // Content-Type вовсе — пустой тип не блокируем, sharp определит формат
  // по содержимому. Блокируем только явные не-image типы (HTML-капча и т.п.).
  if (contentType && !contentType.startsWith("image/")) {
    throw new Error(`Non-image content type: ${contentType}`);
  }

  logger.info(
    `Converting: ${url} → WebP (${width}px, q${quality}), source ${(inputBuffer.length / 1024).toFixed(0)} KB`,
  );

  const webpBuffer = await sharp(inputBuffer)
    .resize(width, undefined, {
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality })
    .toBuffer();

  logger.info(
    `Converted: ${url} → ${(webpBuffer.length / 1024).toFixed(0)} KB (было ${(inputBuffer.length / 1024).toFixed(0)} KB)`,
  );

  return webpBuffer;
}

/**
 * Получает WebP-изображение для указанного URL.
 * 1. Проверяет in-memory кэш
 * 2. Проверяет S3
 * 3. Если нет — скачивает, конвертирует, сохраняет на S3
 *
 * Возвращает { buffer, s3Url }.
 */
export async function getWebP(
  url: string,
  width: number = 300,
  quality: number = 80,
): Promise<{ buffer: Buffer; s3Url: string | null }> {
  const hash = urlHash(url, width, quality);
  const key = cacheKey(hash);

  // 1. In-memory кэш
  const cached = urlCache.get(hash);
  if (cached) {
    logger.debug(`Cache HIT (memory): ${url} → ${cached}`);
    return { buffer: null as unknown as Buffer, s3Url: cached };
  }

  // 2. S3
  const exists = await existsOnS3(key);
  if (exists) {
    const s3Url = publicUrl(key);
    urlCacheSet(hash, s3Url);
    logger.debug(`Cache HIT (S3): ${url} → ${s3Url}`);
    return { buffer: null as unknown as Buffer, s3Url };
  }

  // 3. Конвертируем
  logger.info(`Cache MISS: converting ${url}`);
  const webpBuffer = await convertToWebP(url, width, quality);

  // 4. Сохраняем на S3 (fire & forget — не ждём, отдаём buffer сразу)
  const uploadPromise = uploadToS3(webpBuffer, key)
    .then((s3Url) => {
      urlCacheSet(hash, s3Url);
      logger.info(`Cached on S3: ${s3Url}`);
    })
    .catch((err) => {
      logger.error(err as Error, { action: "uploadToS3", url });
    });

  // Если S3 upload занял много времени — всё равно отдаём buffer
  // В фоне дождёмся не больше 5 секунд
  await Promise.race([
    uploadPromise,
    new Promise((resolve) => setTimeout(resolve, 5000)),
  ]);

  return { buffer: webpBuffer, s3Url: null };
}

/**
 * Переводит внешнюю картинку на наш S3/CDN (формат WebP).
 * Используется при создании/обновлении коллекций и знаменитостей,
 * а также в скрипте миграции — чтобы обложки отдавались со своего CDN,
 * а не с чужих (Amazon, LiveLib, wikimedia и т.д.).
 *
 * - Если URL уже на нашем CDN/S3 или локальный — возвращает как есть.
 * - Если уже закэширован (по хэшу URL) — возвращает существующий CDN-URL.
 * - Иначе скачивает, конвертирует в WebP (до 730px) и загружает на S3.
 *
 * Возвращает null, если картинку не удалось скачать/сконвертировать.
 */
export async function externalToCdnUrl(
  url: string,
  width: number = 730,
): Promise<string | null> {
  if (!url) return null;

  // Свои/локальные — не трогаем
  if (
    url.startsWith("/") ||
    url.startsWith(config.MEDIA_PUBLIC_URL) ||
    url.includes("cdn.twcstorage.ru") ||
    url.includes("s3.twcstorage.ru")
  ) {
    return url;
  }

  if (!ALLOWED_PROTOCOLS.some((p) => url.startsWith(p))) return null;

  // SSRF-гвард: DNS-resolve против private IP (169.254.169.254 и т.п.).
  // Раньше проверялся только протокол — fetch уходил на произвольный хост.
  try {
    await assertSafeImageUrl(url, { allowHttp: true });
  } catch {
    logger.warn(`externalToCdnUrl: заблокирован небезопасный URL: ${url}`);
    return null;
  }

  const hash = urlHash(url, width, 85);
  const key = cacheKey(hash);

  // Уже закэширован (в памяти или на S3)
  const memoryCached = urlCache.get(hash);
  if (memoryCached) return memoryCached;

  try {
    const exists = await existsOnS3(key);
    if (exists) {
      const s3Url = publicUrl(key);
      urlCacheSet(hash, s3Url);
      return s3Url;
    }
  } catch (err) {
    logger.warn(
      `externalToCdnUrl: S3 check failed for ${url}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  }

  try {
    const webpBuffer = await convertToWebP(url, width, 85);
    const s3Url = await uploadToS3(webpBuffer, key);
    urlCacheSet(hash, s3Url);
    return s3Url;
  } catch (err) {
    logger.error(err as Error, { action: "externalToCdnUrl", url });
    return null;
  }
}

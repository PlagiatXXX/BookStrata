// backend/src/lib/storage/file-cleanup.ts
// Очистка осиротевших файлов обложек: при замене обложки или удалении
// сущности старый файл удаляется из хранилища, ЕСЛИ он наш (S3/CDN/local)
// и на него больше никто не ссылается в БД.
import { createLogger } from "../logger.js";
import { prisma } from "../prisma.js";
import { config } from "../../config/env.js";
import { storage } from "./index.js";

const logger = createLogger("FileCleanup", { color: "yellow" });

const S3_HOST = config.S3_PUBLIC_HOST;
const CDN_HOST = config.CDN_PUBLIC_HOST;
const MEDIA_HOST = new URL(config.MEDIA_PUBLIC_URL).hostname.toLowerCase();
const MEDIA_PATH_PREFIX = new URL(config.MEDIA_PUBLIC_URL).pathname.replace(/^\//, "");
const S3_BUCKET = config.S3_BUCKET;
const UPLOADS_PREFIX = config.UPLOADS_BASE_URL.startsWith("/")
  ? config.UPLOADS_BASE_URL
  : `/${config.UPLOADS_BASE_URL}`;

/**
 * Извлекает key файла из URL, если файл лежит в НАШЕМ хранилище:
 * - свой домен: {MEDIA_PUBLIC_URL}/{key} → key
 * - S3: {S3_PUBLIC_HOST}/{bucket}/{key} → key
 * - CDN: {CDN_PUBLIC_HOST}/{key} → key
 * - local: {UPLOADS_BASE_URL}/{folder}/{uuid}.ext → URL как есть
 * Возвращает null для внешних URL (Amazon, litres и т.д.) — их не трогаем.
 */
export function extractStorageKey(url: string | null | undefined): string | null {
  if (!url) return null;

  const cleanUrl = url.split('#')[0]?.split('?')[0] ?? url;

  // Локальные файлы (STORAGE_PROVIDER=local)
  if (cleanUrl.startsWith(UPLOADS_PREFIX)) return cleanUrl;

  try {
    const parsed = new URL(cleanUrl);
    const host = parsed.hostname.toLowerCase();
    if (
      host === MEDIA_HOST &&
      MEDIA_PATH_PREFIX &&
      parsed.pathname.startsWith(`/${MEDIA_PATH_PREFIX}/`)
    ) {
      return parsed.pathname.slice(MEDIA_PATH_PREFIX.length + 2);
    }
    if (host === CDN_HOST) {
      return parsed.pathname.replace(/^\//, "");
    }
    if (host === S3_HOST) {
      const path = parsed.pathname.replace(/^\//, "");
      if (S3_BUCKET && path.startsWith(`${S3_BUCKET}/`)) {
        return path.slice(S3_BUCKET.length + 1);
      }
      // URL без имени бакета (например редиректы) — не трогаем
      return null;
    }
  } catch {
    // невалидный URL — не наш
  }
  return null;
}

/**
 * Проверяет, ссылается ли хоть одна запись БД на этот URL.
 * Все поля, куда могут попасть наши файлы (обложки книг, коллекций,
 * знаменитостей, тир-листов, вхождений, новостей, аватарок).
 */
export async function isUrlInUse(url: string): Promise<boolean> {
  const cleanUrl = url.split('#')[0]?.split('?')[0] ?? url;
  const key = extractStorageKey(cleanUrl);

  const [
    book,
    bookOg,
    bookVideo,
    editorialDraft,
    editorialPublication,
    author,
    collection,
    collectionCover,
    celebrity,
    tierList,
    placement,
    news,
    user,
    flag,
    achievement,
  ] = await Promise.all([
    prisma.book.findFirst({ where: { coverImageUrl: cleanUrl }, select: { id: true } }),
    prisma.book.findFirst({ where: { ogImageUrl: cleanUrl }, select: { id: true } }),
    prisma.book.findFirst({
      where: {
        OR: [
          { animatedCoverUrl: cleanUrl },
          { animatedCoverUrl: { startsWith: `${cleanUrl}#` } },
          { animatedCoverUrl: { startsWith: `${cleanUrl}?` } },
        ],
      },
      select: { id: true },
    }),
    key && prisma.bookEditorialDraft.findFirst({ where: { coverKeys: { has: key } }, select: { bookId: true } }),
    key && prisma.bookEditorialPublication.findFirst({ where: { coverKeys: { has: key } }, select: { bookId: true } }),
    prisma.author.findFirst({ where: { heroImageUrl: cleanUrl }, select: { id: true } }),
    prisma.collection.findFirst({ where: { bookCovers: { has: cleanUrl } }, select: { id: true } }),
    prisma.collection.findFirst({ where: { coverImageUrl: cleanUrl }, select: { id: true } }),
    prisma.celebrity.findFirst({ where: { photoUrl: cleanUrl }, select: { id: true } }),
    prisma.tierList.findFirst({ where: { coverImageUrl: cleanUrl }, select: { id: true } }),
    prisma.bookPlacement.findFirst({ where: { coverImageUrl: cleanUrl }, select: { tierListId: true } }),
    prisma.newsArticle.findFirst({ where: { imageUrl: cleanUrl }, select: { id: true } }),
    prisma.user.findFirst({ where: { avatarUrl: cleanUrl }, select: { id: true } }),
    prisma.contentFlag.findFirst({ where: { imageUrl: cleanUrl }, select: { id: true } }),
    prisma.achievement.findFirst({ where: { iconUrl: cleanUrl }, select: { id: true } }),
  ]);

  return Boolean(
    book || bookOg || bookVideo || editorialDraft || editorialPublication ||
      author || collection || collectionCover || celebrity || tierList ||
      placement || news || user || flag || achievement,
  );
}

/**
 * Удаляет файл, если он наш и на него никто не ссылается.
 * Ошибки удаления не пробрасываются — это фоновая чистка.
 */
export async function deleteIfOrphaned(url: string | null | undefined): Promise<boolean> {
  if (!url) return false;

  const key = extractStorageKey(url);
  if (!key) return false;

  try {
    if (await isUrlInUse(url)) {
      return false;
    }
    await storage.deleteFile(key);
    logger.info(`Удалён осиротевший файл: ${url}`);
    return true;
  } catch (err) {
    logger.warn(
      `Не удалось удалить файл ${url}: ${err instanceof Error ? err.message : String(err)}`,
    );
    return false;
  }
}

/**
 * Удаляет старую обложку при её замене на новую (если URL реально изменился).
 */
export async function deleteCoverIfChanged(
  oldUrl: string | null | undefined,
  newUrl: string | null | undefined,
): Promise<void> {
  if (oldUrl && oldUrl !== newUrl) {
    await deleteIfOrphaned(oldUrl);
  }
}

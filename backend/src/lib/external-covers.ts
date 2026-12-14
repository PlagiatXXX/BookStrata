// backend/src/lib/external-covers.ts
// Перевод внешних обложек (Amazon, LiveLib, Google, wikimedia и т.д.)
// на наш S3/CDN через image-proxy (WebP, кэш по хэшу URL).
// Используется при создании/обновлении коллекций, знаменитостей
// и в скрипте миграции существующих данных.

import { externalToCdnUrl } from "../modules/image-proxy/image-proxy.service.js";
import { upgradeGoogleCoverUrl } from "./google-covers.js";
import { createLogger } from "./logger.js";
import { prisma } from "./prisma.js";

const logger = createLogger("ExternalCovers", { color: "magenta" });

const CONCURRENCY = 4;

async function mapWithConcurrency<T, R>(
  items: T[],
  fn: (item: T) => Promise<R>,
  concurrency = CONCURRENCY,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;

  async function worker() {
    while (true) {
      const idx = next++;
      const item = items[idx];
      if (item === undefined) return;
      results[idx] = await fn(item);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker()),
  );
  return results;
}

/**
 * Переводит один URL на наш CDN. Если это уже своя/локальная картинка —
 * возвращает как есть. При ошибке конвертации — возвращает исходный URL
 * (не ломает сохранение коллекции из-за одной битой обложки).
 */
export async function migrateUrlToCdn(url: string): Promise<string> {
  // Google отдаёт thumbnail в 128px — сначала просим максимальный рендер,
  // иначе в CDN осядет мыло. Если максимум недоступен — берём исходный.
  const hiRes = upgradeGoogleCoverUrl(url) ?? url;
  let result = await externalToCdnUrl(hiRes, 730);
  if (!result && hiRes !== url) {
    result = await externalToCdnUrl(url, 730);
  }
  return result ?? url;
}

export interface BookCoverShape {
  coverImageUrl?: string;
  [key: string]: unknown;
}

/**
 * Прогоняет все книги коллекции/знаменитости: внешние coverImageUrl
 * переводит на CDN, возвращает НОВЫЙ объект (старый не мутирует).
 */
export async function migrateBookCovers<T extends BookCoverShape>(
  books: Record<string, T>,
): Promise<Record<string, T>> {
  const entries = Object.entries(books);
  const migrated = await mapWithConcurrency(entries, async ([id, book]) => {
    const url = book.coverImageUrl;
    if (!url) return [id, book];
    const cdnUrl = await migrateUrlToCdn(url);
    return [id, cdnUrl === url ? book : { ...book, coverImageUrl: cdnUrl }];
  });
  return Object.fromEntries(migrated);
}

/** Прогоняет массив URL (например, bookCovers) через миграцию. */
export async function migrateUrlsArray(urls: string[]): Promise<string[]> {
  return mapWithConcurrency(urls, migrateUrlToCdn);
}

// Google-хелперы живут в отдельном модуле: image-proxy импортирует их,
// а этот файл импортирует image-proxy — общий модуль разрывает цикл.
export {
  upgradeGoogleCoverUrl,
  degradeGoogleCoverUrl,
} from "./google-covers.js";

/**
 * Переводит обложки уже сохранённых книг на наш CDN (после коммита транзакции).
 *
 * Вызывается ПОСЛЕ prisma.$transaction: сетевой fetch внутри транзакции держал бы
 * коннект до 15 с на каждую книгу и мог исчерпать пул при массовом сохранении.
 * Для Google Books сначала запрашивается максимальный рендер (zoom=0), при
 * неудаче — исходный URL. Любая ошибка оставляет прежний URL: книга уже сохранена,
 * ленивый прокси подстрахует при показе.
 *
 * @param bookIds книги, созданные/затронутые операцией
 * @param options.budgetMs общий бюджет времени; не успевшие книги остаются как есть
 */
export async function migrateBookCoversByIds(
  bookIds: number[],
  options: { budgetMs?: number } = {},
): Promise<void> {
  const ids = [
    ...new Set(bookIds.filter((id) => Number.isInteger(id) && id > 0)),
  ];
  if (ids.length === 0) return;

  const deadline = Date.now() + (options.budgetMs ?? 8000);

  try {
    const books = await prisma.book.findMany({
      where: { id: { in: ids } },
      select: { id: true, coverImageUrl: true },
    });

    const pending = books.filter((book) => book.coverImageUrl);
    if (pending.length === 0) return;

    await mapWithConcurrency(pending, async (book) => {
      if (Date.now() > deadline) return;

      const source = book.coverImageUrl;
      try {
        const hiRes = upgradeGoogleCoverUrl(source) ?? source;
        let cdnUrl = await externalToCdnUrl(hiRes, 730);
        // Максимальный рендер есть не у всех книг — пробуем исходный размер
        if (!cdnUrl && hiRes !== source) {
          cdnUrl = await externalToCdnUrl(source, 730);
        }
        if (!cdnUrl || cdnUrl === source) return;

        await prisma.book.update({
          where: { id: book.id },
          data: { coverImageUrl: cdnUrl },
        });
      } catch (error) {
        logger.warn("Не удалось перевести обложку на CDN", {
          bookId: book.id,
          url: source,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    });
  } catch (error) {
    // Миграция обложек — вспомогательный шаг: не влияем на результат запроса
    logger.warn("migrateBookCoversByIds завершился с ошибкой", {
      ids: ids.length,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

import * as cheerio from "cheerio";
import { createLogger } from "../../lib/logger.js";
import {
  getFromCache,
  setToCache,
  deleteFromCache,
  acquireLock,
  releaseLock,
} from "../../lib/cache.js";
import type { BookSearchResult } from "../books/books.service.js";

const logger = createLogger("LiveLib", { color: "magenta" });

const LIVELIB_BASE = "https://www.livelib.ru";
const CACHE_TTL = 300;
const MAX_PAGES_PER_LIST = 50; // до ~1000 книг на список
const PAGE_ATTEMPTS = 2;
const PAGE_RETRY_DELAY_MS = 400;

/**
 * @deprecated LiveLib перешёл на Next.js SPA — данные больше не в HTML.
 * Оставлено для обратной совместимости тестов.
 */
export interface LiveLibBookRaw {
  title: string;
  author: string;
  coverImageUrl: string | null;
  liveLibUrl: string;
}

/**
 * @deprecated LiveLib перешёл на Next.js SPA — используется RSC payload.
 * Оставлено для обратной совместимости тестов.
 */
export function extractBooksFromHtml(html: string): LiveLibBookRaw[] {
  const $ = cheerio.load(html);

  const books: LiveLibBookRaw[] = [];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function extractCover($el: cheerio.Cheerio<any>): string | null {
    const $img = $el.find("img");
    const pagespeedLazy = $img.attr("data-pagespeed-lazy-src");
    if (pagespeedLazy) return pagespeedLazy;
    const dataSrc = $img.attr("data-src");
    if (dataSrc) return dataSrc;
    const style = $el.attr("style") || "";
    const match = style.match(/url\(([^)]+)\)/);
    if (match?.[1]) return match[1];
    const src = $img.attr("src");
    if (src && !src.startsWith("/pagespeed_static/")) return src;
    return null;
  }

  $(".object-wrapper.object-edition").each((_, el) => {
    const $el = $(el);
    const title = $el.find(".brow-title a.title").text().trim();
    if (!title) return;
    const author = $el.find("a.description").first().text().trim();
    const coverImageUrl = extractCover($el.find(".object-cover"));
    const liveLibUrl =
      $el.find(".ll-redirect").attr("data-link") ||
      $el.find(".brow-title a.title").attr("href") ||
      "";
    books.push({ title, author, coverImageUrl, liveLibUrl });
  });

  if (books.length === 0) {
    $("li.slide-book__item").each((_, el) => {
      const $el = $(el);
      const title = $el.find("a.slide-book__title").text().trim();
      if (!title) return;
      const author = $el.find("a.slide-book__author").text().trim();
      const $coverImg = $el.find(".slide-book__link");
      const coverImageUrl = extractCover($coverImg);
      const liveLibUrl =
        $el.find(".slide-book__link").attr("href") ||
        $el.find("a.slide-book__title").attr("href") ||
        "";
      books.push({ title, author, coverImageUrl, liveLibUrl });
    });
  }

  return books;
}

/** Реалистичные браузерные заголовки, чтобы LiveLib не блокировал */
const BROWSER_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
  "Accept-Language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
  "Accept-Encoding": "gzip, deflate, br",
  "Cache-Control": "no-cache",
  Pragma: "no-cache",
  Referer: "https://www.livelib.ru/",
  DNT: "1",
  "Upgrade-Insecure-Requests": "1",
};

/**
 * Строит корректный Next-Router-State-Tree для страницы коллекции пользователя.
 * Next.js использует это дерево для определения, какой кусок страницы отрендерить.
 */
function makeRscStateTree(userId: number, collectionType: string): string {
  const tree = [
    "",
    {
      children: [
        "users",
        {
          children: [
            String(userId),
            {
              children: [
                "books",
                {
                  children: [collectionType, { children: ["__PAGE__", {}] }],
                },
              ],
            },
          ],
        },
      ],
    },
  ];
  return encodeURIComponent(JSON.stringify(tree));
}

/** Заголовки для RSC-запроса к Next.js App Router */
function makeRscHeaders(
  userId: number,
  collectionType: string,
): Record<string, string> {
  return {
    ...BROWSER_HEADERS,
    RSC: "1",
    Accept: "*/*",
    "Next-Router-State-Tree": makeRscStateTree(userId, collectionType),
  };
}

/**
 * Извлекает все art_edition объекты из RSC-текста.
 * Проходит по всему тексту, находит сбалансированные JSON-объекты,
 * содержащие "art_edition", и собирает их.
 */
function extractAllBooksFromRsc(rscText: string): LiveLibApiBook[] {
  const books: LiveLibApiBook[] = [];
  const searchKey = '"art_edition":{';
  let pos = 0;

  while ((pos = rscText.indexOf(searchKey, pos)) !== -1) {
    // Ищем `{` перед `"art_edition"` — начало объекта книги
    let bookStart = pos;
    while (bookStart >= 0) {
      if (rscText[bookStart] === "{") break;
      bookStart--;
    }
    if (bookStart < 0) {
      pos += searchKey.length;
      continue;
    }

    const parentObj = extractBalanced(rscText, bookStart);
    if (!parentObj) {
      pos += searchKey.length;
      continue;
    }

    try {
      const parsed = JSON.parse(parentObj) as LiveLibApiBook;
      if (parsed.art_edition?.title) {
        books.push(parsed);
      }
    } catch {
      // невалидный объект — пропускаем
    }
    pos = bookStart + parentObj.length;
  }

  return books;
}

/**
 * Извлекает userId из редиректа /reader/{username} → /users/{userId}
 */
async function resolveUserId(username: string): Promise<number> {
  const url = `${LIVELIB_BASE}/reader/${encodeURIComponent(username)}`;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);

      let location = "";
      let responseStatus = 0;
      try {
        const response = await fetch(url, {
          method: "HEAD",
          headers: BROWSER_HEADERS,
          signal: controller.signal,
          redirect: "manual",
        });
        location = response.headers.get("location") || "";
        responseStatus = response.status;

        // Если редиректа нет — проверяем тело ответа (тоже под таймаутом)
        if (!location && response.ok) {
          const body = await response.text();
          const bodyMatch = body.match(/\/users\/(\d+)/);
          if (bodyMatch) return Number(bodyMatch[1]);
        }
      } finally {
        clearTimeout(timeout);
      }

      const match = location.match(/\/users\/(\d+)/);
      if (match) {
        logger.info(`Пользователь "${username}" → userId ${match[1]}`);
        return Number(match[1]);
      }

      if (responseStatus === 404) {
        throw new Error("Пользователь не найден на LiveLib");
      }
    } catch (err) {
      if ((err as Error).message === "Пользователь не найден на LiveLib") {
        throw err;
      }
      logger.warn(
        `Ошибка при получении userId (попытка ${attempt}): ${(err as Error).message}`,
      );
    }

    if (attempt < 2) await new Promise((r) => setTimeout(r, 1000));
  }

  throw new Error(`Не удалось найти пользователя "${username}" на LiveLib`);
}

interface LiveLibApiBook {
  id: number;
  art_edition: {
    id: number;
    title: string;
    authors: { full_name: string }[];
    cover_url: string;
    url: string;
  };
}

/**
 * Находит сбалансированный JSON-объект или массив в тексте, начиная с позиции openPos.
 * Возвращает найденный фрагмент текста и позицию закрывающего символа.
 */
function extractBalanced(text: string, openPos: number): string | null {
  if (openPos >= text.length) return null;
  const openChar = text[openPos];
  const closeChar = openChar === "{" ? "}" : openChar === "[" ? "]" : null;
  if (!closeChar) return null;

  let depth = 1;
  let i = openPos + 1;
  let inString = false;

  while (i < text.length && depth > 0) {
    const ch = text[i]!;
    if (inString) {
      if (ch === "\\")
        i++; // skip escaped
      else if (ch === '"') inString = false;
    } else {
      if (ch === '"') inString = true;
      else if (ch === openChar) depth++;
      else if (ch === closeChar) depth--;
    }
    i++;
  }

  return depth === 0 ? text.slice(openPos, i) : null;
}

/**
 * Загружает одну страницу списка книг через RSC payload.
 * Страница кодируется через ?page=N.
 */
async function fetchRscListPage(
  userId: number,
  list: string,
  page: number,
): Promise<{ books: LiveLibApiBook[]; error: boolean }> {
  const collectionType = list === "read" ? "read" : "wish";
  const baseUrl = `${LIVELIB_BASE}/users/${userId}/books/${collectionType}`;
  const url = page === 1 ? baseUrl : `${baseUrl}?page=${page}`;
  logger.info(`Fetching LiveLib RSC: ${url}`);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(url, {
      headers: makeRscHeaders(userId, collectionType),
      signal: controller.signal,
    });

    if (!response.ok) {
      if (response.status === 404) {
        // Список не найден (например, у пользователя нет wish-списка) — это конец списка
        logger.warn(`Список ${list} не найден для userId ${userId}`);
        return { books: [], error: false };
      }
      // 429/403/5xx — это сбой, а не конец списка: помечаем результат как неполный
      logger.warn(`RSC запрос вернул ${response.status} для ${url}`);
      return { books: [], error: true };
    }

    // Читаем тело ПОД таймаутом: медленный trickle-ответ не может
    // держать соединение бесконечно после быстрых заголовков
    const text = await response.text();
    return { books: extractAllBooksFromRsc(text), error: false };
  } catch (err) {
    logger.warn(
      `Ошибка при загрузке RSC списка ${list}: ${(err as Error).message}`,
    );
    return { books: [], error: true };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Загружает страницу списка с одной повторной попыткой.
 * 429/403/5xx от LiveLib — временный сбой, поэтому страницу имеет смысл
 * перезапросить. Повтор не начинается, если общий дедлайн импорта истёк.
 */
async function fetchRscListPageWithRetry(
  userId: number,
  list: string,
  page: number,
  deadline: number,
): Promise<{ books: LiveLibApiBook[]; error: boolean }> {
  let lastError = false;
  for (let attempt = 1; attempt <= PAGE_ATTEMPTS; attempt++) {
    if (attempt > 1) {
      if (Date.now() > deadline) break;
      await sleep(PAGE_RETRY_DELAY_MS);
    }
    const result = await fetchRscListPage(userId, list, page);
    if (!result.error) return result;
    lastError = true;
  }
  return { books: [], error: lastError };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Загружает все страницы одного списка (read / wish) для пользователя.
 * Страницы запрашиваются последовательно, чтобы не нагружать LiveLib.
 * Дубликаты (из React Query cache) отфильтровываются по art_edition.url.
 * deadline — общий бюджет всего импорта: при его превышении пагинация останавливается.
 */
async function fetchListWithPagination(
  userId: number,
  list: string,
  deadline: number,
): Promise<{
  books: BookSearchResult[];
  truncated: boolean;
  pagesFetched: number;
}> {
  const seenUrls = new Set<string>();
  const allBooks: BookSearchResult[] = [];
  let truncated = false;
  let pagesFetched = 0;
  let page = 1;

  for (; page <= MAX_PAGES_PER_LIST; page++) {
    // Общий дедлайн импорта истёк — не начинаем новую страницу
    if (Date.now() > deadline) {
      logger.warn(
        `Дедлайн импорта истёк на странице ${page} списка ${list} для userId ${userId}`,
      );
      truncated = true;
      break;
    }

    const { books: apiBooks, error } = await fetchRscListPageWithRetry(
      userId,
      list,
      page,
      deadline,
    );

    if (error) {
      // Ошибка страницы не равна концу списка — результат неполный
      truncated = true;
      break;
    }

    if (apiBooks.length === 0) {
      logger.info(
        `Список ${list} закончился на странице ${page} для userId ${userId}`,
      );
      break;
    }

    let newCount = 0;
    for (const b of apiBooks) {
      const key = b.art_edition.url || b.art_edition.title;
      if (seenUrls.has(key)) continue;
      seenUrls.add(key);
      newCount++;

      const author =
        b.art_edition.authors
          ?.map((a: { full_name: string }) => a.full_name)
          .join(", ") || "Неизвестен";

      allBooks.push({
        openLibraryKey: `livelib:${b.art_edition.url}`,
        title: b.art_edition.title,
        author,
        coverUrl: b.art_edition.cover_url,
        coverUrlLarge: b.art_edition.cover_url,
        // Список LiveLib → статус полки BookStrata
        shelfStatus: list === "read" ? "read" : "want_to_read",
      });
    }

    logger.info(
      `Страница ${page} списка ${list}: +${newCount} новых (всего ${allBooks.length})`,
    );
    pagesFetched += 1;

    // Если не появилось новых книг — конец списка
    if (newCount === 0) break;
  }

  // Цикл исчерпал лимит страниц, не дойдя до конца списка
  if (page > MAX_PAGES_PER_LIST) truncated = true;

  return { books: allBooks, truncated, pagesFetched };
}

/**
 * Загрузка книг пользователя из его списков на LiveLib.
 * Собирает все страницы /read (прочитанное) и /wish (хочу прочитать).
 */
// Дедлайн на весь импорт: без него 100 последовательных fetch (50 стр × 2 списка)
// при медленном LiveLib держат воркер до ~12 минут.
const IMPORT_DEADLINE_MS = 90_000;
// Минимальный интервал между forceRefresh одного username (setnx-лок в Redis):
// иначе любой юзер мог сбросить кэш любого livelib-username и триггерить полный проход.
const FORCE_REFRESH_LOCK_TTL = 5 * 60; // 5 минут
// TTL кэша пустого результата: короче полного, чтобы «пустой профиль»
// не заставлял каждый запрос снова ходить по всем страницам LiveLib.
const EMPTY_RESULT_TTL = 60;

export interface LiveLibImportResult {
  books: BookSearchResult[];
  truncated: boolean;
  /** Сколько страниц реально удалось загрузить (для логов/диагностики) */
  pagesFetched: number;
}

export async function fetchUserBooks(
  username: string,
  forceRefresh?: boolean,
): Promise<LiveLibImportResult> {
  const cacheKey = `livelib:user:${username.toLowerCase()}`;
  const lockKey = `livelib:lock:${username.toLowerCase()}`;

  // Принудительно сбрасываем кэш, если запрошено обновление —
  // но только захватив setnx-лок (не чаще раза в 5 минут на username)
  if (forceRefresh) {
    const acquired = await acquireLock(lockKey, FORCE_REFRESH_LOCK_TTL);
    if (!acquired) {
      throw new Error(
        `Обновление для пользователя "${username}" запрашивается слишком часто. Повторите через несколько минут.`,
      );
    }
    try {
      logger.info(
        `Force refresh for LiveLib user "${username}" — clearing cache`,
      );
      await deleteFromCache(cacheKey);
      return await fetchUserBooksWithDeadline(username, cacheKey);
    } catch (err) {
      // При ошибке снимаем лок, чтобы не блокировать повторные попытки.
      // При успехе лок живёт все FORCE_REFRESH_LOCK_TTL (5 минут) по TTL.
      await releaseLock(lockKey);
      throw err;
    }
  }

  return fetchUserBooksWithDeadline(username, cacheKey);
}

/** Результат импорта, который хранится в кэше — вместе с признаком неполноты */
interface CachedLiveLibResult {
  books: BookSearchResult[];
  truncated: boolean;
  /** Сколько страниц было загружено при наполнении кэша (нет в старых записях) */
  pagesFetched?: number;
}

async function fetchUserBooksWithDeadline(
  username: string,
  cacheKey: string,
): Promise<LiveLibImportResult> {
  const deadline = Date.now() + IMPORT_DEADLINE_MS;

  // Старые записи кэша — просто массив книг; новые — объект с truncated,
  // чтобы неполный результат при кэш-хите не терял предупреждение
  const cached = await getFromCache<CachedLiveLibResult | BookSearchResult[]>(
    cacheKey,
  );
  if (cached) {
    const books = Array.isArray(cached) ? cached : cached.books;
    const truncated = Array.isArray(cached) ? false : cached.truncated === true;
    // Для старых записей без pagesFetched считаем 0 (страницы не загружались)
    const pagesFetched = Array.isArray(cached)
      ? 0
      : (cached.pagesFetched ?? 0);
    logger.info(
      `Cache HIT for LiveLib user "${username}": ${books.length} books` +
        (truncated ? " (неполный)" : "") +
        ` (страниц в кэше: ${pagesFetched})`,
    );
    return { books, truncated, pagesFetched };
  }

  // Получаем userId через редирект
  const userId = await resolveUserId(username);

  // Собираем книги из обоих списков с пагинацией
  const seenKeys = new Set<string>();
  const allResults: BookSearchResult[] = [];
  let truncated = false;
  let pagesFetched = 0;

  for (const list of ["read", "wish"]) {
    const result = await fetchListWithPagination(userId, list, deadline);
    if (result.truncated) truncated = true;
    pagesFetched += result.pagesFetched;
    for (const b of result.books) {
      const key = b.openLibraryKey;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      allResults.push(b);
    }
  }

  // Кэшируем ЛЮБОЙ результат: полный — на 300 с, пустой или неполный — на 60 с,
  // чтобы повтор быстрее мог дочитать хвост списка. Флаг truncated храним
  // в кэше — иначе кэш-хит «прячет» предупреждение о неполных книгах
  await setToCache(
    cacheKey,
    { books: allResults, truncated, pagesFetched } satisfies CachedLiveLibResult,
    allResults.length > 0 && !truncated ? CACHE_TTL : EMPTY_RESULT_TTL,
  );

  logger.info(
    `Загружено всего ${allResults.length} книг для "${username}"` +
      (truncated ? " (результат неполный)" : "") +
      ` (страниц: ${pagesFetched})`,
  );
  return { books: allResults, truncated, pagesFetched };
}

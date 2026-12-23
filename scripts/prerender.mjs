/**
 * Prerender — генерация статического HTML для публичных маршрутов SPA.
 *
 * Запускается после `vite build`. Использует Playwright, чтобы открыть
 * каждый маршрут, дождаться полного рендеринга React и сохранить HTML
 * в dist/{route}/index.html.
 *
 * Использование: node scripts/prerender.mjs
 */

import { chromium } from "playwright";
import { createServer } from "http";
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, copyFileSync, readdirSync, rmSync, rmdirSync } from "fs";
import { resolve, dirname, extname } from "path";
import { fileURLToPath } from "url";

/**
 * Обратная транслитерация: из латинского slug → читаемый русский текст.
 * Используется как fallback, если API не вернул данные тир-листа.
 * 
 * Пример: "moi-lyubimye-knigi-2024-a7bsy0" → "Мои любимые книги 2024"
 */
function deslugify(slug) {
  // Убираем случайный суффикс (последний сегмент, короткий, с цифрами)
  const segments = slug.split('-');
  const last = segments[segments.length - 1];
  // Суффикс уникальности: короткий, буквы+цифры (например "a7bsy0")
  // Числа без букв ("10", "2024") — не суффикс, а часть названия
  if (last && last.length <= 8 && /^[a-z0-9]+$/.test(last) && /[a-z]/.test(last) && /\d/.test(last)) {
    segments.pop();
  }
  const latinText = segments.join(' ');

  // Обратная транслитерация: латиница → кириллица
  // Многосимвольные сопоставления должны обрабатываться раньше односимвольных
  const map = [
    ['shch', 'щ'], ['sh', 'ш'], ['ch', 'ч'], ['zh', 'ж'],
    ['yu', 'ю'], ['ya', 'я'], ['yo', 'ё'],
    ['j', 'й'], ['c', 'ц'], ['h', 'х'],
    ['a', 'а'], ['b', 'б'], ['v', 'в'], ['g', 'г'], ['d', 'д'],
    ['e', 'е'], ['z', 'з'], ['i', 'и'], ['k', 'к'], ['l', 'л'],
    ['m', 'м'], ['n', 'н'], ['o', 'о'], ['p', 'п'], ['r', 'р'],
    ['s', 'с'], ['t', 'т'], ['u', 'у'], ['f', 'ф'], ['y', 'ы'],
  ];

  let result = latinText;
  for (const [latin, cyrillic] of map) {
    result = result.replace(new RegExp(latin, 'g'), cyrillic);
  }

  // Если после всех преобразований пусто — возвращаем "Книжный тир-лист"
  if (!result.trim()) return "Книжный тир-лист";
  // Первая буква заглавная
  return result.charAt(0).toUpperCase() + result.slice(1);
}

/**
 * HTML-экранирование пользовательских строк (названия тир-листов, коллекций,
 * знаменитостей) перед вставкой в fallback-HTML пререндера.
 * Без этого title тир-листа вида `<img src=x onerror=...>` исполнялся
 * в статическом HTML, отдаваемом всем пользователям и ботам (stored XSS).
 */
export function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Очищает HTML от блоков всплывающих тоастов (sileo).
 * Тоасты уведомлений об ошибках/успехах не должны попадать
 * в статическую поисковую верстку.
 */
export function stripToastMarkup(html) {
  if (!html) return "";
  // DOM-очистка перед page.content() уже удаляет [data-sileo-viewport],
  // [data-sileo-container] и .sileo-toast. Здесь на случай позднего рендера
  // остаётся только удаление viewport-секции (без хрупкого regex по <div>).
  return html.replace(/<section\s+[^>]*data-sileo-viewport[^>]*>[\s\S]*?<\/section>/gi, "");
}

/**
 * Удаляет modulepreload-ссылки, которые Vite-preload-хелпер добавляет
 * в DOM во время исполнения страницы в Puppeteer. Они попадают в снимок
 * page.content() как `<link rel="modulepreload" as="script">`, и браузер
 * запрашивает все async-чанки параллельно с основным бандлом (у страницы
 * книги — ~50 файлов), конкурируя за канал на медленных сетях.
 * Исходные ссылки из index.html (без as="script") остаются — они грузят
 * только vendor-чанки, нужные для первого рендера.
 */
export function stripDynamicModulepreloads(html) {
  if (!html) return "";
  return html.replace(/<link[^>]*rel="modulepreload"[^>]*as="script"[^>]*>\s*/gi, "");
}

/**
 * Убирает блокирующий `<link rel="stylesheet">` Footer CSS из статичного снимка.
 * Vite вставляет его в head (Footer — ниже первого экрана), и он попадает в
 * аудит render-blocking, хотя футер не нужен для FCP/LCP. При старте приложения
 * Vite-preload-хелпер сам добавит стили при загрузке чанка Footer — как в SPA.
 */
export function stripFooterStylesheet(html) {
  if (!html) return "";
  return html.replace(/<link\b[^>]*href="\/assets\/Footer-[^"]+\.css"[^>]*>\s*/gi, "");
}

/**
 * На главной первый экран использует Space Grotesk и Manrope (включая S и D).
 * Страница книги (вариант A, для пререндера и ботов) использует
 * Cormorant Garamond и PT Sans — их и предзагружаем.
 * На всех остальных маршрутах preload Space Grotesk (нужен только лендингу)
 * снимаем — он конкурирует за канал с основным Montserrat/Onest cyrillic.
 */
export function tuneBookFontPreloads(html, routePath) {
  if (!html) return "";
  if (routePath === "/") {
    const preloads = ["manrope-cyrillic", "manrope-latin"]
      .filter((font) => !html.includes(`href="/fonts/${font}.woff2"`))
      .map((font) => `<link rel="preload" as="font" type="font/woff2" href="/fonts/${font}.woff2" crossorigin>`);
    if (!preloads.length) return html;
    return html.replace(/<link\b[^>]*rel="(?:preload|stylesheet)"[^>]*>|<\/head>/i, `${preloads.join("\n    ")}\n    $&`);
  }
  if (typeof routePath !== "string") {
    return html;
  }
  if (!routePath.startsWith("/books/")) {
    // Space Grotesk нужен только hero лендинга — на остальных маршрутах
    // его preload лишь конкурирует за канал с Montserrat/Onest cyrillic.
    return html.replace(
      /<link[^>]*rel="preload"[^>]*space-grotesk-latin\.woff2[^>]*>\s*/gi,
      "",
    );
  }

  let result = html.replace(
    /<link[^>]*rel="preload"[^>]*space-grotesk-latin\.woff2[^>]*>\s*/gi,
    "",
  );

  const fonts = [
    "cormorant-garamond-cyrillic",
    "cormorant-garamond-latin",
    "pt-sans-400-cyrillic",
    "pt-sans-400-latin",
  ].filter((font) => !html.includes(`href="/fonts/${font}.woff2"`));
  if (fonts.length > 0) {
    const links = fonts
      .map((font) => `<link rel="preload" as="font" type="font/woff2" href="/fonts/${font}.woff2" crossorigin>`)
      .join("\n    ");
    result = result.replace("</head>", `    ${links}\n  </head>`);
  }

  return result;
}

/**
 * Убирает абсолютный origin превью-сервера (HOST:PORT ниже) из атрибутов
 * ресурсов в снимке страницы. Ассеты, взятые через
 * `new URL('./asset', import.meta.url).href`, в превью раскрываются в
 * http://127.0.0.1:4173/... и запекаются в статичный HTML дословно —
 * поисковики видят mixed content, а no-JS/fallback-картинки биты.
 * Режем только значения src/href/srcset: текстовые упоминания адреса
 * превью (например, статья про SSR) не трогаем.
 * Синхронизировано с HOST/PORT превью-сервера ниже.
 */
const PREVIEW_ORIGINS = ["http://127.0.0.1:4173", "http://localhost:4173"];

export function stripPreviewOrigin(html) {
  if (!html) return html;
  return html.replace(
    /\b(src|href|srcset)=(["'])(.*?)\2/gi,
    (_match, attr, quote, value) => {
      let cleaned = value;
      for (const origin of PREVIEW_ORIGINS) {
        cleaned = cleaned.replaceAll(`${origin}/`, "/");
        if (cleaned === origin) cleaned = "/";
      }
      return `${attr}=${quote}${cleaned}${quote}`;
    },
  );
}

/**
 * CLI-флаг --core-only: рендерить только ключевые статические маршруты
 * (для сверхбыстрого деплоя за ~1-2 минуты вместо 40 минут).
 */
export function parseCoreOnlyArg(argv) {
  return argv.includes("--core-only") || argv.includes("--core");
}

/** --strict: падать (exit 1), если noindex-guard снял хоть один маршрут
 *  или динамический маршрут сохранился через fallback-шаблон. */
export function parseStrictArg(argv) {
  return argv.includes("--strict");
}

/**
 * CLI-фильтр роутов для флага --only (повторяемый).
 * onlyPaths пуст/не передан → все роуты; иначе — точное совпадение route.path.
 * Нет совпадений → пустой массив (вызывающий код: warn + exit 1).
 */
export function filterRoutes(routes, onlyPaths) {
  if (!onlyPaths || onlyPaths.length === 0) return routes;
  const wanted = new Set(onlyPaths);
  return routes.filter((route) => wanted.has(route.path));
}

/**
 * Собирает значения повторяемого флага --only из process.argv.
 * argv[0]=node, argv[1]=скрипт, дальше -- по парам.
 */
export function parseOnlyArgs(argv) {
  const only = [];
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--only") {
      if (i + 1 >= argv.length || argv[i + 1].startsWith("--")) {
        throw new Error("--only требует путь после флага (например: --only /authors/agata-kristi)");
      }
      only.push(argv[i + 1]);
      i++;
    }
  }
  return only;
}

// для HTTP запросов к localhost не нужен специальный Agent.
// В Node.js 22+ fetch встроен и работает напрямую.

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const DIST = resolve(ROOT, "dist");

// Путь к JSON со slug'ами коллекций (fallback, если API бэкенда недоступен)
const COLLECTION_ROUTES_PATH = resolve(ROOT, "src", "data", "collection-routes.json");

// Путь к JSON со slug'ами опубликованных книг (Фаза 6): обновляется
// backend/scripts/export-book-routes.ts на деплое (deploy-server.sh)
const BOOK_ROUTES_PATH = resolve(ROOT, "src", "data", "book-routes.json");

// Путь к JSON со slug'ами авторов с SEO-описанием: обновляется
// backend/scripts/export-author-routes.ts на деплое (deploy-server.sh)
const AUTHOR_ROUTES_PATH = resolve(ROOT, "src", "data", "author-routes.json");

// Путь к JSON со slug'ами циклов (≥2 published-книг): обновляется
// backend/scripts/export-series-routes.ts на деплое (deploy-server.sh)
const SERIES_ROUTES_PATH = resolve(ROOT, "src", "data", "series-routes.json");

// Путь к JSON с username'ами публичных полок: обновляется
// backend/scripts/export-user-shelf-routes.ts на деплое (deploy-server.sh)
const USER_SHELF_ROUTES_PATH = resolve(ROOT, "src", "data", "user-shelf-routes.json");

// Публичные маршруты для индексации
const ROUTES = [
  { path: "/",           name: "Главная" },
  { path: "/auth",       name: "Вход / Регистрация" },
  { path: "/rankings",   name: "Рейтинг книг" },
  { path: "/search",     name: "Поиск" },
  { path: "/collections", name: "Подборки книг" },
  { path: "/reading-dna", name: "Книжный ДНК" },
  { path: "/community",  name: "Сообщество" },
  { path: "/history",    name: "История" },
  { path: "/what-to-read", name: "Что почитать" },
  { path: "/templates",  name: "Шаблоны" },
  { path: "/blog",       name: "Блог" },
  { path: "/celebrities", name: "Знаменитости" },
  { path: "/authors",    name: "Все авторы" },
  { path: "/series",     name: "Циклы книг" },
  { path: "/forum",      name: "Форум" },
  { path: "/about",      name: "О проекте" },
  { path: "/faq",        name: "Вопросы и ответы" },
  { path: "/pricing",    name: "Тарифы" },
  { path: "/contact",    name: "Контакты" },
  { path: "/privacy",    name: "Политика конфиденциальности" },
  { path: "/terms",      name: "Условия использования" },
  { path: "/copyright",  name: "Для правообладателей" },
];

// URL бэкенда для прокси API-запросов при пререндеринге
const BACKEND_URL = process.env.API_URL || "http://localhost:8080";

/**
 * P7: секрет пререндера — только из окружения. Значение по умолчанию
 * допустимо лишь для локального бэкенда (dev), для любого внешнего —
 * пустая строка, и prerender() упадёт с понятной ошибкой до старта.
 */
export function resolvePrerenderSecret(envSecret, backendUrl) {
  if (envSecret) return envSecret;
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(backendUrl || "")
    ? "bookstrata-prerender-internal"
    : "";
}

const PRERENDER_SECRET = resolvePrerenderSecret(process.env.PRERENDER_SECRET, BACKEND_URL);

/**
 * Проксирует API-запрос из браузера на реальный бэкенд.
 * Собирает тело запроса, отправляет fetch, собирает ответ — и отдаёт целиком.
 */
function proxyApiRequest(req, res) {
  // --- ЗАГЛУШКИ НА УРОВНЕ ПРОКСИ-СЕРВЕРА (до реальных вызовов к бэкенду) ---

  // Авторизация: при пререндере пользователь всегда гость.
  // Возвращаем 200 с пустыми данными, чтобы React НЕ пытался
  // делать refresh token (который ни к чему не приведёт при пререндере).
  // Раньше был 401, что вызывало цикл refresh → handleUnauthorized → retry.
  if (req.url.includes('/api/auth/')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ authenticated: false, user: null }));
    return;
  }

  // Донатеры: не нужны для индексации SEO
  if (req.url.includes('/api/donors')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify([]));
    return;
  }

  // Логи фронтенда: глушим
  if (req.url.includes('/api/log')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{}');
    return;
  }

  // Чат поддержки: не нужен для пререндера SEO
  if (req.url.includes('/api/support/')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ data: null }));
    return;
  }

  // --- ДАЛЕЕ ИДЁТ ОСТАЛЬНАЯ ЛОГИКА ПРОКСИ ---
  let done = false;
  const send = (status, headers, body) => {
    if (done) return;
    done = true;
    // Обязательно указываем Content-Length — без него при keep-alive браузер
    // не узнает, где конец ответа, и fetch() зависнет навсегда.
    if (body && !headers['content-length'] && !headers['transfer-encoding']) {
      headers['content-length'] = Buffer.byteLength(body, 'utf-8');
    }
    res.writeHead(status, headers);
    res.end(body);
  };

  const bodyChunks = [];
  req.on("data", (chunk) => bodyChunks.push(chunk));
  req.on("end", async () => {
    try {
      const body = bodyChunks.length > 0 ? Buffer.concat(bodyChunks) : undefined;
      // Для POST/PUT/PATCH с телом обязательно передаём Content-Type.
      // Если клиент не указал — ставим application/json (типичный случай для API).
      const hasBody = ['POST', 'PUT', 'PATCH'].includes(req.method) && bodyChunks.length > 0;
      const contentType = req.headers["content-type"]
        || (hasBody ? "application/json" : "");
      const headers = {
        "content-type": contentType,
        accept: req.headers["accept"] || "application/json",
        "user-agent": req.headers["user-agent"] || "prerender",
        "x-prerender-secret": PRERENDER_SECRET,
      };

      // Пытаемся сначала https, при ошибке — http (fallback для самоподписанных сертификатов)
      const tryFetch = async (url) => {
        console.log('[PRERENDER API]', url);
        const apiRes = await fetch(url, { method: req.method, headers, body });
        console.log('[PRERENDER API RESPONSE]', apiRes.status, apiRes.headers.get('content-type'), apiRes.headers.get('content-length'));
        const responseHeaders = {};
        for (const [key, value] of apiRes.headers.entries()) {
          // Content-Length НЕ удаляем — иначе при keep-alive браузер не узнает,
          // где конец ответа, и fetch() никогда не завершится.
          if (!["content-encoding", "transfer-encoding", "connection"].includes(key)) {
            responseHeaders[key] = value;
          }
        }
        const text = await apiRes.text();
        console.log('[PRERENDER API BODY]', text.slice(0, 500));
        log(`  Proxy: ${req.method} ${req.url} → ${apiRes.status} (${(apiRes.headers.get("content-type") || "no type").split(";")[0]}, ${text.length}B)`);
        send(apiRes.status, responseHeaders, text);
      };

      const apiUrl = `${BACKEND_URL}${req.url}`;
      // Если BACKEND_URL начинается с https://localhost — сразу пробуем http
      if (BACKEND_URL.startsWith('https://localhost')) {
        const httpUrl = apiUrl.replace('https://', 'http://');
        try {
          await tryFetch(httpUrl);
        } catch {
          // если http не сработал — пробуем https (на случай если он всё же настроен)
          await tryFetch(apiUrl);
        }
      } else {
        await tryFetch(apiUrl);
      }
    } catch (err) {
      log(`⚠️  Proxy error for ${req.url}: ${err?.message || err}`);
      // ВАЖНО: не отдаём 200 text/html (index.html) — иначе api-client.ts
      // увидит 200 + text/html и попытается рекурсивно перезапросить
      // финальный путь, что приводит к петле/мусору. Отдаём явный 502 JSON.
      send(502, { "Content-Type": "application/json" }, JSON.stringify({
        error: { code: "proxy_error", message: "Backend unavailable" },
      }));
    }
  });
  req.on("error", () => send(502, {}, "Backend unavailable"));
  req.on("close", () => { done = true; });
}

/**
 * Пытается получить список публичных тир-листов с бэкенда.
 * Если бэкенд доступен — добавляет их URL в ROUTES для prerender'а.
 */
async function addPublicTierListRoutes() {
  try {
    log(`📡 Fetching public tier lists from ${BACKEND_URL}/api/tier-lists/public…`);
    let page = 1;
    const pageSize = 100;
    let totalAdded = 0;
    let totalPages = 1;
    while (page <= totalPages) {
      const res = await fetch(`${BACKEND_URL}/api/tier-lists/public?pageSize=${pageSize}&page=${page}&sortBy=likes`, {
        headers: { "x-prerender-secret": PRERENDER_SECRET },
      });
      if (!res.ok) {
        log(`⚠️  API responded with ${res.status}, skipping tier-list prerender`);
        return;
      }
      const body = await res.json();
      const items = body.data || [];
      totalPages = body.meta?.totalPages || 1;
      if (items.length === 0 && page === 1) {
        log("⚠️  No public tier lists found, skipping");
        return;
      }
      for (const item of items) {
        const slug = item.slug;
        if (!slug) {
          log(`  ⚠️  Tier list "${item.title}" has no slug, skipping`);
          continue;
        }
        const placedCount = item.placedBooksCount ?? item.booksCount ?? 0;
        const isSeoEligible =
          item.seoIndexable !== undefined
            ? item.seoIndexable
            : placedCount >= 5;
        if (!isSeoEligible) {
          log(`  ⏭️  Tier list "${item.title}" failed SEO filter (placed=${placedCount}), skipping prerender (noindex)`);
          continue;
        }
        const path = `/tier-lists/${slug}`;
        // authorName сохраняем отдельно — используется в SEO-fallback ниже
        ROUTES.push({ path, name: `Тир-лист: ${item.title}`, authorName: item.authorName });
        log(`  → ${path} (${item.title})`);
        totalAdded++;
      }
      page++;
    }
    log(`✅ Added ${totalAdded} tier lists to prerender`);
    backendAvailable = true;
  } catch (err) {
    log(`⚠️  Cannot reach backend (${BACKEND_URL}): ${err.message}`);
    log("⚠️  Tier-list prerender skipped (will work on server during deploy)");
  }
}

/**
 * Категории для страниц /topics/.
 * Читается из src/data/category-ids.json — единый источник правды.
 */
const CATEGORY_IDS_PATH = resolve(__dirname, "..", "src", "data", "category-ids.json");
const TOPIC_CATEGORIES = JSON.parse(readFileSync(CATEGORY_IDS_PATH, "utf-8"));

export function selectTopicRoutes(stats, categories) {
  if (!Array.isArray(stats) || !Array.isArray(categories)) return [];
  const labelById = new Map(categories.map((c) => [c.id, c.label]));
  const out = [];
  for (const s of stats) {
    if (!s || typeof s.count !== "number" || s.count <= 0) continue;
    const label = labelById.get(s.categoryId);
    if (!label) continue;
    out.push({ path: `/topics/${s.categoryId}`, name: label });
  }
  return out;
}

const INDEXED_PREFIXES = ["/topics/", "/collections/", "/books/", "/authors/", "/series/", "/celebrities/"];

/** Снапшот недогруженной страницы: маркер data-loading остался в HTML —
 *  данные контекста не успели загрузиться, отдавать такой снимок нельзя
 *  (nginx тогда лучше отдаст живой SPA). */
export function isSkeletonSnapshot(html) {
  return html.includes("data-loading");
}

export function isNoindexGuardHit(path, html) {
  if (!INDEXED_PREFIXES.some((p) => path.startsWith(p))) return false;
  return /<meta[^>]+name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(html)
    || /<meta[^>]+content=["'][^"']*noindex[^"']*["'][^>]+name=["']robots["']/i.test(html);
}

/** Прозрачный GIF 1×1: отдаём вместо настоящих картинок при пререндере (P5) */
export const TRANSPARENT_GIF = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64",
);

/**
 * P5: что делать с ресурсом на пререндере.
 * Картинки НЕ абортим: аборт → RetryableImage ретраит и подставляет
 * placeholder.svg, и в статическом HTML всех страниц оказываются заглушки
 * вместо обложек. GIF 1×1 → onLoad срабатывает, в DOM остаются настоящие
 * src/srcset. Шрифты/медиа — abort (тяжёлые, для снимка не нужны),
 * остальное — fallback к обработчикам API/моков ниже по цепочке.
 */
export function prerenderResourceAction(resourceType) {
  if (resourceType === "image") return "gif";
  if (resourceType === "font" || resourceType === "media") return "abort";
  return "fallback";
}

const TROPE_ROUTES_PATH = resolve(__dirname, "..", "src", "data", "trope-routes.json");
const TROPE_ROUTES = (() => {
  try {
    return JSON.parse(readFileSync(TROPE_ROUTES_PATH, "utf-8"));
  } catch {
    return {};
  }
})();

const MIN_TROPE_BOOKS = 6;

/** Страницы тропов жанра: троп есть в конфиге и у него ≥6 книг в жанре (по slug) */
export function selectTropeRoutes(genreId, tropesById, bookSlugs) {
  if (!tropesById || typeof tropesById !== "object" || !(bookSlugs instanceof Set)) return [];
  const out = [];
  for (const [tropeId, slugs] of Object.entries(tropesById)) {
    if (!Array.isArray(slugs)) continue;
    const matched = slugs.filter((s) => bookSlugs.has(s)).length;
    if (matched >= MIN_TROPE_BOOKS) out.push(`/topics/${genreId}/${tropeId}`);
  }
  return out;
}

async function checkBackend() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${BACKEND_URL}/api/health`, {
      headers: { "x-prerender-secret": PRERENDER_SECRET },
      signal: controller.signal,
    });
    backendAvailable = res.ok;
    log(res.ok
      ? `✅ Backend available (${BACKEND_URL})`
      : `⚠️  Backend health check returned ${res.status} — API-dependent routes skipped`);
  } catch (err) {
    backendAvailable = false;
    log(`⚠️  Backend недоступен (${BACKEND_URL}): ${err.message} — API-зависимые маршруты пропущены`);
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Добавляет страницы категорий в ROUTES для prerender'а.
 * P1: без бэкенда топики НЕ добавляем — иначе каждый хаб сохранится
 * с noindex («подборок нет» при аборте API-запроса). С бэкендом —
 * только категории с опубликованными подборками (count > 0): у пустых
 * noindex выставляется в рантайме, статика не нужна.
 */
async function addTopicRoutes() {
  if (!backendAvailable) {
    topicsUnavailable = true;
    log("⚠️  Пропускаю /topics/*: бэкенд недоступен (иначе хабы сохранятся с noindex)");
    return;
  }
  try {
    const res = await fetch(`${BACKEND_URL}/api/topics`, {
      headers: { "x-prerender-secret": PRERENDER_SECRET },
    });
    if (!res.ok) {
      topicsUnavailable = true;
      log(`⚠️  GET /api/topics ответил ${res.status} — /topics/* пропущены`);
      return;
    }
    const body = await res.json();
    const routes = selectTopicRoutes(body.data, TOPIC_CATEGORIES);
    for (const r of routes) {
      ROUTES.push(r);
      log(`  → ${r.path} (${r.name})`);
    }
    log(`✅ Added ${routes.length} topic pages (только жанры с подборками)`);

    // Страницы тропов: для жанров с конфигом тропов проверяем книги жанра
    // и добавляем тропы с ≥6 книгами (порог — чтобы не плодить тонкие страницы)
    for (const r of routes) {
      const genreId = r.path.split("/").pop();
      const tropesById = TROPE_ROUTES[genreId];
      if (!tropesById) continue;
      try {
        const topicRes = await fetch(`${BACKEND_URL}/api/topics/${genreId}`, {
          headers: { "x-prerender-secret": PRERENDER_SECRET },
        });
        if (!topicRes.ok) continue;
        const topicBody = await topicRes.json();
        const slugs = new Set(
          (topicBody.books ?? []).map((b) => b.slug).filter(Boolean),
        );
        for (const tropePath of selectTropeRoutes(genreId, tropesById, slugs)) {
          ROUTES.push({ path: tropePath, name: `Троп: ${tropePath}` });
          log(`  → ${tropePath}`);
        }
      } catch (err) {
        log(`⚠️  Тропы жанра ${genreId}: ${err.message} — пропущены`);
      }
    }
  } catch (err) {
    topicsUnavailable = true;
    log(`⚠️  Не удалось получить список жанров: ${err.message} — /topics/* пропущены`);
  }
}

/**
 * Пытается получить список опубликованных знаменитостей с бэкенда.
 * Если бэкенд доступен — добавляет их URL в ROUTES для prerender'а.
 */
async function addPublicCelebrityRoutes() {
  try {
    log(`📡 Fetching public celebrities from ${BACKEND_URL}/api/celebrities…`);
    const res = await fetch(`${BACKEND_URL}/api/celebrities?pageSize=100`, {
      headers: { "x-prerender-secret": PRERENDER_SECRET },
    });
    if (!res.ok) {
      log(`⚠️  API responded with ${res.status}, skipping celebrity prerender`);
      return;
    }
    const body = await res.json();
    const items = body.data || [];
    if (items.length === 0) {
      log("⚠️  No published celebrities found, skipping");
      return;
    }
    for (const item of items) {
      const slug = item.slug;
      if (!slug) {
        log(`  ⚠️  Celebrity "${item.name}" has no slug, skipping`);
        continue;
      }
      const path = `/celebrities/${slug}`;
      ROUTES.push({ path, name: `Знаменитость: ${item.name}` });
      log(`  → ${path} (${item.name})`);
    }
    log(`✅ Added ${items.filter(i => i.slug).length} celebrities to prerender`);
    backendAvailable = true;
  } catch (err) {
    log(`⚠️  Cannot reach backend (${BACKEND_URL}): ${err.message}`);
    log("⚠️  Celebrity prerender skipped (will work on server during deploy)");
  }
}

/**
 * Пытается получить список опубликованных коллекций с бэкенда.
 * Если бэкенд доступен — добавляет их URL в ROUTES для prerender'а.
 */
async function addPublicCollectionRoutes() {
  // Сначала пробуем получить список коллекций с бэкенда (через API)
  let items = [];
  let fromApi = false;

  try {
    log(`📡 Fetching public collections from ${BACKEND_URL}/api/collections…`);
    const res = await fetch(`${BACKEND_URL}/api/collections?pageSize=200`, {
      headers: { "x-prerender-secret": PRERENDER_SECRET },
    });
    if (res.ok) {
      const body = await res.json();
      items = body.data || [];
      if (items.length === 0) {
        log("⚠️  No published collections found via API");
      } else {
        log(`✅ API returned ${items.length} collections`);
        fromApi = true;
        backendAvailable = true;
      }
    } else {
      log(`⚠️  API responded with ${res.status}`);
    }
  } catch (err) {
    log(`⚠️  Cannot reach backend for collections (${BACKEND_URL}): ${err.message}`);
  }

  // Если API недоступен — читаем из JSON-файла (должен быть актуален)
  if (!fromApi) {
    log("📂 Falling back to collection-routes.json…");
    try {
      const raw = readFileSync(COLLECTION_ROUTES_PATH, "utf-8");
      items = JSON.parse(raw);
      if (items.length === 0) {
        log("⚠️  collection-routes.json is empty");
        return;
      }
      log(`✅ Loaded ${items.length} collections from ${COLLECTION_ROUTES_PATH}`);
    } catch (jsonErr) {
      log(`⚠️  Cannot read collection-routes.json: ${jsonErr.message}`);
      log("⚠️  Collection prerender skipped entirely");
      return;
    }
  }

  for (const item of items) {
    const slug = item.slug;
    if (!slug) {
      log(`  ⚠️  Collection "${item.title}" has no slug, skipping`);
      continue;
    }
    const path = `/collections/${slug}`;
    ROUTES.push({ path, name: `Подборка: ${item.title}` });
    log(`  → ${path} (${item.title})`);
  }
  log(`✅ Added ${items.filter(i => i.slug).length} collections to prerender`);
}

/**
 * Добавляет страницы книг каталога (/books/:slug) в ROUTES для prerender'а.
 * Список published-книг берётся из src/data/book-routes.json (Фаза 6) —
 * публичного API листинга книг нет, файл обновляется на деплое
 * (backend/scripts/export-book-routes.ts).
 */
async function addPublicBookRoutes() {
  try {
    const raw = readFileSync(BOOK_ROUTES_PATH, "utf-8");
    const items = JSON.parse(raw);
    if (!Array.isArray(items) || items.length === 0) {
      log("⚠️  book-routes.json is empty, skipping");
      return;
    }
    for (const item of items) {
      const slug = item.slug;
      if (!slug) {
        log(`  ⚠️  Book "${item.title}" has no slug, skipping`);
        continue;
      }
      const path = `/books/${slug}`;
      ROUTES.push({ path, name: `Книга: ${item.title}` });
      log(`  → ${path} (${item.title})`);
    }
    log(`✅ Added ${items.filter(i => i.slug).length} books to prerender`);
  } catch (err) {
    log(`⚠️  Cannot read book-routes.json: ${err.message}`);
    log("⚠️  Book prerender skipped (run backend/scripts/export-book-routes.ts)");
  }
}

/**
 * Добавляет страницы авторов (/authors/:slug) в ROUTES для prerender'а.
 * Список авторов со slug берётся из src/data/author-routes.json —
 * публичного API листинга авторов нет, файл обновляется на деплое
 * (backend/scripts/export-author-routes.ts).
 */
async function addPublicAuthorRoutes() {
  try {
    const raw = readFileSync(AUTHOR_ROUTES_PATH, "utf-8");
    const items = JSON.parse(raw);
    if (!Array.isArray(items) || items.length === 0) {
      log("⚠️  author-routes.json is empty, skipping");
      return;
    }
    for (const item of items) {
      const slug = item.slug;
      if (!slug) {
        log(`  ⚠️  Author "${item.name}" has no slug, skipping`);
        continue;
      }
      const path = `/authors/${slug}`;
      ROUTES.push({ path, name: `Автор: ${item.name}` });
      log(`  → ${path} (${item.name})`);
    }
    log(`✅ Added ${items.filter(i => i.slug).length} authors to prerender`);
  } catch (err) {
    log(`⚠️  Cannot read author-routes.json: ${err.message}`);
    log("⚠️  Author prerender skipped (run backend/scripts/export-author-routes.ts)");
  }
}

/**
 * Добавляет страницы циклов (/series/:slug) в ROUTES для prerender'а.
 * Список циклов (≥2 published-книг) берётся из src/data/series-routes.json.
 */
async function addPublicSeriesRoutes() {
  try {
    const raw = readFileSync(SERIES_ROUTES_PATH, "utf-8");
    const items = JSON.parse(raw);
    if (!Array.isArray(items) || items.length === 0) {
      log("⚠️  series-routes.json is empty, skipping");
      return;
    }
    for (const item of items) {
      const slug = item.slug;
      if (!slug) {
        log(`  ⚠️  Series "${item.name}" has no slug, skipping`);
        continue;
      }
      const path = `/series/${slug}`;
      ROUTES.push({ path, name: `Цикл: ${item.name}` });
      log(`  → ${path} (${item.name})`);
    }
    log(`✅ Added ${items.filter(i => i.slug).length} series to prerender`);
  } catch (err) {
    log(`⚠️  Cannot read series-routes.json: ${err.message}`);
    log("⚠️  Series prerender skipped (run backend/scripts/export-series-routes.ts)");
  }
}

/**
 * Удаляет устаревшие пререндеры закрытых полок: dist/users/<username>/shelf,
 * если username нет в актуальном списке публичных полок.
 *
 * Без этого «закрыл полку» не убирает уже отрендеренную страницу — боты
 * продолжают получать публичный снимок с книгами и OG-метой до полного
 * пересоздания dist при деплое.
 *
 * Экспортируется для тестов. Возвращает список удалённых username.
 */
export function pruneStaleUserShelfPages(usersDir, allowedUsernames) {
  if (!allowedUsernames || !existsSync(usersDir)) return [];
  const removed = [];
  for (const entry of readdirSync(usersDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || allowedUsernames.has(entry.name)) continue;
    const userDir = resolve(usersDir, entry.name);
    const shelfDir = resolve(userDir, "shelf");
    if (!existsSync(shelfDir)) continue;
    rmSync(shelfDir, { recursive: true, force: true });
    // Пустую папку пользователя тоже убираем — иначе мусор копится
    try {
      if (readdirSync(userDir).length === 0) rmdirSync(userDir);
    } catch {
      // не критично: папка может быть занята/уже удалена
    }
    removed.push(entry.name);
  }
  return removed;
}

/**
 * Добавляет публичные полки пользователей (/users/:username/shelf) в ROUTES
 * для prerender'а. Список — из src/data/user-shelf-routes.json (только
 * открытые полки с книгами): без пререндера мессенджеры видят общий
 * SPA-каркас без OG-тегов полки.
 */
async function addPublicUserShelfRoutes() {
  let items;
  try {
    const raw = readFileSync(USER_SHELF_ROUTES_PATH, "utf-8");
    items = JSON.parse(raw);
  } catch (err) {
    log(`⚠️  Cannot read user-shelf-routes.json: ${err.message}`);
    log("⚠️  User shelf prerender skipped (run backend/scripts/export-user-shelf-routes.ts)");
    return;
  }
  if (!Array.isArray(items)) {
    log("⚠️  user-shelf-routes.json is not an array, skipping");
    return;
  }

  // Чистим пререндеры полок, которые перестали быть публичными
  const usernames = new Set(
    items.map((item) => item?.username).filter(Boolean),
  );
  try {
    const removed = pruneStaleUserShelfPages(
      resolve(DIST, "users"),
      usernames,
    );
    for (const username of removed) {
      log(`  🗑  Закрытая полка убрана из prerender'а: /users/${username}/shelf`);
    }
    if (removed.length > 0) {
      log(`🧹 Очищено устаревших страниц полок: ${removed.length}`);
    }
  } catch (err) {
    log(`⚠️  Не удалось очистить устаревшие полки: ${err.message}`);
  }

  if (items.length === 0) {
    log("⚠️  user-shelf-routes.json is empty, skipping");
    return;
  }
  for (const item of items) {
    const username = item.username;
    if (!username) {
      log(`  ⚠️  User shelf without username, skipping`);
      continue;
    }
    const path = `/users/${username}/shelf`;
    ROUTES.push({ path, name: `Полка пользователя: ${username}` });
    log(`  → ${path}`);
  }
  log(`✅ Added ${items.filter(i => i.username).length} user shelves to prerender`);
}

/**
 * Добавляет страницы статей блога (/blog/:slug) в ROUTES для prerender'а.
 * Slug'и берутся из .md-файлов в src/content/articles/ — единый источник.
 */
async function addBlogArticleRoutes() {
  const articlesDir = resolve(ROOT, "src", "content", "articles");
  try {
    const files = readdirSync(articlesDir).filter((f) => f.endsWith(".md"));
    if (files.length === 0) {
      log("⚠️  No blog articles found, skipping");
      return;
    }
    for (const file of files) {
      const slug = file.replace(/\.md$/, "");
      const path = `/blog/${slug}`;
      ROUTES.push({ path, name: `Статья: ${slug}` });
      log(`  → ${path}`);
    }
    log(`✅ Added ${files.length} blog articles to prerender`);
  } catch (err) {
    log(`⚠️  Cannot read blog articles directory: ${err.message}`);
  }
}

/**
 * Добавляет страницы новостей (/news/:id) в ROUTES для prerender'а.
 * Список берётся с бэкенда (только опубликованные).
 */
async function addNewsRoutes() {
  try {
    log(`📡 Fetching news from ${BACKEND_URL}/api/news…`);
    const res = await fetch(`${BACKEND_URL}/api/news?limit=200`, {
      headers: { "x-prerender-secret": PRERENDER_SECRET },
    });
    if (!res.ok) {
      log(`⚠️  API responded with ${res.status}, skipping news prerender`);
      return;
    }
    const body = await res.json();
    const items = body.data || [];
    if (items.length === 0) {
      log("⚠️  No published news found, skipping");
      return;
    }
    for (const item of items) {
      const id = item.id;
      if (!id) continue;
      const path = `/news/${id}`;
      ROUTES.push({ path, name: `Новость: ${item.title || id}` });
      log(`  → ${path}`);
    }
    log(`✅ Added ${items.filter(i => i.id).length} news to prerender`);
    backendAvailable = true;
  } catch (err) {
    log(`⚠️  Cannot reach backend for news (${BACKEND_URL}): ${err.message}`);
  }
}

const PORT = 4173;
const HOST = '127.0.0.1';
const BASE = `http://${HOST}:${PORT}`;

function log(msg) {
  console.log(`[prerender] ${msg}`);
}

/**
 * Очищает дублирующиеся теги в &lt;head&gt;: title, canonical и meta с одинаковым name/property.
 * Оставляет последнее вхождение каждого (Helmet/SEOHead добавляет их последними).
 * Вызывается на полном HTML после page.content().
 */
function deduplicateHeadTags(html) {
  const headMatch = html.match(/<head>([\s\S]*?)<\/head>/i);
  if (!headMatch) return html;

  const headContent = headMatch[1];
  const seen = new Set();
  const resultTags = [];
  const tagRegex = /<(\w+)(?:[^>]*\/>|[^>]*>[\s\S]*?<\/\1>)|<(\w+)(?:[^>]*)>/gi;
  let tagMatch;

  while ((tagMatch = tagRegex.exec(headContent)) !== null) {
    const fullTag = tagMatch[0];

    // Определяем тип тега и ключ для дедупликации
    let key = null;

    // <title>...</title>
    const titleMatch = fullTag.match(/^<title/i);
    if (titleMatch) {
      key = 'title';
    }

    // <link rel="canonical" ...>
    const canonicalMatch = fullTag.match(/^<link\s[^>]*rel="canonical"/i);
    if (canonicalMatch) {
      key = 'canonical';
    }

    // <meta name="..." ...>
    const metaNameMatch = fullTag.match(/^<meta\s[^>]*name="([^"]+)"/i);
    if (metaNameMatch) {
      key = `meta:${metaNameMatch[1].toLowerCase()}`;
    }

    // <meta property="..." ...>
    const metaPropMatch = fullTag.match(/^<meta\s[^>]*property="([^"]+)"/i);
    if (metaPropMatch) {
      key = `meta:${metaPropMatch[1].toLowerCase()}`;
    }

    if (key && seen.has(key)) {
      // Удаляем предыдущее вхождение — оставляем последнее (Helmet/SEOHead)
      const idx = resultTags.findIndex(t => {
        if (key === 'title') return /^<title/i.test(t);
        if (key === 'canonical') return /^<link\s[^>]*rel="canonical"/i.test(t);
        if (key.startsWith('meta:')) {
          const metaKey = key.slice(5);
          const nameMatch = t.match(/^<meta\s[^>]*name="([^"]+)"/i);
          if (nameMatch && nameMatch[1].toLowerCase() === metaKey) return true;
          const propMatch = t.match(/^<meta\s[^>]*property="([^"]+)"/i);
          if (propMatch && propMatch[1].toLowerCase() === metaKey) return true;
        }
        return false;
      });
      if (idx !== -1) {
        resultTags.splice(idx, 1);
      }
    }
    if (key) seen.add(key);
    resultTags.push(fullTag);
  }

  return html.replace(headContent, resultTags.join('\n    '));
}

/** Будет установлен в true, если бэкенд доступен во время сборки */
let backendAvailable = false;

/** Маршруты, снятые noindex-guard'ом за прогон (для итогового отчёта) */
const noindexGuardHits = [];

/** Динамические маршруты, сохранившиеся через fallback-шаблон (для --strict) */
const fallbackDynamicHits = [];

/** Маршруты, снятые skeleton-guard'ом (недогруженный снапшот) */
const skeletonGuardHits = [];

/**
 * /api/topics был недоступен при сборе маршрутов: топики молча пропущены.
 * Раньше деплой это не замечал (раздел просто не пререндерился); теперь
 * в --strict это фейл, как guard-хиты. В обычном режиме — только warn.
 */
let topicsUnavailable = false;

/** Падает ли --strict-прогон при данных итогах (чистая функция — для тестов). */
export function strictPrerenderFailed({
  noindexGuardHits: noindex = [],
  fallbackDynamicHits: fallback = [],
  skeletonGuardHits: skeleton = [],
  topicsUnavailable: topicsDown = false,
} = {}) {
  return (
    noindex.length > 0 ||
    fallback.length > 0 ||
    skeleton.length > 0 ||
    topicsDown === true
  );
}

/**
 * Кэш успешных GET-ответов API во время всего прогона пререндера.
 * Позволяет выполнять одинаковые запросы (например, /api/authors?sort=popular&limit=7
 * на каждой странице автора) ровно 1 раз, отдавая их из памяти и снижая нагрузку на БД.
 */
const apiGetCache = new Map();

/** Количество параллельно обрабатываемых страниц */
const CONCURRENCY = 4;

/** Таймаут ожидания загрузки контента на странице (статичные маршруты) */
const PAGE_TIMEOUT = 5_000;

/** Таймаут для динамических страниц (тир-листы, коллекции) */
const PAGE_TIMEOUT_DYNAMIC = 8_000;

/**
 * Дефолтные заголовки из SPA-заготовки (index.html) и SEOHead fallback.
 * Пока title один из них — данные страницы ещё не загрузились.
 */
const DEFAULT_TITLES = [
  'BookStrata — интерактивный рейтинг книг, твоё книжное пространство | BookStrata',
  'Интерактивный рейтинг книг — топ лучших книг и что почитать | BookStrata',
  'Главная | BookStrata',
];

/**
 * Проверяет, загрузился ли реальный контент на странице.
 *
 * Приоритеты (по надёжности):
 * 1. canonical-ссылка содержит специфичный путь (не корень сайта) —
 *    значит SEOHead отработал с данными из API
 * 2. Fallback: в #root > 2000 символов, нет скелетонов и "Загрузка..."
 * 3. title не равен дефолтному — значит React обновил его через SEOHead
 */
async function pageHasContent(page, routePath) {
  const diag = await page.evaluate((defaultTitles) => {
    const canonical = document.querySelector('link[rel="canonical"]');
    const canonicalHref = canonical?.getAttribute('href') || null;

    const root = document.getElementById("root");
    const rootHtml = root?.innerHTML || '';
    const rootText = root?.innerText || '';
    const rootLen = rootHtml.length;

    const title = document.title || '';

    // Готовность — только по явному маркеру загрузки данных на контейнерах
    // скелетонов/спиннеров страниц (data-loading). Поиск по тексту и по
    // классам (animate-pulse/data-decoration-pulse) убран: декоративные
    // пульсации футера и бейджей давали ложные «не загрузилось».
    const hasLoading = !!root.querySelector("[data-loading]");

    // Title считается валидным, если он не дефолтный и содержит больше 5 символов
    const isTitleValid = title && !defaultTitles.includes(title) && title.length > 5;

    // Canonical считается установленным, если href не null и не корень сайта
    const isCanonicalValid = canonicalHref !== null
      && canonicalHref !== 'https://bookstrata.ru'
      && canonicalHref !== 'https://bookstrata.ru/';

    return {
      rootLen,
      rootPreview: rootText.slice(0, 300),
      hasLoading,
      isTitleValid,
      canonicalHref,
      isCanonicalValid,
      title,
    };
  }, DEFAULT_TITLES);

  // Логируем раз в 2 секунды (каждый 4-й check при интервале 500ms)
  if (!pageHasContent._counter) pageHasContent._counter = 0;
  pageHasContent._counter++;
  if (pageHasContent._counter % 4 === 1) {
    log(`  🔍 Content check [${routePath}]: len=${diag.rootLen}, loading=${diag.hasLoading}, canonical="${diag.canonicalHref?.slice(0, 60)}", title="${diag.title?.slice(0, 60)}"`);
    if (diag.rootPreview) {
      log(`  🔍  root preview: ${diag.rootPreview.slice(0, 200).replace(/\n/g, ' ')}`);
    }
  }

  // Страница считается готовой, когда:
  //
  // 1. (БАЛАНС) В #root > 3KB контента, нет скелетонов И хотя бы один
  //    SEO-тег (title ИЛИ canonical) уже установлен Helmet/SEOHead.
  //    Content-детекция без SEO-тегов была слишком быстрой — коллекции
  //    сохранялись с пустыми title/canonical, потому что useEffect
  //    SEOHead не успевал отработать до момента проверки.
  //    Добавляем hasMinSeo — ждём 100-300ms, пока Helmet смонтируется,
  //    но не 30 секунд как раньше.
  //
  // 2. canonical и title оба валидны, нет скелетонов — полная SEO-готовность.
  //    Важно для страниц с малым контентом, где Helmet успел раньше.
  // Если страница уже содержит огромный объём контента (>15KB), валидный заголовок
  // и канонический URL, и нет маркера загрузки — она гарантированно загружена
  // (даже если какой-то второстепенный декоративный элемент пульсирует).
  if (diag.rootLen > 15000 && diag.isTitleValid && diag.isCanonicalValid && !diag.hasLoading) {
    return true;
  }

  const noSkeletons = !diag.hasLoading;
  const hasMinSeo = diag.isTitleValid || diag.isCanonicalValid;

  if (noSkeletons && diag.rootLen > 3000 && hasMinSeo) {
    return true;
  }

  if (noSkeletons && diag.isTitleValid && diag.isCanonicalValid) {
    return true;
  }

  return false;
}

/**
 * Ждёт, пока на странице появится реальный контент.
 * Проверяет каждые 500 мс, максимум timeout мс.
 */
async function waitForContent(page, timeout = PAGE_TIMEOUT, routePath = '') {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await pageHasContent(page, routePath)) return true;
    await page.waitForTimeout(500);
  }
  return false;
}

/**
 * Ждёт, пока document.title изменится с дефолтного на кастомный (от SEOHead).
 * Это нужно, потому что SEOHead устанавливает title через useEffect,
 * который отрабатывает после того, как Helmet обновит canonical/head.
 */
async function waitForTitle(page, timeout = 1500) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const title = await page.title();
    // Ждём, пока title станет содержательным:
    // не пустой и не из DEFAULT_TITLES (у страниц книг нет | BookStrata из-за hideSiteName)
    if (title && title !== '' && !DEFAULT_TITLES.includes(title)) return true;
    await page.waitForTimeout(100);
  }
  return false;
}

/**
 * Обрабатывает один маршрут: открывает страницу, ждёт контент,
 * при необходимости внедряет fallback, сохраняет HTML.
 */
async function processRoute(browser, route) {
  const url = `${BASE}${route.path}`;
  const isTierList = route.path.startsWith("/tier-lists/");
  const isCollection = route.path.startsWith("/collections/");
  const isCelebrity = route.path.startsWith("/celebrities/");
  const isTopic = route.path.startsWith("/topics/");
  const isNews = route.path.startsWith("/news/");
  const isSeries = route.path.startsWith("/series/");
  const isRankings = route.path.startsWith("/rankings");

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    // Не используем бота — Chromium как обычный пользователь
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  });
  const page = await context.newPage();

  try {
    // Устанавливаем флаг пререндера — фронт не будет слать ошибки в Sentry
    // и может отключить несущественные при пререндере запросы
    await page.addInitScript(() => {
      window.__PRERENDER__ = true;
      // P6: init-скрипт выполняется в каждом новом документе ДО скриптов
      // страницы. Раньше обработчик вешали через page.evaluate до goto —
      // он ставился на about:blank и терялся при навигации.
      window.addEventListener('unhandledrejection', (event) => {
        console.error('UNHANDLED PROMISE REJECTION:', event.reason?.message || event.reason);
      });
    });

    // ── Playwright API-прокси с правильным приоритетом маршрутов ──
    //
    // Playwright применяет маршруты в порядке, ОБРАТНОМ регистрации
    // (последний зарегистрированный → первый отработавший).
    //
    // Чтобы специфичные маршруты (auth, log, donors) перехватывали
    // запросы ДО общего прокси на бэкенд, регистрируем wildcard
    // **/api/** ПЕРВЫМ (низкий приоритет), а точечные — ПОСЛЕ.
    //
    // ⚠️ Порядок регистрации критичен! Сначала wildcard, потом специфичные.

    // ── 1. Wildcard «**/api/**» регистрируется ПЕРВЫМ (низкий приоритет) ──
    if (backendAvailable) {
      await page.route("**/api/**", async (route) => {
        const req = route.request();
        const targetUrl = req.url().replace(BASE, BACKEND_URL);

        // Идентичные GET-запросы отдаём из кэша в памяти
        if (req.method() === "GET" && apiGetCache.has(targetUrl)) {
          await route.fulfill(apiGetCache.get(targetUrl));
          return;
        }

        try {
          const headers = {};
          for (const [key, value] of Object.entries(req.headers())) {
            if (!['host', 'connection', 'content-length', 'transfer-encoding'].includes(key.toLowerCase())) {
              headers[key] = value;
            }
          }
          headers['x-prerender-secret'] = PRERENDER_SECRET;

          const response = await fetch(targetUrl, {
            method: req.method(),
            headers,
            body: ['POST', 'PUT', 'PATCH'].includes(req.method()) ? req.postDataBuffer() : undefined,
          });

          const body = await response.text();
          const responseHeaders = {};
          for (const [key, value] of response.headers.entries()) {
            if (!['content-encoding', 'transfer-encoding', 'connection', 'content-length'].includes(key)) {
              responseHeaders[key] = value;
            }
          }
          responseHeaders['content-length'] = String(Buffer.byteLength(body, 'utf-8'));

          const payload = {
            status: response.status,
            headers: responseHeaders,
            body,
          };

          // Кэшируем только успешные GET-ответы
          if (req.method() === "GET" && response.ok) {
            apiGetCache.set(targetUrl, payload);
          }

          await route.fulfill(payload);
        } catch (err) {
          log(`  ⚠️ API proxy error for ${req.url()}: ${err.message}`);
          await route.fulfill({ status: 502, contentType: 'text/plain', body: 'Backend unavailable' });
        }
      });
    } else {
      await page.route("**/api/**", (route) => route.abort());
    }

    // ── 2. Специфичные маршруты регистрируются ПОТОМ (высокий приоритет) ──
    const mockUnauthed = { status: 200, contentType: "application/json" };
    await page.route("**/api/log", (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: "{}",
    }));

    // Эндпоинты, которым нужна авторизация — на пререндере сразу мокаем
    await page.route("**/api/tier-lists/liked", (route) => route.fulfill({
      ...mockUnauthed,
      body: JSON.stringify({ likedIds: [] }),
    }));
    await page.route("**/api/tier-lists/*/taste-match", (route) => route.fulfill({
      ...mockUnauthed,
      body: JSON.stringify({ matchPercent: 0, commonBooks: 0, details: [] }),
    }));
    await page.route("**/api/ai/librarian/status", (route) => route.fulfill({
      ...mockUnauthed,
      body: JSON.stringify({ available: false }),
    }));

    // Авторизация: возвращаем 200 с пустым пользователем, чтобы React
    // НЕ пытался делать refresh token (это вызывало цикл 401→refresh→cleanup).
    // Раньше был 401 — каждый запрос триггерил auth-флоу и тратил секунды.
    await page.route("**/api/auth/**", (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ authenticated: false, user: null }),
    }));

    // Некритичные для SEO запросы: список донатеров в футере
    await page.route("**/api/donors**", (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    }));

    // Список коллекций в сайдбаре — не нужен для SEO отдельных страниц.
    // На главной странице (/), хабе (/collections) и сообществе (/community) данные нужны — мок там не ставим.
    if (route.path !== "/" && route.path !== "/collections" && route.path !== "/community") {
      await page.route("**/api/collections", (route) => route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([]),
      }));
    }

    // Блокируем внешние запросы, не нужные при пререндере
    await page.route("**/sitemap.xml", (route) => route.abort());
    await page.route("**/sentry.io/**", (route) => route.abort());

    // P5: медиа не абортим по расширению (ломало RetryableImage → placeholder
    // в статике и обходило прокси-картинки без расширения). Регистрируем
    // ПОСЛЕДНИМ — Playwright зовёт обработчики в обратном порядке, этот сработает
    // первым; не-картинки уходят через route.fallback() к API-прокси и мокам выше.
    await page.route("**/*", async (route) => {
      const action = prerenderResourceAction(route.request().resourceType());
      if (action === "gif") {
        await route.fulfill({ status: 200, contentType: "image/gif", body: TRANSPARENT_GIF });
      } else if (action === "abort") {
        await route.abort();
      } else {
        await route.fallback();
      }
    });

    // Логи браузера для диагностики (фильтруем шум от намеренно отменённых медиа)
    page.on("console", (msg) => {
      const text = msg.text();
      if (text.includes("net::ERR_FAILED") || text.includes("Failed to load resource")) return;
      log(`  🖥️ [${msg.type()}] ${text}`);
    });
    // Перехватываем консольные ошибки (не даём им упасть в reject)
    page.on("pageerror", (err) => {
      log(`  ⚠️  JS error on ${route.path}: ${err.message}`);
      log(`  ⚠️  Stack: ${err.stack?.split('\n').slice(0, 6).join(' → ')}`);
    });

    // Трекинг запросов для диагностики: запросы, которые начались, но не завершились
    const pendingApiRequests = new Map();

    page.on("request", (req) => {
      try {
        if (req.url().includes('/api/') && !req.url().includes('/api/log')) {
          pendingApiRequests.set(req.url(), { method: req.method(), start: Date.now() });
        }
      } catch {
        // Игнорируем — страница/контекст могли быть уже закрыты
      }
    });
    page.on("requestfinished", (req) => {
      (async () => {
        try {
          if (req.url().includes('/api/') && !req.url().includes('/api/log')) {
            pendingApiRequests.delete(req.url());
            let resp;
            try { resp = await req.response(); } catch { resp = null; }
            const status = resp ? resp.status() : 'no-resp';
            // Успешные ответы в лог не пишем: на полном прогоне их ~450k строк,
            // это ~90% объёма лога. Оставляем только аномалии (не-200, без ответа).
            if (!resp || status !== 200) {
              log(`  🌐 Response: ${req.method()} ${req.url()} → ${status}`);
            }
            if (!resp) {
              log(`  ⚠️  Response object is null — request was likely aborted or failed silently`);
            }
          }
        } catch {
          // Игнорируем — страница/контекст могли быть уже закрыты
        }
      })().catch(() => {});
    });
    page.on("requestfailed", (req) => {
      try {
        if (req.url().includes('/api/')) {
          pendingApiRequests.delete(req.url());
          log(`  🌐 FAILED: ${req.method()} ${req.url()} → ${req.failure()?.errorText || 'unknown'}`);
        }
      } catch {
        // Игнорируем — страница/контекст могли быть уже закрыты
      }
    });

    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 });

    // ── Ждём реальный контент (проверка каждые 500 мс) ──
    // Для динамических страниц (тир-листы, коллекции) даём больше времени
    const contentTimeout = (isTierList || isCollection || isCelebrity || isTopic || isNews || isSeries || isRankings || route.path === "/series") ? PAGE_TIMEOUT_DYNAMIC : PAGE_TIMEOUT;
    const contentLoaded = await waitForContent(page, contentTimeout, route.path);

    // ── Дожидаемся завершения in-flight API-запросов ──
    // pageHasContent() может вернуть true до того, как React Query догрузит
    // данные (например, /api/forum/stats). Если снять HTML в этот момент,
    // в статику попадут фоллбэк-цифры, а бэкенд получит 499 (вкладка закрыта).
    // Ждём, пока pendingApiRequests опустеет, но не дольше 2 секунд.
    if (contentLoaded) {
      const apiDeadline = Date.now() + 2000;
      while (pendingApiRequests.size > 0 && Date.now() < apiDeadline) {
        await page.waitForTimeout(100);
      }
    }

    // ── Дополнительно ждём обновления title (useEffect SEOHead) ──
    // После того как canonical/og-теги обновились (Helmet), нужно дать время
    // на установку document.title через useEffect в SEOHead.
    // Даём всего 1.5 секунды — если title не обновился за это время,
    // он всё равно будет установлен, просто может не попасть в prerender.
    // Ранее тратили 5+3=8 секунд на эту проверку — главная причина долгого пререндера.
    if (contentLoaded && route.path !== '/') {
      await waitForTitle(page, 1500);
    }

    // ── Fallback: если контент не загрузился ──
    let finalTitle = await page.title();

    if (!contentLoaded) {
      log(`  ⚡ Контент не загрузился, диагностика…`);

      // Логируем зависшие API-запросы
      if (pendingApiRequests.size > 0) {
        log(`  ⚠️  Зависшие API-запросы (${pendingApiRequests.size}):`);
        for (const [url, info] of pendingApiRequests) {
          const elapsed = Date.now() - info.start;
          log(`  ⚠️    ${info.method} ${url} (${elapsed}ms)`);
        }
      } else {
        log(`  ✓ Все API-запросы завершились`);
      }

      // Проверяем доступность бэкенда из браузера прямым fetch (таймаут 5с)
      try {
        const fetchTest = await page.evaluate(async () => {
          try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 5000);
            const resp = await fetch('/api/health', { signal: controller.signal });
            clearTimeout(timeoutId);
            if (!resp.ok) return { error: `HTTP ${resp.status}` };
            const text = await resp.text();
            return { ok: true, status: resp.status, body: text.slice(0, 200) };
          } catch (err) {
            return { error: err.message || String(err) };
          }
        });
        log(`  🔬 Direct fetch /api/health: ${JSON.stringify(fetchTest)}`);
      } catch (e) {
        log(`  ⚠️  Fetch test error: ${e.message}`);
      }

      // Ищем в DOM данные из API — коллекции, категории, ошибки
      try {
        const domContent = await page.evaluate(() => {
          const root = document.getElementById('root');
          if (!root) return { error: 'root not found' };
          const html = root.innerHTML;
          
          // Ищем признаки данных из API
          const hasCollectionCard = html.includes('collection-card') || html.includes('CollectionCard');
          const hasCategoryLabel = html.includes('horror') || html.includes('dystopia') || html.includes('romance');
          const hasTitle = html.includes('h1') || html.includes('<h1');
          const hasErrorState = html.includes('не найдена') || html.includes('не загрузилась') || html.includes('ошибка');
          const hasAnimatePulse = html.includes('animate-pulse');
          const textLen = root.innerText.length;
          
          return {
            textLen,
            hasCollectionCard,
            hasCategoryLabel,
            hasTitle,
            hasErrorState,
            hasAnimatePulse,
            // Смотрим первые 500 символов innerText (без лишних пробелов)
            textPreview: root.innerText.slice(0, 300).replace(/\s+/g, ' ').trim(),
          };
        });
        log(`  🔬 DOM content: len=${domContent.textLen}, card=${domContent.hasCollectionCard}, cat=${domContent.hasCategoryLabel}, err=${domContent.hasErrorState}, pulse=${domContent.hasAnimatePulse}`);
        log(`  🔬 DOM preview: ${domContent.textPreview?.slice(0, 200)}`);
      } catch (e) {
        log(`  ⚠️  DOM diagnostic error: ${e.message}`);
      }

      // Проверяем, есть ли в <head> данные от SEOHead
      try {
        const headDiag = await page.evaluate(() => {
          const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href');
          const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute('content');
          const desc = document.querySelector('meta[name="description"]')?.getAttribute('content');
          return { canonical, ogTitle, desc };
        });
        log(`  🔬 Head: canonical="${headDiag.canonical}" og:title="${headDiag.ogTitle}"`);
      } catch (e) {
        log(`  ⚠️  Head diagnostic error: ${e.message}`);
      }

      log(`  ⚡ Генерирую fallback…`);

      let fallbackTitle, fallbackDesc, canonicalPath;
      let fallbackBodyHtml = "";

      if (isTierList) {
        const slug = route.path.replace("/tier-lists/", "");
        // Используем name из ROUTES (там реальное название из API), а не deslugify
        const readableTitle = escapeHtml(route.name.replace("Тир-лист: ", "") || deslugify(slug));
        // Автор в title/description уникализирует тир-листы с одинаковыми названиями
        const authorName = route.authorName && route.authorName !== "Anonymous" ? escapeHtml(route.authorName) : "";
        const authorTitlePart = authorName ? ` от @${authorName}` : "";
        const authorDescPart = authorName ? ` от пользователя ${authorName}` : "";
        fallbackTitle = `Книжный тир-лист — ${readableTitle}${authorTitlePart} | BookStrata`;
        fallbackDesc = `Тир-лист «${readableTitle}»${authorDescPart} — визуальный рейтинг книг, составленный читателем на BookStrata. Оценивайте и сортируйте любимые книги.`;
        canonicalPath = route.path;
        fallbackBodyHtml = `
<article itemscope itemtype="https://schema.org/ItemList">
  <h1 itemprop="name">${readableTitle}</h1>
  <p itemprop="description">${fallbackDesc}</p>
  <p>Тир-лист временно недоступен. Зайдите позже, чтобы увидеть книги в подборке.</p>
  <nav>
    <a href="/">BookStrata — главная</a> |
    <a href="/rankings">Рейтинг книг</a>
  </nav>
</article>`;
      } else if (isCollection) {
        const collectionName = escapeHtml(route.name.replace("Подборка: ", ""));
        fallbackTitle = `${collectionName} — подборка книг | BookStrata`;
        fallbackDesc = `Редакционная подборка книг «${collectionName}» — лучшие книги по жанру, рейтинг и рекомендации читателей на BookStrata.`;
        canonicalPath = route.path;
        fallbackBodyHtml = `
<article itemscope itemtype="https://schema.org/Collection">
  <h1 itemprop="name">${collectionName}</h1>
  <p itemprop="description">${fallbackDesc}</p>
  <p>Книги из подборки временно недоступны. Зайдите позже.</p>
  <nav>
    <a href="/">BookStrata — главная</a> |
    <a href="/rankings">Рейтинг книг</a>
  </nav>
</article>`;
      } else if (isTopic) {
        const categoryName = escapeHtml(route.name || deslugify(route.path.replace("/topics/", "")));
        fallbackTitle = `${categoryName} — подборки книг и рейтинг | BookStrata`;
        fallbackDesc = `Подборки книг в жанре «${categoryName}» — рейтинг читателей, отзывы и рекомендации на BookStrata.`;
        canonicalPath = route.path;
        fallbackBodyHtml = `
<main>
  <h1>${categoryName}</h1>
  <p>${fallbackDesc}</p>
</main>`;
      } else if (isCelebrity) {
        const celebrityName = escapeHtml(route.name.replace("Знаменитость: ", ""));
        fallbackTitle = `${celebrityName} — что читает, любимые книги | BookStrata`;
        fallbackDesc = `Любимые книги ${celebrityName} — подборка книг, которые читает знаменитость. Книжные рекомендации на BookStrata.`;
        canonicalPath = route.path;
        fallbackBodyHtml = `
<article itemscope itemtype="https://schema.org/Person">
  <h1 itemprop="name">${celebrityName}</h1>
  <p itemprop="description">${fallbackDesc}</p>
  <p>Книги знаменитости временно недоступны. Зайдите позже.</p>
  <nav>
    <a href="/">BookStrata — главная</a> |
    <a href="/celebrities">Все знаменитости</a>
  </nav>
</article>`;
      } else if (isSeries) {
        const seriesName = escapeHtml(route.name.replace("Цикл: ", ""));
        fallbackTitle = `${seriesName} — все книги цикла по порядку | BookStrata`;
        fallbackDesc = `В каком порядке читать цикл (серию книг) «${seriesName}»: полный список книг по порядку на BookStrata.`;
        canonicalPath = route.path;
        fallbackBodyHtml = `
<article itemscope itemtype="https://schema.org/BookSeries">
  <h1 itemprop="name">${seriesName}</h1>
  <p itemprop="description">${fallbackDesc}</p>
  <p>Список книг цикла временно недоступен. Зайдите позже.</p>
  <nav>
    <a href="/">BookStrata — главная</a> |
    <a href="/series">Все циклы книг</a> |
    <a href="/rankings">Рейтинг книг</a>
  </nav>
</article>`;
      } else {
        // Статические страницы (главная, контакты, privacy, etc.)
        const pageName = escapeHtml(route.name || "BookStrata");
        fallbackTitle = `${pageName} | BookStrata`;
        fallbackDesc = `BookStrata — интерактивный рейтинг книг. Составляйте визуальные подборки, находите что почитать и делитесь мнением.`;
        canonicalPath = route.path;
        fallbackBodyHtml = `
<main>
  <h1>${pageName}</h1>
  <p>${fallbackDesc}</p>
</main>`;
      }

      const rootReplaced = await page.evaluate(({ t, d, cp, bodyHtml }) => {
        // 0. Сначала решаем, заменяется ли #root (страница фактически пуста)
        const root = document.getElementById("root");
        const replaceRoot = !!root
          && (root.innerHTML.length < 2000
            || (root.innerHTML.length < 5000 && root.innerHTML.includes("animate-pulse")));

        // P3: шаблонные title/meta/canonical ставим ТОЛЬКО если root заменяется.
        // Если контент есть, но проверка готовности не пройдена — настоящие
        // теги страницы не затираем шаблоном.
        if (replaceRoot) {
          // 1. Устанавливаем <title> — и через document.title, и через DOM-элемент
          document.title = t;
          let titleEl = document.querySelector('title');
          if (!titleEl) {
            titleEl = document.createElement('title');
            document.head.appendChild(titleEl);
          }
          titleEl.textContent = t;

          // 2. Мета-теги
          const setMeta = (selector, attr, value) => {
            const el = document.querySelector(selector);
            if (el) el.setAttribute(attr, value);
          };
          setMeta('meta[property="og:title"]', "content", t);
          setMeta('meta[name="description"]', "content", d);
          setMeta('meta[property="og:description"]', "content", d);
          setMeta('meta[name="twitter:description"]', "content", d);
          const canonical = document.querySelector('link[rel="canonical"]');
          if (canonical && cp) {
            canonical.setAttribute("href", `https://bookstrata.ru${cp}`);
          }

          // 3. Заменяем root на статический контент
          root.innerHTML = bodyHtml;
        }

        // 4. Скрипты НЕ удаляем — React должен иметь возможность
        //    гидратироваться и взять управление на себя, если это SPA-страница.
        //    Раньше мы удаляли скрипты, но это ломало сайт при любом fallback.
        return replaceRoot;
      }, { t: fallbackTitle, d: fallbackDesc, cp: canonicalPath, bodyHtml: fallbackBodyHtml });

      if (rootReplaced) {
        finalTitle = fallbackTitle;
        log(`  ⚡ Fallback: "${fallbackTitle}"`);
        const isDynamicRoute =
          isTierList || isCollection || isCelebrity || isTopic || isNews || isSeries ||
          route.path.startsWith("/books/") || route.path.startsWith("/authors/");
        if (isDynamicRoute) fallbackDynamicHits.push(route.path);
      } else {
        finalTitle = await page.title();
        log(`  ⚠️ Содержимое есть, шаблонные SEO-теги не применяем (title: "${finalTitle}")`);
      }
    }

    log(`    title: ${finalTitle}`);

    // Логируем SEO-мета-теги
    const seo = await page.evaluate(() => ({
      title: document.title,
      canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href'),
      ogTitle: document.querySelector('meta[property="og:title"]')?.getAttribute('content'),
      ogDescription: document.querySelector('meta[property="og:description"]')?.getAttribute('content'),
      description: document.querySelector('meta[name="description"]')?.getAttribute('content'),
    }));
    if (seo.canonical !== 'https://bookstrata.ru' && seo.canonical !== 'https://bookstrata.ru/') {
      log(`    canonical: ${seo.canonical}`);
      log(`    og:title:   ${seo.ogTitle}`);
      log(`    og:desc:    ${seo.ogDescription?.slice(0, 80)}…`);
    }

    // Удаляем всплывающие тоасты (sileo), чтобы временные уведомления
    // не попадали в статический HTML для поисковиков
    await page.evaluate(() => {
      document.querySelectorAll('[data-sileo-viewport], [data-sileo-container], .sileo-toast').forEach((el) => el.remove());
    });

    // Получаем полный HTML страницы (с head-мета-тегами)
    let html = await page.content();

    // Очищаем тоасты (sileo), дублирующиеся теги в <head> и служебные
    // modulepreload-ссылки, добавленные Vite во время исполнения страницы.
    html = stripPreviewOrigin(stripFooterStylesheet(stripDynamicModulepreloads(stripToastMarkup(deduplicateHeadTags(html)))));
    // Предзагрузка шрифтов первого экрана для главной и страниц книг.
    html = tuneBookFontPreloads(html, route.path);

    // Не инлайним весь CSS — внешние таблицы кэшируются браузером на год
    // (заголовок Cache-Control: public, immutable). Инлайн всего CSS раздувает
    // HTML до 300+ KB, что ухудшает LCP при холодном старте.
    // Vite-сборка уже оптимизирует CSS: чанки с хэшами, code splitting.

    // Определяем путь для сохранения
    const savePath =
      route.path === "/"
        ? resolve(DIST, "index.html")
        : resolve(DIST, route.path.slice(1), "index.html");

    // Noindex-guard: на ожидаемо индексируемых маршрутах снимок с noindex не
    // сохраняем (иначе временная ошибка API уводит страницу из индекса).
    // Только отчёт — exit-код пока не трогаем (strict включим после baseline).
    if (isNoindexGuardHit(route.path, html)) {
      noindexGuardHits.push(route.path);
      log(`    ❌ noindex-guard: ${route.path} — снимок с noindex не сохранён`);
      return { path: route.path, error: "noindex-guard", saved: false };
    }

    // Skeleton-guard: данные не успели загрузиться (маркер data-loading в HTML) —
    // такой снимок не сохраняем, nginx отдаст живой SPA, а не скелетоны.
    if (isSkeletonSnapshot(html)) {
      skeletonGuardHits.push(route.path);
      log(`    ❌ skeleton-guard: ${route.path} — недогруженный снимок не сохранён`);
      return { path: route.path, error: "skeleton-guard", saved: false };
    }

    mkdirSync(dirname(savePath), { recursive: true });
    writeFileSync(savePath, html, "utf-8");

    log(`    ✅ saved to ${savePath}`);

    return { path: route.path, title: finalTitle, saved: true };
  } catch (err) {
    log(`    ❌ Failed: ${err.message}`);
    return { path: route.path, error: err.message, saved: false };
  } finally {
    await page.close();
    await context.close();
  }
}

async function prerender() {
  if (!PRERENDER_SECRET) {
    throw new Error(
      `PRERENDER_SECRET не задан, а BACKEND_URL (${BACKEND_URL}) не локальный. ` +
      "Задайте уникальный секрет в окружении пререндера (тот же, что на бэкенде).",
    );
  }

  // CLI-флаг --only (повторяемый): рендерим только указанные пути.
  const onlyPaths = parseOnlyArgs(process.argv);
  // CLI-флаг --core-only: рендерим только ключевые разделы сайта без каталогов
  const coreOnly = parseCoreOnlyArg(process.argv);
  const strict = parseStrictArg(process.argv);
  // Проверяем, что dist уже существует (сборка уже выполнена)
  if (!existsSync(DIST)) {
    throw new Error("dist/ not found. Run 'npm run build' first, or run this script via the build command.");
  }

  // Проверяем, что index.html — это файл, а не директория (значит dist — результат vite build)
  const distIndex = resolve(DIST, "index.html");
  if (!existsSync(distIndex) || !statSync(distIndex).isFile()) {
    throw new Error("dist/index.html not found. Run 'npm run build' first.");
  }

  // Сохраняем оригинальный SPA-index.html (Vite build) до того, как prerender
  // заменит index.html на главную страницу. Нужен для nginx: если для SPA-роута
  // нет prerender-файла — отдаём spa-index.html вместо index.html (главной).
  const spaIndex = resolve(DIST, "spa-index.html");
  if (!existsSync(spaIndex)) {
    copyFileSync(distIndex, spaIndex);
    log("💾 Saved original SPA index as spa-index.html");
  }

  log("🚀 Start static server…");

  // MIME-типы для статики
  const MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript",
    ".css": "text/css",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".webp": "image/webp",
    ".json": "application/json",
    ".woff2": "font/woff2",
  };

  let server;
  await new Promise((resolveServer) => {
    server = createServer((req, res) => {
      // Проксируем API-запросы на бэкенд — чтобы React Query мог загрузить данные
      // при пререндеринге страниц (тайтлы, описания, OG-мета).
      if (req.url?.startsWith("/api/")) {
        proxyApiRequest(req, res);
        return;
      }

      let filePath = req.url === "/" ? "/index.html" : req.url.split("?")[0];

      // Пробуем отдать существующий файл
      let diskPath = resolve(DIST, filePath.slice(1));
      if (existsSync(diskPath) && statSync(diskPath).isFile()) {
        const ext = extname(diskPath);
        res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
        res.end(readFileSync(diskPath));
        return;
      }

      // SPA fallback — отдаём spa-index.html (оригинальный Vite-билд без title),
      // а не index.html, который уже мог быть перезаписан пререндером корня (/).
      const fallback = resolve(DIST, "spa-index.html");
      if (existsSync(fallback)) {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(readFileSync(fallback));
        return;
      }

      res.writeHead(404);
      res.end("Not found");
    });

    server.listen(PORT, HOST, () => {
      log(`  Server listening on http://${HOST}:${PORT}`);
      resolveServer();
    });
  });

  const killServer = () => { try { server.close(); } catch {} };

  let browser;
  const results = [];

  try {
    log("🌐 Launch browser…");
    try {
      browser = await chromium.launch({ headless: true });
    } catch (err) {
      log(`⚠️  Cannot launch Chromium: ${err.message}`);
      log("⚠️  Prerender skipped. Run: npx playwright install-deps chromium");
      log("⚠️  The site will still work — SPA fallback is active.");
      // gracefully exit — build succeeded, prerender is optional
      return;
    }

    // Получаем публичные тир-листы, коллекции, знаменитостей, темы,
    // статьи блога и новости для prerender'а (если бэкенд доступен)
    await checkBackend();

    if (coreOnly) {
      log("⚡ Режим --core-only: динамические каталоги книг, авторов и тир-листов пропущены");
    } else {
      await addPublicTierListRoutes();
      await addPublicCelebrityRoutes();
      await addPublicCollectionRoutes();
      await addPublicBookRoutes();
      await addPublicAuthorRoutes();
      await addPublicSeriesRoutes();
      await addPublicUserShelfRoutes();
      await addNewsRoutes();
    }
    await addTopicRoutes();
    await addBlogArticleRoutes();

    // CLI-фильтр --only: применяется после сбора всех роутов.
    // Ни одного совпадения → warn + exit 1 (опечатка ≠ «успех без работы»);
    // return из try → finally закроет браузер и локальный сервер.
    const selectedRoutes = filterRoutes(ROUTES, onlyPaths);
    if (selectedRoutes.length === 0) {
      const detail = onlyPaths.length > 0
        ? `--only: ни один путь не совпал: ${onlyPaths.join(", ")}`
        : "нет маршрутов для пререндера";
      log(`⚠️  Prerender: ${detail} — выход с кодом 1`);
      process.exitCode = 1;
      return;
    }

    // Параллельная обработка страниц (CONCURRENCY за раз)
    for (let i = 0; i < selectedRoutes.length; i += CONCURRENCY) {
      const batch = selectedRoutes.slice(i, i + CONCURRENCY);
      log(`\n📦 Batch ${Math.floor(i / CONCURRENCY) + 1}/${Math.ceil(selectedRoutes.length / CONCURRENCY)} (${batch.length} pages)`);

      const batchResults = await Promise.all(
        batch.map((route) => processRoute(browser, route)),
      );
      results.push(...batchResults);
    }
  } finally {
    if (browser) await browser.close();
    killServer();
  }

  log("");
  log("═══════════════════════════════════");
  log("📊 Prerender results:");
  for (const r of results) {
    const icon = r.saved ? "✅" : "❌";
    log(`  ${icon} ${r.path} ${r.title ? `— "${r.title}"` : ""}`);
  }
  if (noindexGuardHits.length > 0) {
    log(`  🧭 noindex-guard: ${noindexGuardHits.length} маршрутов не сохранено: ${noindexGuardHits.join(", ")}`);
  }
  if (fallbackDynamicHits.length > 0) {
    log(`  🧭 fallback на динамических маршрутах: ${fallbackDynamicHits.length}: ${fallbackDynamicHits.join(", ")}`);
  }
  if (skeletonGuardHits.length > 0) {
    log(`  🧭 skeleton-guard: ${skeletonGuardHits.length} маршрутов не сохранено: ${skeletonGuardHits.join(", ")}`);
  }
  if (topicsUnavailable) {
    log(`  🧭 /api/topics был недоступен — маршруты топиков пропущены`);
  }
  if (
    strict &&
    strictPrerenderFailed({
      noindexGuardHits,
      fallbackDynamicHits,
      skeletonGuardHits,
      topicsUnavailable,
    })
  ) {
    log("❌ --strict: есть noindex-guard/fallback на динамических маршрутах или пропущены топики — exit 1");
    process.exitCode = 1;
  }
  log("═══════════════════════════════════");
}

/*
// Когда коллекции будут готовы — раскомментировать и добавить их маршруты:
// import { getCollectionRoutes } from "./getCollectionRoutes.mjs";
//
// async function addCollectionRoutes(routes) {
//   try {
//     const collectionRoutes = await getCollectionRoutes();
//     routes.push(...collectionRoutes);
//   } catch (err) {
//     console.warn("[prerender] Не удалось загрузить маршруты коллекций:", err.message);
//   }
// }
*/

// Запускаем только при прямом вызове скрипта, не при импорте (тесты)
if (
  process.argv[1] &&
  (process.argv[1] === __dirname + "/prerender.mjs" ||
    process.argv[1].endsWith("/prerender.mjs"))
) {
  prerender().catch((err) => {
    console.error("[prerender] Fatal:", err);
    process.exit(1);
  });
}

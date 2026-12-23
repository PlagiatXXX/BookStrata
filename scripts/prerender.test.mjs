import { describe, expect, it } from "vitest";

// escapeHtml экспортируется из prerender.mjs для тестирования
// (импорт файла не запускает prerender: main() вызывается только напрямую)
import { escapeHtml, filterRoutes, parseOnlyArgs, parseCoreOnlyArg, stripToastMarkup, stripDynamicModulepreloads, tuneBookFontPreloads, stripFooterStylesheet, stripPreviewOrigin, selectTopicRoutes, strictPrerenderFailed } from "./prerender.mjs";

describe("escapeHtml (prerender fallback XSS-гвард)", () => {
  it("экранирует HTML-инъекцию в заголовке тир-листа", () => {
    const malicious = `<img src=x onerror=alert(1)>`;
    expect(escapeHtml(malicious)).toBe(
      "&lt;img src=x onerror=alert(1)&gt;",
    );
  });

  it("экранирует script-тег", () => {
    expect(escapeHtml(`<script>alert("xss")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;",
    );
  });

  it("экранирует кавычки и амперсанд (атрибуты)", () => {
    expect(escapeHtml(`a "b" & 'c'`)).toBe("a &quot;b&quot; &amp; &#39;c&#39;");
  });

  it("не трогает обычный русский текст", () => {
    expect(escapeHtml("Мои любимые книги")).toBe("Мои любимые книги");
  });

  it("null/undefined → пустая строка (не падает на отсутствующих полях)", () => {
    expect(escapeHtml(null)).toBe("");
    expect(escapeHtml(undefined)).toBe("");
  });
});

describe("filterRoutes (CLI --only)", () => {
  const routes = [
    { path: "/", name: "Главная" },
    { path: "/authors/agata-kristi", name: "Агата Кристи" },
    { path: "/books/foo", name: "Foo" },
  ];

  it("без only (undefined) → все роуты", () => {
    expect(filterRoutes(routes, undefined)).toEqual(routes);
  });

  it("пустой массив → все роуты", () => {
    expect(filterRoutes(routes, [])).toEqual(routes);
  });

  it("один путь → только он", () => {
    expect(filterRoutes(routes, ["/books/foo"])).toEqual([
      { path: "/books/foo", name: "Foo" },
    ]);
  });

  it("несколько путей → только они", () => {
    expect(
      filterRoutes(routes, ["/", "/authors/agata-kristi"]).map((r) => r.path),
    ).toEqual(["/", "/authors/agata-kristi"]);
  });

  it("ни одного совпадения → пустой массив", () => {
    expect(filterRoutes(routes, ["/nope"])).toEqual([]);
  });

  it("не мутирует входной массив", () => {
    const copy = JSON.parse(JSON.stringify(routes));
    filterRoutes(routes, ["/"]);
    expect(routes).toEqual(copy);
  });
});

describe("parseOnlyArgs (CLI --only)", () => {
  it("без флага → пустой массив", () => {
    expect(parseOnlyArgs(["node", "prerender.mjs"])).toEqual([]);
  });

  it("один --only", () => {
    expect(
      parseOnlyArgs(["node", "prerender.mjs", "--only", "/authors/x"]),
    ).toEqual(["/authors/x"]);
  });

  it("несколько --only (повторяемый флаг)", () => {
    expect(
      parseOnlyArgs([
        "node",
        "prerender.mjs",
        "--only",
        "/a",
        "--only",
        "/b",
      ]),
    ).toEqual(["/a", "/b"]);
  });

  it("--only без значения → ошибка", () => {
    expect(() => parseOnlyArgs(["node", "prerender.mjs", "--only"])).toThrow(
      "--only",
    );
  });
});

describe("parseCoreOnlyArg (CLI --core-only)", () => {
  it("без флага → false", () => {
    expect(parseCoreOnlyArg(["node", "prerender.mjs"])).toBe(false);
  });

  it("с --core-only → true", () => {
    expect(parseCoreOnlyArg(["node", "prerender.mjs", "--core-only"])).toBe(true);
  });

  it("с алиасом --core → true", () => {
    expect(parseCoreOnlyArg(["node", "prerender.mjs", "--core"])).toBe(true);
  });
});

describe("stripToastMarkup (очистка временных тоастов Sileo)", () => {
  it("удаляет блок data-sileo-viewport из HTML независимо от порядка атрибутов", () => {
    const raw = `<main><h1>Книга</h1></main><section class="viewport-box" data-sileo-viewport="true" data-theme="light"><button data-sileo-toast="true">Ошибка</button></section><footer>Подвал</footer>`;
    expect(stripToastMarkup(raw)).toBe(
      `<main><h1>Книга</h1></main><footer>Подвал</footer>`,
    );
  });

  it("не трогает div с классом sileo-toast (удаляются через DOM-очистку до снимка)", () => {
    const raw = `<main><h1>Книга</h1></main><div class="sileo-toast error"><span>Ошибка 499</span></div><footer>Подвал</footer>`;
    // stripToastMarkup больше не обрабатывает <div> — их удаляет page.evaluate
    // ([data-sileo-viewport], [data-sileo-container], .sileo-toast) до page.content().
    expect(stripToastMarkup(raw)).toBe(raw);
  });

  it("не изменяет HTML без тоастов", () => {
    const clean = `<main><h1>Книга</h1></main><footer>Подвал</footer>`;
    expect(stripToastMarkup(clean)).toBe(clean);
  });

  it("обрабатывает пустую строку или undefined", () => {
    expect(stripToastMarkup("")).toBe("");
    expect(stripToastMarkup(undefined)).toBe("");
  });
});

describe("stripDynamicModulepreloads (лишние preload из снимка DOM)", () => {
  it("удаляет modulepreload, добавленные Vite-preload-хелпером (as=\"script\")", () => {
    const raw = `<head><link rel="modulepreload" crossorigin href="/assets/react-vendor.js"><link rel="modulepreload" as="script" crossorigin="" href="/assets/BookPage.js"><link rel="modulepreload" as="script" crossorigin="" href="/assets/sentry.js"></head>`;
    expect(stripDynamicModulepreloads(raw)).toBe(
      `<head><link rel="modulepreload" crossorigin href="/assets/react-vendor.js"></head>`,
    );
  });

  it("не трогает исходные modulepreload vendor-чанков (без as=\"script\")", () => {
    const raw = `<link rel="modulepreload" crossorigin href="/assets/react-vendor.js">`;
    expect(stripDynamicModulepreloads(raw)).toBe(raw);
  });

  it("не трогает stylesheet и font preload", () => {
    const raw = `<link rel="stylesheet" href="/assets/index.css"><link rel="preload" as="font" type="font/woff2" href="/fonts/manrope-cyrillic.woff2" crossorigin>`;
    expect(stripDynamicModulepreloads(raw)).toBe(raw);
  });

  it("обрабатывает пустую строку или undefined", () => {
    expect(stripDynamicModulepreloads("")).toBe("");
    expect(stripDynamicModulepreloads(undefined)).toBe("");
  });
});

describe("tuneBookFontPreloads (шрифты на страницах книг)", () => {
  const page = `<head><link rel="preload" as="font" type="font/woff2" href="/fonts/space-grotesk-latin.woff2" crossorigin><link rel="stylesheet" href="/fonts.css" integrity="sha384-x"></head><body></body>`;

  it("для /books/* убирает preload space-grotesk и добавляет шрифты Bento-страницы книги", () => {
    const result = tuneBookFontPreloads(page, "/books/otdelenie-d");
    expect(result).not.toContain("space-grotesk-latin.woff2");
    for (const font of [
      "cormorant-garamond-cyrillic",
      "cormorant-garamond-latin",
      "pt-sans-400-cyrillic",
      "pt-sans-400-latin",
    ]) {
      expect(result).toContain(`href="/fonts/${font}.woff2"`);
      expect(result.indexOf(`${font}.woff2`)).toBeLessThan(result.indexOf("</head>"));
    }
    expect(result).toContain('rel="preload"');
  });

  it("на главной заранее загружает обе части Manrope для первого экрана и сохраняет Space Grotesk", () => {
    const result = tuneBookFontPreloads(page, "/");
    for (const font of ["manrope-cyrillic", "manrope-latin", "space-grotesk-latin"]) {
      const link = `<link rel="preload" as="font" type="font/woff2" href="/fonts/${font}.woff2" crossorigin>`;
      expect(result.split('<link rel="stylesheet"')[0]).toContain(link);
    }
    expect(tuneBookFontPreloads(result, "/")).toBe(result);
  });

  it("для остальных маршрутов убирает preload space-grotesk (нужен только лендингу)", () => {
    const result = tuneBookFontPreloads(page, "/collections/horror");
    expect(result).not.toContain("space-grotesk-latin.woff2");
    expect(result).toContain('href="/fonts.css"');
    expect(result).toContain("</head>");
  });

  it("не дублирует шрифты, если они уже предзагружены", () => {
    const withFonts = page.replace(
      "</head>",
      `<link rel="preload" as="font" type="font/woff2" href="/fonts/cormorant-garamond-cyrillic.woff2" crossorigin><link rel="preload" as="font" type="font/woff2" href="/fonts/cormorant-garamond-latin.woff2" crossorigin><link rel="preload" as="font" type="font/woff2" href="/fonts/pt-sans-400-cyrillic.woff2" crossorigin><link rel="preload" as="font" type="font/woff2" href="/fonts/pt-sans-400-latin.woff2" crossorigin></head>`,
    );
    const result = tuneBookFontPreloads(withFonts, "/books/x");
    expect(result.match(/cormorant-garamond-cyrillic\.woff2/g)).toHaveLength(1);
    expect(result.match(/pt-sans-400-cyrillic\.woff2/g)).toHaveLength(1);
  });

  it("обрабатывает пустой html и нестроковый путь", () => {
    expect(tuneBookFontPreloads("", "/books/x")).toBe("");
    expect(tuneBookFontPreloads(page, undefined)).toBe(page);
  });
});

describe("stripFooterStylesheet (Footer CSS не блокирует первый рендер)", () => {
  it("убирает блокирующий link Footer CSS из снимка, остальные стили не трогает", () => {
    const raw = `<head><link rel="stylesheet" href="/assets/index-ceYduPmD.css"><link rel="stylesheet" crossorigin="" href="/assets/Footer-B_UboFnS.css"><link rel="stylesheet" href="/fonts.css"></head>`;
    const result = stripFooterStylesheet(raw);
    expect(result).not.toContain("Footer-B_UboFnS.css");
    expect(result).toContain('href="/assets/index-ceYduPmD.css"');
    expect(result).toContain('href="/fonts.css"');
  });

  it("обрабатывает пустую строку или undefined", () => {
    expect(stripFooterStylesheet("")).toBe("");
    expect(stripFooterStylesheet(undefined)).toBe("");
  });
});

describe("stripPreviewOrigin (абсолютные URL превью-хоста в снимке)", () => {
  it("убирает http://127.0.0.1:4173 из src, оставляя корневой путь", () => {
    const raw = `<img src="http://127.0.0.1:4173/assets/greenhouse-abc.webp" alt="">`;
    expect(stripPreviewOrigin(raw)).toBe(`<img src="/assets/greenhouse-abc.webp" alt="">`);
  });

  it("убирает http://localhost:4173 из href с одинарными кавычками", () => {
    const raw = `<a href='http://localhost:4173/books/x'>книга</a>`;
    expect(stripPreviewOrigin(raw)).toBe(`<a href='/books/x'>книга</a>`);
  });

  it("обрабатывает все кандидаты в srcset", () => {
    const raw = `<img srcset="http://127.0.0.1:4173/a.webp 1x, http://127.0.0.1:4173/b.webp 2x" src="/a.webp">`;
    expect(stripPreviewOrigin(raw)).toBe(
      `<img srcset="/a.webp 1x, /b.webp 2x" src="/a.webp">`,
    );
  });

  it("не трогает обычные URL и текстовые вхождения адреса превью", () => {
    const raw = `<p>Локально сайт гоняется на http://127.0.0.1:4173/ — см. статью</p><img src="https://bookstrata.ru/cover.webp"><link href="/assets/index.css">`;
    expect(stripPreviewOrigin(raw)).toBe(raw);
  });

  it("обрабатывает пустую строку, undefined и null", () => {
    expect(stripPreviewOrigin("")).toBe("");
    expect(stripPreviewOrigin(undefined)).toBe(undefined);
    expect(stripPreviewOrigin(null)).toBe(null);
  });
});

describe("selectTopicRoutes (P1: топики только с подборками)", () => {
  const cats = [
    { id: "romance", label: "Любовные романы" },
    { id: "horror", label: "Хоррор и мистика" },
  ];

  it("берёт только категории с count > 0, label — из статического списка", () => {
    expect(selectTopicRoutes([{ categoryId: "romance", count: 3 }, { categoryId: "horror", count: 0 }], cats))
      .toEqual([{ path: "/topics/romance", name: "Любовные романы" }]);
  });

  it("неизвестный categoryId из API не добавляет маршрут", () => {
    expect(selectTopicRoutes([{ categoryId: "ghost", count: 5 }], cats)).toEqual([]);
  });

  it("пустой/мусорный stats → пустой результат, без падений", () => {
    expect(selectTopicRoutes([], cats)).toEqual([]);
    expect(selectTopicRoutes(undefined, cats)).toEqual([]);
    expect(selectTopicRoutes(null, null)).toEqual([]);
  });
});

describe("isNoindexGuardHit (страховка от noindex-снимка)", () => {
  it("индексируемый путь + meta robots noindex → hit", async () => {
    const { isNoindexGuardHit } = await import("./prerender.mjs");
    expect(isNoindexGuardHit("/topics/romance", '<meta name="robots" content="noindex, follow">')).toBe(true);
    expect(isNoindexGuardHit("/books/foo", '<meta content="noindex" name="robots">')).toBe(true);
  });

  it("индексируемый путь без noindex → не hit", async () => {
    const { isNoindexGuardHit } = await import("./prerender.mjs");
    expect(isNoindexGuardHit("/topics/romance", '<meta name="robots" content="index, follow">')).toBe(false);
    expect(isNoindexGuardHit("/topics/romance", "<html><head></head>")).toBe(false);
  });

  it("неиндексируемые пути (логин, служебные) guard не трогает", async () => {
    const { isNoindexGuardHit } = await import("./prerender.mjs");
    expect(isNoindexGuardHit("/login", '<meta name="robots" content="noindex">')).toBe(false);
    expect(isNoindexGuardHit("/", '<meta name="robots" content="noindex">')).toBe(false);
  });
});

describe("prerenderResourceAction (P5: картинки не абортим, а отдаём GIF)", () => {
  it("изображения → gif (onLoad срабатывает, в DOM остаются настоящие src)", async () => {
    const { prerenderResourceAction } = await import("./prerender.mjs");
    expect(prerenderResourceAction("image")).toBe("gif");
  });

  it("шрифты и медиа → abort", async () => {
    const { prerenderResourceAction } = await import("./prerender.mjs");
    expect(prerenderResourceAction("font")).toBe("abort");
    expect(prerenderResourceAction("media")).toBe("abort");
  });

  it("всё остальное (api, скрипты, стили, документы) → fallback к следующим хэндлерам", async () => {
    const { prerenderResourceAction } = await import("./prerender.mjs");
    for (const t of ["fetch", "xhr", "script", "stylesheet", "document", "other"]) {
      expect(prerenderResourceAction(t)).toBe("fallback");
    }
  });

  it("прозрачный GIF — валидный 1x1 буфер", async () => {
    const { TRANSPARENT_GIF } = await import("./prerender.mjs");
    expect(Buffer.isBuffer(TRANSPARENT_GIF)).toBe(true);
    expect(TRANSPARENT_GIF.subarray(0, 3).toString("ascii")).toBe("GIF");
    expect(TRANSPARENT_GIF.length).toBeGreaterThan(20);
  });
});

describe("resolvePrerenderSecret (P7: секрет пререндера)", () => {
  it("явный секрет из окружения → как есть, для любого бэкенда", async () => {
    const { resolvePrerenderSecret } = await import("./prerender.mjs");
    expect(resolvePrerenderSecret("unique-secret", "https://api.example.com")).toBe("unique-secret");
    expect(resolvePrerenderSecret("unique-secret", "http://localhost:8080")).toBe("unique-secret");
  });

  it("нет секрета + локальный бэкенд → дефолт только для локалки", async () => {
    const { resolvePrerenderSecret } = await import("./prerender.mjs");
    expect(resolvePrerenderSecret(undefined, "http://localhost:8080")).toBe("bookstrata-prerender-internal");
    expect(resolvePrerenderSecret("", "http://127.0.0.1:8080")).toBe("bookstrata-prerender-internal");
  });

  it("нет секрета + не локальный бэкенд → пустая строка (prerender() упадёт с понятной ошибкой)", async () => {
    const { resolvePrerenderSecret } = await import("./prerender.mjs");
    expect(resolvePrerenderSecret(undefined, "https://bookstrata.ru")).toBe("");
    expect(resolvePrerenderSecret(undefined, "http://localhost.evil.com:8080")).toBe("");
  });
});

describe("parseStrictArg (CLI --strict)", () => {
  it("без флага → false", async () => {
    const { parseStrictArg } = await import("./prerender.mjs");
    expect(parseStrictArg(["node", "prerender.mjs"])).toBe(false);
  });

  it("с флагом → true", async () => {
    const { parseStrictArg } = await import("./prerender.mjs");
    expect(parseStrictArg(["node", "prerender.mjs", "--strict"])).toBe(true);
    expect(parseStrictArg(["node", "prerender.mjs", "--only", "/rankings", "--strict"])).toBe(true);
  });
});

describe("selectTropeRoutes (страницы тропов при ≥6 книгах)", () => {
  it("берёт только тропы с ≥6 книгами из slug-набора жанра", async () => {
    const { selectTropeRoutes } = await import("./prerender.mjs");
    const bookSlugs = new Set(["a", "b", "c", "d", "e", "f", "g"]);
    const tropes = {
      romantasy: ["a", "b", "c", "d", "e", "f"],
      "fake-dating": ["a", "b", "x"],
      "slow-burn": ["a", "b", "c", "d", "e", "zz"],
    };
    expect(selectTropeRoutes("romance", tropes, bookSlugs)).toEqual([
      "/topics/romance/romantasy",
    ]);
  });

  it("жанра нет в карте тропов или набор пуст → пусто", async () => {
    const { selectTropeRoutes } = await import("./prerender.mjs");
    expect(selectTropeRoutes("horror", undefined, new Set(["a"]))).toEqual([]);
    expect(selectTropeRoutes("romance", { romantasy: ["a"] }, new Set())).toEqual([]);
    expect(selectTropeRoutes("romance", null, null)).toEqual([]);
  });
});

describe("isSkeletonSnapshot (снапшот с недогруженными скелетонами не сохраняем)", () => {
  it("html с data-loading → true", async () => {
    const { isSkeletonSnapshot } = await import("./prerender.mjs");
    expect(isSkeletonSnapshot('<div data-loading><div class="animate-pulse"></div></div>')).toBe(true);
  });

  it("готовый html без маркера → false", async () => {
    const { isSkeletonSnapshot } = await import("./prerender.mjs");
    expect(isSkeletonSnapshot("<html><body><h1>Рейтинг книг</h1></body></html>")).toBe(false);
    expect(isSkeletonSnapshot("")).toBe(false);
  });
});

describe("pruneStaleUserShelfPages (закрытая полка не остаётся в prerender'е)", () => {
  const setup = async () => {
    const { mkdtempSync, mkdirSync, writeFileSync, existsSync } =
      await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const usersDir = mkdtempSync(join(tmpdir(), "bs-shelf-"));
    const makeShelf = (username) => {
      const dir = join(usersDir, username, "shelf");
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "index.html"), "<html>shelf</html>");
    };
    return { usersDir, makeShelf, existsSync, join };
  };

  it("удаляет полку username, которого нет в списке публичных", async () => {
    const { pruneStaleUserShelfPages } = await import("./prerender.mjs");
    const { usersDir, makeShelf, existsSync, join } = await setup();
    makeShelf("open-user");
    makeShelf("closed-user");

    const removed = pruneStaleUserShelfPages(
      usersDir,
      new Set(["open-user"]),
    );

    expect(removed).toEqual(["closed-user"]);
    expect(existsSync(join(usersDir, "open-user", "shelf", "index.html"))).toBe(true);
    expect(existsSync(join(usersDir, "closed-user"))).toBe(false);
  });

  it("пустой список публичных полок → чистит все пререндеры", async () => {
    const { pruneStaleUserShelfPages } = await import("./prerender.mjs");
    const { usersDir, makeShelf, existsSync } = await setup();
    makeShelf("a");
    makeShelf("b");

    expect(pruneStaleUserShelfPages(usersDir, new Set()).sort()).toEqual(["a", "b"]);
    expect(existsSync(`${usersDir}/a/shelf`)).toBe(false);
    expect(existsSync(`${usersDir}/b/shelf`)).toBe(false);
  });

  it("сохраняет папку пользователя, если в ней есть другие страницы", async () => {
    const { pruneStaleUserShelfPages } = await import("./prerender.mjs");
    const { usersDir, makeShelf, existsSync, join } = await setup();
    makeShelf("closed-user");
    const { writeFileSync } = await import("node:fs");
    writeFileSync(join(usersDir, "closed-user", "other.html"), "x");

    pruneStaleUserShelfPages(usersDir, new Set());

    expect(existsSync(join(usersDir, "closed-user", "shelf"))).toBe(false);
    expect(existsSync(join(usersDir, "closed-user", "other.html"))).toBe(true);
  });

  it("нет списка или нет каталога → ничего не трогает", async () => {
    const { pruneStaleUserShelfPages } = await import("./prerender.mjs");
    const { usersDir, makeShelf, existsSync, join } = await setup();
    makeShelf("someone");

    expect(pruneStaleUserShelfPages(usersDir, null)).toEqual([]);
    expect(pruneStaleUserShelfPages(usersDir, undefined)).toEqual([]);
    expect(pruneStaleUserShelfPages(join(usersDir, "nope"), new Set())).toEqual([]);
    expect(existsSync(join(usersDir, "someone", "shelf", "index.html"))).toBe(true);
  });
});

describe("strictPrerenderFailed (--strict на деплое)", () => {
  const clean = {
    noindexGuardHits: [],
    fallbackDynamicHits: [],
    skeletonGuardHits: [],
    topicsUnavailable: false,
  };

  it("чистый прогон не падает", () => {
    expect(strictPrerenderFailed(clean)).toBe(false);
    expect(strictPrerenderFailed({})).toBe(false);
  });

  it("guard-хиты роняют strict", () => {
    expect(strictPrerenderFailed({ ...clean, noindexGuardHits: ["/x"] })).toBe(true);
    expect(strictPrerenderFailed({ ...clean, fallbackDynamicHits: ["/y"] })).toBe(true);
    expect(strictPrerenderFailed({ ...clean, skeletonGuardHits: ["/z"] })).toBe(true);
  });

  it("недоступный /api/topics роняет strict (молчаливый пропуск топиков = деградация)", () => {
    expect(strictPrerenderFailed({ ...clean, topicsUnavailable: true })).toBe(true);
  });
});

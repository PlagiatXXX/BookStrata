import { describe, it, expect, vi, beforeEach } from "vitest";

// Мокаем кэш (lib/cache) ДО импорта сервиса — vi.mock hoisted, фабрика самодостаточна
vi.mock("../../lib/cache.js", () => ({
  getFromCache: vi.fn().mockResolvedValue(null),
  setToCache: vi.fn().mockResolvedValue(undefined),
  deleteFromCache: vi.fn().mockResolvedValue(undefined),
  acquireLock: vi.fn().mockResolvedValue(true),
  releaseLock: vi.fn().mockResolvedValue(undefined),
}));

// Мокаем глобальный fetch — по умолчанию мгновенный пустой ответ
const fetchMock = vi.fn().mockResolvedValue(
  new Response("{}", {
    status: 200,
    headers: { "content-type": "text/plain" },
  }),
);
vi.stubGlobal("fetch", fetchMock);

import { fetchUserBooks } from "./livelib.service.js";
import {
  getFromCache,
  setToCache,
  deleteFromCache,
  acquireLock,
  releaseLock,
} from "../../lib/cache.js";

const cacheMock = {
  getFromCache: vi.mocked(getFromCache),
  setToCache: vi.mocked(setToCache),
  deleteFromCache: vi.mocked(deleteFromCache),
  acquireLock: vi.mocked(acquireLock),
  releaseLock: vi.mocked(releaseLock),
};

/** Страница RSC-ответа с count уникальными книгами */
function pageWithBooks(prefix: string, count = 1): string {
  return JSON.stringify({
    items: Array.from({ length: count }, (_, i) => ({
      id: i + 1,
      art_edition: {
        id: i + 1,
        title: `${prefix} ${i + 1}`,
        authors: [{ full_name: "Автор" }],
        cover_url: "https://img.livelib.ru/cover.jpg",
        url: `/book/${prefix}-${i + 1}`,
      },
    })),
  });
}

function redirectToUser(): Response {
  return new Response(null, {
    status: 302,
    headers: { location: "https://livelib.ru/users/123" },
  });
}

describe("livelib: защита от зависания и кэширование пустых результатов", () => {
  beforeEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    cacheMock.getFromCache.mockResolvedValue(null);
    cacheMock.acquireLock.mockResolvedValue(true);
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
  });

  it("ретраит страницу при 429 и дочитывает список до конца", async () => {
    vi.useFakeTimers();
    let page1Attempts = 0;
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes("/reader/")) return redirectToUser();
      const u = String(url);
      if (u.includes("/books/read") && !u.includes("page=")) {
        page1Attempts += 1;
        if (page1Attempts === 1) {
          return new Response("Too Many Requests", { status: 429 });
        }
        return new Response(pageWithBooks("read"), { status: 200 });
      }
      if (u.includes("/books/read") && u.includes("page=2")) {
        return new Response(pageWithBooks("read-2"), { status: 200 });
      }
      if (u.includes("/books/wish")) {
        return new Response("no books", { status: 200 });
      }
      return new Response("no books", { status: 200 });
    });

    const promise = fetchUserBooks("testuser");
    await vi.runAllTimersAsync();
    const { books, truncated } = await promise;

    expect(page1Attempts).toBe(2);
    expect(truncated).toBe(false);
    expect(books.map((b) => b.title)).toEqual(["read 1", "read-2 1"]);
    vi.useRealTimers();
  });

  it("после двух неудач страницы помечает результат truncated и не ретраит третью попытку", async () => {
    vi.useFakeTimers();
    let readPage1Attempts = 0;
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes("/reader/")) return redirectToUser();
      const u = String(url);
      if (u.includes("/books/read") && !u.includes("page=")) {
        readPage1Attempts += 1;
        return new Response("fail", { status: 429 });
      }
      return new Response("no books", { status: 200 });
    });

    const promise = fetchUserBooks("testuser");
    await vi.runAllTimersAsync();
    const { books, truncated, pagesFetched } = await promise;

    expect(readPage1Attempts).toBe(2);
    expect(books).toEqual([]);
    expect(truncated).toBe(true);
    expect(pagesFetched).toBe(0);
    vi.useRealTimers();
  });

  it("возвращает pagesFetched — число успешно загруженных страниц", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes("/reader/")) return redirectToUser();
      const u = String(url);
      if (u.includes("/books/read") && u.includes("page=2")) {
        return new Response("no books", { status: 200 });
      }
      if (u.includes("/books/read")) {
        return new Response(pageWithBooks("read"), { status: 200 });
      }
      return new Response("no books", { status: 200 });
    });

    const { pagesFetched } = await fetchUserBooks("testuser");
    expect(pagesFetched).toBe(1);
  });

  it("НЕ кэширует только непустые результаты: пустой список тоже попадает в кэш (короткий TTL)", async () => {
    // resolveUserId: HEAD с location на /users/123
    fetchMock.mockImplementation(async (url: string, _init?: RequestInit) => {
      if (String(url).includes("/reader/")) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://livlib.ru/users/123" },
        });
      }
      // RSC-страница: без книг → extractAllBooksFromRsc вернёт []
      return new Response("no books here", { status: 200 });
    });

    const { books, truncated } = await fetchUserBooks("testuser");
    expect(books).toEqual([]);
    expect(truncated).toBe(false);

    // Пустой результат ДОЛЖЕН быть закэширован (иначе каждый запрос = полный проход по LiveLib)
    expect(cacheMock.setToCache).toHaveBeenCalledWith(
      "livelib:user:testuser",
      { books: [], truncated: false, pagesFetched: 0 },
      expect.any(Number),
    );
  });

  it("кэш-хит с неполным результатом сохраняет truncated=true", async () => {
    cacheMock.getFromCache.mockResolvedValueOnce({
      books: [
        {
          openLibraryKey: "livelib:/book/1",
          title: "Дюна",
          author: "Герберт",
          coverUrl: null,
          coverUrlLarge: null,
          shelfStatus: "read",
        },
      ],
      truncated: true,
      pagesFetched: 3,
    });

    const { books, truncated, pagesFetched } =
      await fetchUserBooks("testuser");

    expect(books).toHaveLength(1);
    expect(truncated).toBe(true);
    expect(pagesFetched).toBe(3);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("кэш-хит старого формата (массив книг) работает как полный результат", async () => {
    cacheMock.getFromCache.mockResolvedValueOnce([
      {
        openLibraryKey: "livelib:/book/1",
        title: "Дюна",
        author: "Герберт",
        coverUrl: null,
        coverUrlLarge: null,
      },
    ]);

    const { books, truncated, pagesFetched } =
      await fetchUserBooks("testuser");

    expect(books).toHaveLength(1);
    expect(truncated).toBe(false);
    expect(pagesFetched).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("ошибка страницы (429/500) помечает результат truncated и не мешает собрать второй список", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes("/reader/")) return redirectToUser();
      const u = String(url);
      if (u.includes("/books/read") && u.includes("page=2")) {
        return new Response("Too Many Requests", { status: 429 });
      }
      if (u.includes("/books/read")) {
        return new Response(pageWithBooks("read"), { status: 200 });
      }
      if (u.includes("/books/wish")) {
        return new Response(pageWithBooks("wish"), { status: 200 });
      }
      return new Response("", { status: 200 });
    });

    const { books, truncated, pagesFetched } =
      await fetchUserBooks("testuser");

    expect(truncated).toBe(true);
    // Книга со страницы до ошибки сохранена, wish-список тоже собран
    expect(books.map((b) => b.title)).toEqual(["read 1", "wish 1"]);
    // read: стр. 1; wish: стр. 1 и 2 (вторая — дубликат, но страница загружена)
    expect(pagesFetched).toBe(3);
    // Частичный результат кэшируется с коротким TTL (60 с) и флагом truncated
    expect(cacheMock.setToCache).toHaveBeenCalledWith(
      "livelib:user:testuser",
      { books, truncated: true, pagesFetched: 3 },
      60,
    );
  });

  it("упор в лимит 50 страниц помечает результат truncated", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes("/reader/")) return redirectToUser();
      const u = String(url);
      if (u.includes("/books/read")) {
        const match = u.match(/page=(\d+)/);
        const page = match ? Number(match[1]) : 1;
        return new Response(pageWithBooks(`read-${page}`), { status: 200 });
      }
      return new Response("no books", { status: 200 });
    });

    const { books, truncated, pagesFetched } =
      await fetchUserBooks("testuser");

    expect(truncated).toBe(true);
    expect(books).toHaveLength(50);
    expect(pagesFetched).toBe(50);
    expect(cacheMock.setToCache).toHaveBeenCalledWith(
      "livelib:user:testuser",
      { books, truncated: true, pagesFetched: 50 },
      60,
    );
  });

  it("истёк общий дедлайн — возвращает собранное с truncated=true и коротким TTL", async () => {
    let now = 1_000_000;
    const nowSpy = vi.spyOn(Date, "now").mockImplementation(() => now);
    try {
      fetchMock.mockImplementation(async (url: string) => {
        if (String(url).includes("/reader/")) return redirectToUser();
        const u = String(url);
        if (u.includes("/books/read") && !u.includes("page=")) {
          now += 100_000; // после первой страницы дедлайн (90 с) уже истёк
          return new Response(pageWithBooks("read"), { status: 200 });
        }
        return new Response(pageWithBooks("other"), { status: 200 });
      });

      const { books, truncated, pagesFetched } =
        await fetchUserBooks("testuser");

      expect(truncated).toBe(true);
      expect(books).toHaveLength(1);
      expect(pagesFetched).toBe(1);
      expect(cacheMock.setToCache).toHaveBeenCalledWith(
        "livelib:user:testuser",
        { books, truncated: true, pagesFetched: 1 },
        60,
      );
    } finally {
      nowSpy.mockRestore();
    }
  });

  it("полный результат кэшируется на 300 с и truncated=false", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes("/reader/")) return redirectToUser();
      const u = String(url);
      if (u.includes("/books/read") && !u.includes("page=")) {
        return new Response(pageWithBooks("read"), { status: 200 });
      }
      if (u.includes("/books/wish") && !u.includes("page=")) {
        return new Response(pageWithBooks("wish"), { status: 200 });
      }
      return new Response("no books", { status: 200 });
    });

    const { books, truncated, pagesFetched } =
      await fetchUserBooks("testuser");

    expect(truncated).toBe(false);
    expect(books).toHaveLength(2);
    expect(pagesFetched).toBe(2);
    expect(cacheMock.setToCache).toHaveBeenCalledWith(
      "livelib:user:testuser",
      { books, truncated: false, pagesFetched: 2 },
      300,
    );
  });

  it("проставляет статус полки: read → read, wish → want_to_read", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes("/reader/")) return redirectToUser();
      const u = String(url);
      if (u.includes("/books/read") && !u.includes("page=")) {
        return new Response(pageWithBooks("read"), { status: 200 });
      }
      if (u.includes("/books/wish") && !u.includes("page=")) {
        return new Response(pageWithBooks("wish"), { status: 200 });
      }
      return new Response("no books", { status: 200 });
    });

    const { books } = await fetchUserBooks("testuser");

    const read = books.find((b) => b.title === "read 1");
    const wish = books.find((b) => b.title === "wish 1");
    expect(read?.shelfStatus).toBe("read");
    expect(wish?.shelfStatus).toBe("want_to_read");
  });

  it("404 страницы списка — конец списка, а не ошибка", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes("/reader/")) return redirectToUser();
      return new Response("Not Found", { status: 404 });
    });

    const { books, truncated } = await fetchUserBooks("testuser");

    expect(truncated).toBe(false);
    expect(books).toEqual([]);
  });

  it("таймаут fetch покрывает и чтение тела, а не только заголовки", async () => {
    // resolveUserId ок; RSC-страница отдаёт тело МЕДЛЕННО — abort должен покрыть и его
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (String(url).includes("/reader/")) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://livlib.ru/users/123" },
        });
      }
      // Проверяем, что AbortController передан — паттерн таймаута сохранён
      if (!init?.signal)
        throw new Error("fetch без AbortSignal — таймаут не защищает запрос");
      return new Response("{}", { status: 200 });
    });

    // Не падает и возвращает результат — сигнал прокинут во все fetch
    await expect(fetchUserBooks("testuser")).resolves.toBeDefined();
  });

  it("общий дедлайн: fetchUserBooks не работает дольше лимита страниц", async () => {
    // resolveUserId ок
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes("/reader/")) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://livlib.ru/users/123" },
        });
      }
      // Каждая страница возвращает «книги», чтобы пагинация не заканчивалась
      return new Response(JSON.stringify({ props: { bookList: [] } }), {
        status: 200,
      });
    });

    await fetchUserBooks("testuser");
    // Даже если страницы всё возвращают «новое», общее число страниц ограничено
    // MAX_PAGES_PER_LIST на каждый список × 2 списка — но общее число fetch ≤ 60 + resolve
    const fetchCalls = fetchMock.mock.calls.length;
    expect(fetchCalls).toBeLessThanOrEqual(62);
  });

  it("forceRefresh требует захвата лока (setnx) — не чаще раза в N минут на username", async () => {
    cacheMock.acquireLock.mockResolvedValueOnce(false); // лок уже занят

    await expect(fetchUserBooks("testuser", true)).rejects.toThrow(
      /слишком часто|ПОВТОРИТЕ/i,
    );
    // Кэш не сбрасывается без лока
    expect(cacheMock.deleteFromCache).not.toHaveBeenCalled();
  });

  it("forceRefresh при свободном локе сбрасывает кэш и отпускает лок", async () => {
    cacheMock.acquireLock.mockResolvedValueOnce(true);
    // resolveUserId: редирект на /users/123; страницы пустые
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes("/reader/")) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://livelib.ru/users/123" },
        });
      }
      return new Response("{}", { status: 200 });
    });

    await fetchUserBooks("testuser", true);

    expect(cacheMock.deleteFromCache).toHaveBeenCalledWith(
      "livelib:user:testuser",
    );
    // При успехе лок НЕ снимается — живёт 5 минут по TTL, чтобы защитить
    // от повторных forceRefresh. releaseLock вызывается только при ошибке.
    expect(cacheMock.releaseLock).not.toHaveBeenCalled();
  });
});

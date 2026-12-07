import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  apiTrackEvent,
  flushAnalyticsQueue,
  _resetAnalyticsQueueForTests,
} from "./analyticsApi";

describe("analyticsApi", () => {
  const originalLocation = window.location;
  const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));

  beforeEach(() => {
    vi.clearAllMocks();
    _resetAnalyticsQueueForTests();
    localStorage.clear();
    delete (window as unknown as { __PRERENDER__?: boolean }).__PRERENDER__;
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    _resetAnalyticsQueueForTests();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: originalLocation,
    });
  });

  describe("apiTrackEvent", () => {
    it("подставляет window.location и контекст сессии, отправляет через /analytics/batch", async () => {
      Object.defineProperty(window, "location", {
        configurable: true,
        value: {
          hostname: "bookstrata.ru",
          pathname: "/tier-lists/school-books",
          search: "?mode=edit",
        },
      });

      await apiTrackEvent("page_view");
      await flushAnalyticsQueue();

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, options] = fetchMock.mock.calls[0]!;
      expect(url).toContain("/analytics/batch");
      expect(options.keepalive).toBe(true);
      const parsed = JSON.parse(options.body);
      expect(parsed.events[0]).toMatchObject({
        event: "page_view",
        url: "/tier-lists/school-books?mode=edit",
      });
      expect(parsed.events[0].anonymousId).toBeTruthy();
      expect(parsed.events[0].sessionId).toBeTruthy();
      expect(typeof parsed.events[0].clientTs).toBe("number");
      expect(parsed.events[0].clientTs).toBeGreaterThan(0);
    });

    it("использует переданный явно url в приоритете", async () => {
      Object.defineProperty(window, "location", {
        configurable: true,
        value: {
          hostname: "bookstrata.ru",
          pathname: "/other-page",
          search: "",
        },
      });

      await apiTrackEvent("page_view", { ref: "direct" }, "/custom-url");
      await flushAnalyticsQueue();

      const body = JSON.parse(fetchMock.mock.calls[0]![1].body);
      expect(body.events[0]).toMatchObject({
        event: "page_view",
        meta: { ref: "direct" },
        url: "/custom-url",
      });
    });

    it("не отправляет запрос если активен prerender", async () => {
      (window as unknown as { __PRERENDER__?: boolean }).__PRERENDER__ = true;

      await apiTrackEvent("page_view");
      await flushAnalyticsQueue();

      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("не отправляет запрос если браузер автоматизирован (navigator.webdriver === true)", async () => {
      Object.defineProperty(navigator, "webdriver", {
        configurable: true,
        value: true,
      });

      try {
        await apiTrackEvent("page_view");
        await flushAnalyticsQueue();
        expect(fetchMock).not.toHaveBeenCalled();
      } finally {
        Object.defineProperty(navigator, "webdriver", {
          configurable: true,
          value: false,
        });
      }
    });

    it("не отправляет session_heartbeat (перенесён в presence)", async () => {
      await apiTrackEvent("session_heartbeat");
      await flushAnalyticsQueue();

      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("не выбрасывает исключение при сетевой ошибке fetch", async () => {
      fetchMock.mockRejectedValueOnce(new Error("Network failed"));

      await apiTrackEvent("test_event");
      await expect(flushAnalyticsQueue()).resolves.toBeUndefined();
    });

    it("возвращает батч в очередь при сетевой ошибке и отправляет повторно", async () => {
      fetchMock.mockRejectedValueOnce(new Error("Network failed"));

      await apiTrackEvent("test_event");
      await flushAnalyticsQueue();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await flushAnalyticsQueue();
      expect(fetchMock).toHaveBeenCalledTimes(2);
      const body = JSON.parse(fetchMock.mock.calls[1]![1].body);
      expect(body.events[0].event).toBe("test_event");
    });

    it("повторяет отправку при ответе 500", async () => {
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));

      await apiTrackEvent("test_event");
      await flushAnalyticsQueue();
      await flushAnalyticsQueue();

      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("не повторяет отправку при ответе 400 (неисправимый payload)", async () => {
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 400 }));

      await apiTrackEvent("test_event");
      await flushAnalyticsQueue();
      await flushAnalyticsQueue();

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("автоматически сбрасывает батч при накоплении 10 событий", async () => {
      for (let i = 0; i < 10; i++) {
        await apiTrackEvent("book_placed", { index: i });
      }
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const body = JSON.parse(fetchMock.mock.calls[0]![1].body);
      expect(body.events).toHaveLength(10);
    });
  });
});

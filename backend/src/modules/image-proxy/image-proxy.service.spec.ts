// backend/src/modules/image-proxy/image-proxy.service.spec.ts
// Прокси картинок: S3 замокан, fetch глобально — проверяем обработку
// Content-Type (литрес и другие CDN отдают картинки без заголовка).
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const s3Send = vi.hoisted(() => vi.fn());

vi.mock("@aws-sdk/client-s3", () => ({
  S3Client: class {
    send(...args: unknown[]) {
      return s3Send(...args);
    }
  },
  HeadObjectCommand: class {
    constructor(public input: unknown) {}
  },
  GetObjectCommand: class {
    constructor(public input: unknown) {}
  },
  PutObjectCommand: class {
    constructor(public input: unknown) {}
  },
  S3ServiceException: class extends Error {},
}));

import { getWebP, isAllowedUrl } from "./image-proxy.service.js";

// 1x1 прозрачный PNG
const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

describe("isAllowedUrl (белый список)", () => {
  it("api.bookmate.ru разрешён (обложки Bookmate)", () => {
    expect(
      isAllowedUrl(
        "https://api.bookmate.ru/assets/books-covers/60/6d/UCwSEfoP-ipad.jpeg?image_hash=abc",
      ),
    ).toBe(true);
  });

  it("поддомены разрешённых доменов проходят", () => {
    expect(isAllowedUrl("https://cdn1.litres.ru/pub/c/cover_415/1")).toBe(true);
  });

  it("неизвестный домен блокируется", () => {
    expect(isAllowedUrl("https://evil.example.com/x.jpg")).toBe(false);
  });

  // ── Bypass attempts ──

  it("блокирует javascript: протокол", () => {
    expect(isAllowedUrl("javascript:alert(1)")).toBe(false);
  });

  it("блокирует file: протокол", () => {
    expect(isAllowedUrl("file:///etc/passwd")).toBe(false);
  });

  it("блокирует ftp: протокол", () => {
    expect(isAllowedUrl("ftp://m.media-amazon.com/x.jpg")).toBe(false);
  });

  it("блокирует data: URI", () => {
    expect(isAllowedUrl("data:image/png;base64,abc")).toBe(false);
  });

  it("блокирует подмену поддомена (evil-m.media-amazon.com)", () => {
    expect(isAllowedUrl("https://evil-m.media-amazon.com/x.jpg")).toBe(false);
  });

  it("блокирует подмену домена в пути (media-amazon.com.evil.com)", () => {
    expect(isAllowedUrl("https://media-amazon.com.evil.com/x.jpg")).toBe(false);
  });

  it("разрешает URL с портом (hostname не включает порт)", () => {
    expect(isAllowedUrl("https://m.media-amazon.com:8080/x.jpg")).toBe(true);
  });

  it("пустая строка → false", () => {
    expect(isAllowedUrl("")).toBe(false);
  });

  it("невалидный URL → false", () => {
    expect(isAllowedUrl("not-a-url")).toBe(false);
  });

  it("URL с @ в userinfo (попытка подмены) → hostname корректен", () => {
    // https://evil.com@m.media-amazon.com — hostname = m.media-amazon.com (OK)
    expect(isAllowedUrl("https://evil.com@m.media-amazon.com/x.jpg")).toBe(
      true,
    );
    // https://m.media-amazon.com@evil.com — hostname = evil.com (blocked)
    expect(isAllowedUrl("https://m.media-amazon.com@evil.com/x.jpg")).toBe(
      false,
    );
  });
});

describe("ImageProxy getWebP", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    s3Send.mockReset();
    s3Send.mockRejectedValue(new Error("s3 unavailable in tests"));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("скачивает и конвертирует картинку без Content-Type (литрес-кейс)", async () => {
    fetchMock.mockResolvedValue(
      new Response(new Uint8Array(PNG_1PX), { status: 200 }),
    );

    const { buffer, s3Url } = await getWebP(
      "https://cdn.litres.ru/pub/c/cover_415/58887294",
      300,
      80,
    );

    // SSRF-фикс: allowRedirects=true для covers.openlibrary.org (302)
    expect(fetchMock).toHaveBeenCalledWith(
      "https://cdn.litres.ru/pub/c/cover_415/58887294",
      expect.objectContaining({ redirect: "follow" }),
    );
    // Пустой content-type → конвертация прошла, buffer отдан
    expect(buffer.length).toBeGreaterThan(0);
    // WebP magic bytes (RIFF....WEBP)
    expect(buffer.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(buffer.subarray(8, 12).toString("ascii")).toBe("WEBP");
    expect(s3Url).toBeNull();
  });

  it("обычный image/jpeg конвертируется как раньше", async () => {
    fetchMock.mockResolvedValue(
      new Response(new Uint8Array(PNG_1PX), {
        status: 200,
        headers: { "Content-Type": "image/jpeg" },
      }),
    );

    const { buffer } = await getWebP("https://m.media-amazon.com/cover.jpg");

    expect(buffer.length).toBeGreaterThan(0);
  });

  it("явный не-image content-type (HTML-капча) → ошибка", async () => {
    fetchMock.mockResolvedValue(
      new Response("<html>captcha</html>", {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }),
    );

    await expect(getWebP("https://example.com/blocked")).rejects.toThrow(
      "Non-image content type: text/html; charset=utf-8",
    );
  });

  it("своя S3-обложка читается напрямую из бакета (GetObject), без HTTP-fetch", async () => {
    s3Send.mockImplementation(
      async (cmd: { constructor: { name: string } }) => {
        if (cmd.constructor.name === "GetObjectCommand") {
          return {
            Body: { transformToByteArray: async () => new Uint8Array(PNG_1PX) },
            ContentType: "image/webp",
          };
        }
        if (cmd.constructor.name === "HeadObjectCommand") {
          const err = new Error("not found") as Error & { $metadata?: unknown };
          err.$metadata = { httpStatusCode: 404 };
          throw err;
        }
        return {};
      },
    );

    const { buffer } = await getWebP(
      "https://s3.twcstorage.ru/bookstrata/tiermaker-pro/book-covers/x.webp",
      400,
      80,
    );

    expect(buffer.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(s3Send).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({
          Key: "tiermaker-pro/book-covers/x.webp",
        }),
      }),
    );
  });

  it("не-200 от origin → ошибка", async () => {
    fetchMock.mockResolvedValue(new Response("not found", { status: 404 }));

    // Сообщение от safeFetchToBuffer (единый формат для всех внешних загрузок)
    await expect(getWebP("https://example.com/gone")).rejects.toThrow(
      /404|Failed to fetch/,
    );
  });

  describe("fallback размера Google Books", () => {
    const hiRes =
      "https://books.google.com/books/content?id=abc&printsec=frontcover&img=1&zoom=0&source=gbs_api";
    const loRes =
      "https://books.google.com/books/content?id=abc&printsec=frontcover&img=1&zoom=1&source=gbs_api";

    it("при недоступном zoom=0 повторяет запрос с zoom=1", async () => {
      fetchMock
        .mockResolvedValueOnce(new Response("not found", { status: 404 }))
        .mockResolvedValueOnce(
          new Response(new Uint8Array(PNG_1PX), { status: 200 }),
        );

      const { buffer } = await getWebP(hiRes, 300, 80);

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[0]![0]).toBe(hiRes);
      expect(fetchMock.mock.calls[1]![0]).toBe(loRes);
      expect(buffer.subarray(0, 4).toString("ascii")).toBe("RIFF");
    });

    it("если оба размера недоступны — пробрасывает ошибку", async () => {
      fetchMock.mockResolvedValue(new Response("not found", { status: 404 }));

      await expect(getWebP(hiRes, 300, 80)).rejects.toThrow(
        /404|Failed to fetch/,
      );
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("для URL без zoom=0 повтор не выполняется", async () => {
      fetchMock.mockResolvedValue(new Response("not found", { status: 404 }));

      await expect(getWebP(loRes, 300, 80)).rejects.toThrow(
        /404|Failed to fetch/,
      );
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  migrateUrlToCdn,
  migrateBookCovers,
  migrateUrlsArray,
  upgradeGoogleCoverUrl,
  degradeGoogleCoverUrl,
  migrateBookCoversByIds,
} from "./external-covers.js";

// Мокируем модуль proxy, чтобы не ходить в сеть/S3 в юнит-тестах
vi.mock("../modules/image-proxy/image-proxy.service.js", () => ({
  externalToCdnUrl: vi.fn(async (url: string) => {
    // Google: максимальный рендер доступен, кроме книг с маркером "nogiga"
    if (url.includes("books.google.com")) {
      if (url.includes("nogiga") && url.includes("zoom=0")) return null;
      return url.includes("zoom=0")
        ? "https://cdn.example.com/image-cache/google-hi.webp"
        : "https://cdn.example.com/image-cache/google-lo.webp";
    }
    if (url.startsWith("https://external.example")) {
      return "https://cdn.example.com/image-cache/abc.webp";
    }
    if (url.includes("broken")) return null;
    // Свои/локальные URL — возвращаются как есть
    return url;
  }),
}));

// prisma мокаем: миграция обложек после коммита не должна трогать БД в юнит-тестах
vi.mock("./prisma.js", () => ({
  prisma: {
    book: {
      findMany: vi.fn(async () => []),
      update: vi.fn(async () => ({})),
    },
  },
}));

import { externalToCdnUrl } from "../modules/image-proxy/image-proxy.service.js";
import { prisma } from "./prisma.js";

const mockExternalToCdnUrl = vi.mocked(externalToCdnUrl);
const mockFindMany = vi.mocked(prisma.book.findMany);
const mockUpdate = vi.mocked(prisma.book.update);

describe("external-covers", () => {
  beforeEach(() => {
    mockExternalToCdnUrl.mockClear();
    mockFindMany.mockClear();
    mockUpdate.mockClear();
    mockFindMany.mockResolvedValue([] as never);
    mockUpdate.mockResolvedValue({} as never);
  });

  describe("migrateUrlToCdn", () => {
    it("переводит внешний URL на наш CDN", async () => {
      const result = await migrateUrlToCdn(
        "https://external.example/cover.jpg",
      );
      expect(result).toBe("https://cdn.example.com/image-cache/abc.webp");
      expect(mockExternalToCdnUrl).toHaveBeenCalledTimes(1);
    });

    it("при ошибке конвертации возвращает исходный URL (не ломает сохранение)", async () => {
      const result = await migrateUrlToCdn("https://broken.example/x.jpg");
      expect(result).toBe("https://broken.example/x.jpg");
    });

    it("Google-обложку забирает в максимальном рендере (zoom=0)", async () => {
      const result = await migrateUrlToCdn(
        "https://books.google.com/books/content?id=abc&zoom=1",
      );
      expect(mockExternalToCdnUrl).toHaveBeenCalledWith(
        "https://books.google.com/books/content?id=abc&zoom=0",
        730,
      );
      expect(result).toBe("https://cdn.example.com/image-cache/google-hi.webp");
    });

    it("при недоступном zoom=0 берёт исходный URL", async () => {
      const result = await migrateUrlToCdn(
        "https://books.google.com/books/content?id=nogiga&zoom=1",
      );
      expect(mockExternalToCdnUrl).toHaveBeenCalledTimes(2);
      expect(result).toBe("https://cdn.example.com/image-cache/google-lo.webp");
    });
  });

  describe("migrateBookCovers", () => {
    it("меняет обложки внешних книг и возвращает НОВЫЙ объект (исходный не мутирует)", async () => {
      const books = {
        a: {
          id: "a",
          title: "Книга 1",
          coverImageUrl: "https://external.example/a.jpg",
        },
        b: { id: "b", title: "Книга 2", coverImageUrl: "/local.jpg" },
      } as const;

      const result = await migrateBookCovers(books as never);

      expect(result.a?.coverImageUrl).toBe(
        "https://cdn.example.com/image-cache/abc.webp",
      );
      expect(result.b?.coverImageUrl).toBe("/local.jpg");
      // исходный объект не мутирован
      expect(books.a?.coverImageUrl).toBe("https://external.example/a.jpg");
    });

    it("не вызывает прокси для книг без обложки", async () => {
      const books = {
        a: { id: "a", title: "no cover" },
      } as never;
      const result = await migrateBookCovers(books as never);
      expect(result.a?.coverImageUrl).toBeUndefined();
      expect(mockExternalToCdnUrl).not.toHaveBeenCalled();
    });
  });

  describe("upgradeGoogleCoverUrl", () => {
    it("меняет zoom=1 на zoom=0 (максимальный размер у Google)", () => {
      const url =
        "https://books.google.com/books/content?id=abc&printsec=frontcover&img=1&zoom=1&source=gbs_api";
      expect(upgradeGoogleCoverUrl(url)).toBe(
        "https://books.google.com/books/content?id=abc&printsec=frontcover&img=1&zoom=0&source=gbs_api",
      );
    });

    it("меняет zoom=2 и zoom=3 на zoom=0", () => {
      for (const zoom of ["2", "3"]) {
        const url = `https://books.google.com/books/content?id=abc&img=1&zoom=${zoom}`;
        expect(upgradeGoogleCoverUrl(url)).toContain("zoom=0");
      }
    });

    it("добавляет zoom=0, если параметра нет", () => {
      const result = upgradeGoogleCoverUrl(
        "https://books.google.com/books/content?id=abc&img=1",
      );
      expect(result).toContain("zoom=0");
    });

    it("не трогает URL чужих доменов", () => {
      const url = "https://m.media-amazon.com/images/cover.jpg?zoom=1";
      expect(upgradeGoogleCoverUrl(url)).toBe(url);
    });

    it("не трогает локальные пути", () => {
      expect(upgradeGoogleCoverUrl("/images/books/cover.webp")).toBe(
        "/images/books/cover.webp",
      );
    });

    it("возвращает null для null/пустой строки и не падает на битом URL", () => {
      expect(upgradeGoogleCoverUrl(null)).toBeNull();
      expect(upgradeGoogleCoverUrl("")).toBeNull();
      expect(upgradeGoogleCoverUrl("не-url")).toBe("не-url");
    });

    it("сохраняет прочие параметры запроса", () => {
      const result = upgradeGoogleCoverUrl(
        "https://books.google.com/books/content?id=abc&zoom=1&edge=curl",
      );
      expect(result).toContain("edge=curl");
      expect(result).toContain("zoom=0");
    });
  });

  describe("degradeGoogleCoverUrl", () => {
    it("меняет zoom=0 на zoom=1 (fallback при недоступности максимума)", () => {
      const url = "https://books.google.com/books/content?id=abc&zoom=0";
      expect(degradeGoogleCoverUrl(url)).toContain("zoom=1");
    });

    it("возвращает null для null/пустой строки", () => {
      expect(degradeGoogleCoverUrl(null)).toBeNull();
      expect(degradeGoogleCoverUrl("")).toBeNull();
    });

    it("не трогает чужие домены", () => {
      const url = "https://i.gr-assets.com/images/cover.jpg";
      expect(degradeGoogleCoverUrl(url)).toBe(url);
    });
  });

  describe("migrateBookCoversByIds", () => {
    it("переводит Google-обложку в CDN, запрашивая максимальный рендер (zoom=0)", async () => {
      mockFindMany.mockResolvedValueOnce([
        {
          id: 5,
          coverImageUrl: "https://books.google.com/books/content?id=abc&zoom=1",
        },
      ] as never);

      await migrateBookCoversByIds([5]);

      expect(mockExternalToCdnUrl).toHaveBeenCalledWith(
        "https://books.google.com/books/content?id=abc&zoom=0",
        730,
      );
      expect(mockUpdate).toHaveBeenCalledWith({
        where: { id: 5 },
        data: {
          coverImageUrl: "https://cdn.example.com/image-cache/google-hi.webp",
        },
      });
    });

    it("при недоступном zoom=0 откатывается на исходный URL", async () => {
      mockFindMany.mockResolvedValueOnce([
        {
          id: 7,
          coverImageUrl:
            "https://books.google.com/books/content?id=nogiga&zoom=1",
        },
      ] as never);

      await migrateBookCoversByIds([7]);

      // Первая попытка — максимальный рендер, вторая — исходный
      expect(mockExternalToCdnUrl).toHaveBeenCalledTimes(2);
      expect(mockExternalToCdnUrl).toHaveBeenLastCalledWith(
        "https://books.google.com/books/content?id=nogiga&zoom=1",
        730,
      );
      expect(mockUpdate).toHaveBeenCalledWith({
        where: { id: 7 },
        data: {
          coverImageUrl: "https://cdn.example.com/image-cache/google-lo.webp",
        },
      });
    });

    it("не обновляет книгу, если URL уже свой (CDN/локальный)", async () => {
      mockFindMany.mockResolvedValueOnce([
        {
          id: 9,
          coverImageUrl: "https://bookstrata.ru/img/image-cache/x.webp",
        },
        { id: 10, coverImageUrl: "/images/books/cover.webp" },
      ] as never);

      await migrateBookCoversByIds([9, 10]);

      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("пропускает книги без обложки и пустой список", async () => {
      mockFindMany.mockResolvedValueOnce([
        { id: 11, coverImageUrl: "" },
      ] as never);

      await migrateBookCoversByIds([11]);
      expect(mockUpdate).not.toHaveBeenCalled();

      mockFindMany.mockClear();
      await migrateBookCoversByIds([]);
      expect(mockFindMany).not.toHaveBeenCalled();
    });

    it("дедуплицирует bookIds и не падает при ошибке БД", async () => {
      mockFindMany.mockRejectedValueOnce(new Error("db down"));

      await expect(migrateBookCoversByIds([1, 1, 2])).resolves.toBeUndefined();
      expect(mockFindMany).toHaveBeenCalledWith({
        where: { id: { in: [1, 2] } },
        select: { id: true, coverImageUrl: true },
      });
    });
  });

  describe("migrateUrlsArray", () => {
    it("прогоняет каждый URL через миграцию", async () => {
      const result = await migrateUrlsArray([
        "https://external.example/1.jpg",
        "https://external.example/2.jpg",
      ]);
      expect(result).toHaveLength(2);
      expect(result[0]).toBe("https://cdn.example.com/image-cache/abc.webp");
      expect(mockExternalToCdnUrl).toHaveBeenCalledTimes(2);
    });

    it("пустой массив — без вызовов", async () => {
      const result = await migrateUrlsArray([]);
      expect(result).toEqual([]);
      expect(mockExternalToCdnUrl).not.toHaveBeenCalled();
    });
  });
});

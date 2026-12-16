// src/lib/shelfApi.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { apiClient } from "./api-client";
import { apiImportShelf, apiSetShelfStatus } from "./shelfApi";

vi.mock("./api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./api-client")>();
  return {
    ...actual,
    apiClient: {
      get: vi.fn(),
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    },
  };
});

const mockedPut = vi.mocked(apiClient.put);
const mockedPost = vi.mocked(apiClient.post);

const LONG_COVER = `https://example.com/${"a".repeat(600)}`;

describe("shelfApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedPut.mockResolvedValue({ bookId: 2595, status: "read", slug: null } as never);
    mockedPost.mockResolvedValue({ imported: 1 } as never);
  });

  describe("apiSetShelfStatus", () => {
    it("для числового ключа не отправляет book (серверу не нужен — только статус)", async () => {
      await apiSetShelfStatus("2595", "read", {
        title: "Книга",
        coverImageUrl: LONG_COVER,
        description: "Описание",
      });

      expect(mockedPut).toHaveBeenCalledWith("/shelf/books/2595", { status: "read" });
    });

    it("для строкового ключа отправляет book как есть, если поля в лимитах схемы", async () => {
      await apiSetShelfStatus("curated_1_123", "want_to_read", {
        title: "Книга",
        author: "Автор",
        coverImageUrl: "https://example.com/cover.jpg",
        description: "Описание",
      });

      expect(mockedPut).toHaveBeenCalledWith("/shelf/books/curated_1_123", {
        status: "want_to_read",
        book: {
          title: "Книга",
          author: "Автор",
          coverImageUrl: "https://example.com/cover.jpg",
          description: "Описание",
        },
      });
    });

    it("для строкового ключа выбрасывает coverImageUrl длиннее 500 (иначе сервер отвечает 400)", async () => {
      await apiSetShelfStatus("curated_1_123", "read", {
        title: "Книга",
        coverImageUrl: LONG_COVER,
      });

      const body = mockedPut.mock.calls[0][1] as { book?: Record<string, unknown> };
      expect(body.book).toEqual({ title: "Книга" });
    });

    it("для строкового ключа обрезает длинные текстовые поля до лимитов схемы", async () => {
      await apiSetShelfStatus("curated_1_123", "read", {
        title: "t".repeat(600),
        author: "a".repeat(400),
        genre: "g".repeat(300),
        description: "d".repeat(6000),
        slug: "s".repeat(400),
        externalId: "e".repeat(300),
      });

      const body = mockedPut.mock.calls[0][1] as { book: Record<string, string> };
      expect(body.book.title).toHaveLength(500);
      expect(body.book.author).toHaveLength(300);
      expect(body.book.genre).toHaveLength(200);
      expect(body.book.description).toHaveLength(5000);
      expect(body.book.slug).toHaveLength(300);
      expect(body.book.externalId).toHaveLength(200);
    });
  });

  describe("apiImportShelf", () => {
    it("не отправляет coverImageUrl длиннее 500 в items.book", async () => {
      await apiImportShelf(
        { curated_1_123: "read" },
        { curated_1_123: { title: "Книга", coverImageUrl: LONG_COVER } },
      );

      const body = mockedPost.mock.calls[0][1] as {
        items: Array<{ book?: Record<string, unknown> }>;
      };
      expect(body.items[0].book).toEqual({ title: "Книга" });
    });

    it("возвращает imported и skipped", async () => {
      mockedPost.mockResolvedValueOnce({ imported: 2, skipped: 3 } as never);

      const result = await apiImportShelf(
        { a: "read", b: "want_to_read" },
        { a: { title: "A" }, b: { title: "B" } },
      );

      expect(result).toEqual({ imported: 2, skipped: 3 });
    });

    it("передаёт skipExisting в тело запроса только когда опция включена", async () => {
      await apiImportShelf(
        { a: "read" },
        { a: { title: "A" } },
        {},
        {},
        {},
        { skipExisting: true },
      );
      expect(mockedPost.mock.calls[0][1]).toMatchObject({ skipExisting: true });

      mockedPost.mockClear();
      await apiImportShelf({ a: "read" }, { a: { title: "A" } });
      const body = mockedPost.mock.calls[0][1] as Record<string, unknown>;
      expect(body).not.toHaveProperty("skipExisting");
    });
  });
});

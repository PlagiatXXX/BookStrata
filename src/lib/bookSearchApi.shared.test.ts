import { describe, expect, it, vi } from "vitest";
import { apiClient } from "./api-client";
import {
  addBookFromGoogleBooks,
  batchAddBooksFromSearch,
  importFromLiveLib,
} from "./bookSearchApi";

vi.mock("./api-client", () => ({ apiClient: { post: vi.fn() } }));

const makeBooks = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    title: `Книга ${i + 1}`,
    author: "Автор",
    coverUrl: null,
    coverUrlLarge: null,
    openLibraryKey: `key-${i + 1}`,
  }));

interface BatchBook {
  title: string;
  author: string;
  coverImageUrl: string;
}

/** Тело пакетного POST в типизированном моке apiClient.post */
const batchBody = (data: unknown) => (data as { books: BatchBook[] }).books;

describe("Идентификатор издания при добавлении из поиска", () => {
  it("возвращает null при повторном добавлении", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ book: null });
    expect(
      await addBookFromGoogleBooks("list", {
        title: "Книга",
        author: "Автор",
        openLibraryKey: "key",
        coverUrl: "/cover",
        coverUrlLarge: null,
      }),
    ).toBeNull();
  });
  it("одиночный выбор и пакетная отправка передают одну и ту же пару источника и ID", async () => {
    const book = {
      title: "Книга",
      author: "Автор",
      coverUrl: null,
      coverUrlLarge: null,
      openLibraryKey: "display-key",
      externalId: "OL123M",
      source: "open_library" as const,
    };
    vi.mocked(apiClient.post).mockResolvedValue({
      book: { id: 5 },
      results: [],
    });
    await addBookFromGoogleBooks("list", book);
    await batchAddBooksFromSearch("list", [book]);
    const edition = expect.objectContaining({
      source: "open_library",
      externalId: "OL123M",
    });
    expect(apiClient.post).toHaveBeenCalledWith(
      "/tier-lists/list/books/search",
      edition,
    );
    expect(apiClient.post).toHaveBeenCalledWith("/tier-lists/list/books", {
      books: [edition],
    });
  });
});

describe("Пакетное добавление книг в тир-лист чанками", () => {
  it("режет пакет из 120 книг на чанки по 50 и агрегирует результаты", async () => {
    vi.mocked(apiClient.post).mockClear();
    let nextId = 0;
    vi.mocked(apiClient.post).mockImplementation(async (_url, data) => ({
      results: batchBody(data).map((b) => ({
        book: {
          id: ++nextId,
          title: b.title,
          author: b.author,
          coverImageUrl: b.coverImageUrl,
        },
      })),
    }));

    const added = await batchAddBooksFromSearch("list", makeBooks(120));

    const sizes = vi
      .mocked(apiClient.post)
      .mock.calls.filter(([url]) => url === "/tier-lists/list/books")
      .map(([, body]) => (body as { books: unknown[] }).books.length);
    expect(sizes).toEqual([50, 50, 20]);
    expect(added).toHaveLength(120);
    expect(added[0]).toMatchObject({ id: 1, title: "Книга 1" });
    expect(added[119]).toMatchObject({ id: 120, title: "Книга 120" });
  });

  it("пробрасывает ошибку чанка вместе с уже добавленными книгами", async () => {
    let call = 0;
    vi.mocked(apiClient.post).mockImplementation(async (_url, data) => {
      call++;
      if (call === 3) throw new Error("Сервер недоступен");
      return {
        results: batchBody(data).map((b, i) => ({
          book: {
            id: call * 1000 + i,
            title: b.title,
            author: b.author,
            coverImageUrl: b.coverImageUrl,
          },
        })),
      };
    });

    const error = await batchAddBooksFromSearch("list", makeBooks(120)).catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe("Сервер недоступен");
    expect(
      (error as Error & { addedBooks?: unknown[] }).addedBooks,
    ).toHaveLength(100);
  });
});

describe("Импорт из LiveLib — флаг неполного результата", () => {
  it("возвращает truncated из ответа бэкенда", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      books: [],
      username: "reader",
      truncated: true,
    });
    await expect(importFromLiveLib("reader")).resolves.toEqual({
      books: [],
      truncated: true,
    });
  });

  it("без флага в ответе считает результат полным", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      books: [],
      username: "reader",
    });
    await expect(importFromLiveLib("reader")).resolves.toEqual({
      books: [],
      truncated: false,
    });
  });
});

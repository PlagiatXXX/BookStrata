import { describe, it, expect, vi, beforeEach } from "vitest";
import type { LiveLibBook } from "./bookSearchApi";
import {
  LIVE_LIB_SHELF_CHUNK_SIZE,
  LiveLibShelfImportError,
  importLiveLibBooksToShelf,
  liveLibBookToShelfItem,
} from "./liveLibShelfImport";
import { apiImportShelf } from "./shelfApi";

vi.mock("./shelfApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./shelfApi")>();
  return {
    ...actual,
    apiImportShelf: vi.fn(),
  };
});

const mockedImport = vi.mocked(apiImportShelf);

function liveLibBook(overrides: Partial<LiveLibBook> = {}): LiveLibBook {
  return {
    openLibraryKey: "livelib:/book/1",
    title: "Дюна",
    author: "Фрэнк Герберт",
    coverUrl: "https://example.com/cover.jpg",
    coverUrlLarge: "https://example.com/cover-lg.jpg",
    shelfStatus: "read",
    ...overrides,
  };
}

describe("liveLibBookToShelfItem", () => {
  it("маппит read → read, wish → want_to_read", () => {
    expect(liveLibBookToShelfItem(liveLibBook({ shelfStatus: "read" }))).toMatchObject({
      status: "read",
    });
    expect(
      liveLibBookToShelfItem(liveLibBook({ shelfStatus: "want_to_read" })),
    ).toMatchObject({ status: "want_to_read" });
  });

  it("передаёт книгу в ShelfBookData с крупной обложкой и без пустого автора", () => {
    expect(
      liveLibBookToShelfItem(
        liveLibBook({
          title: "Дюна",
          author: "",
          coverUrl: "https://example.com/small.jpg",
          coverUrlLarge: "https://example.com/large.jpg",
        }),
      ),
    ).toEqual({
      bookKey: "livelib:/book/1",
      status: "read",
      book: {
        title: "Дюна",
        author: undefined,
        coverImageUrl: "https://example.com/large.jpg",
      },
    });
  });

  it("без крупной обложки берёт обычную", () => {
    const item = liveLibBookToShelfItem(
      liveLibBook({ coverUrlLarge: null, coverUrl: "https://example.com/small.jpg" }),
    );
    expect(item.book.coverImageUrl).toBe("https://example.com/small.jpg");
  });
});

describe("importLiveLibBooksToShelf", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedImport.mockResolvedValue({ imported: 1, skipped: 0 });
  });

  it("отправляет книги чанками и суммирует imported/skipped", async () => {
    const books = Array.from({ length: 250 }, (_, i) =>
      liveLibBook({ openLibraryKey: `livelib:/book/${i}`, title: `Книга ${i}` }),
    );
    mockedImport
      .mockResolvedValueOnce({ imported: 100, skipped: 0 })
      .mockResolvedValueOnce({ imported: 95, skipped: 5 })
      .mockResolvedValueOnce({ imported: 50, skipped: 0 });

    const result = await importLiveLibBooksToShelf(books);

    expect(mockedImport).toHaveBeenCalledTimes(3);
    expect(mockedImport.mock.calls[0][0]).toHaveProperty("livelib:/book/0");
    expect(mockedImport.mock.calls[2][0]).toHaveProperty("livelib:/book/249");
    for (const call of mockedImport.mock.calls) {
      expect(call[5]).toEqual({ skipExisting: true });
    }
    expect(result).toEqual({ imported: 245, skipped: 5 });
  });

  it("уважает переданный размер чанка и сообщает прогресс", async () => {
    const books = Array.from({ length: 5 }, (_, i) =>
      liveLibBook({ openLibraryKey: `livelib:/book/${i}` }),
    );
    mockedImport.mockResolvedValue({ imported: 1, skipped: 0 });
    const onProgress = vi.fn();

    await importLiveLibBooksToShelf(books, { chunkSize: 2, onProgress });

    expect(mockedImport).toHaveBeenCalledTimes(3);
    expect(onProgress.mock.calls).toEqual([
      [2, 5],
      [4, 5],
      [5, 5],
    ]);
  });

  it("по умолчанию режет по LIVE_LIB_SHELF_CHUNK_SIZE", () => {
    expect(LIVE_LIB_SHELF_CHUNK_SIZE).toBe(100);
  });

  it("при ошибке чанка бросает LiveLibShelfImportError с частичным итогом", async () => {
    const books = Array.from({ length: 5 }, (_, i) =>
      liveLibBook({ openLibraryKey: `livelib:/book/${i}` }),
    );
    mockedImport
      .mockResolvedValueOnce({ imported: 2, skipped: 1 })
      .mockRejectedValueOnce(new Error("Сервер недоступен"));

    const error = await importLiveLibBooksToShelf(books, { chunkSize: 3 }).catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(LiveLibShelfImportError);
    expect((error as LiveLibShelfImportError).message).toBe(
      "Сервер недоступен",
    );
    expect((error as LiveLibShelfImportError).partial).toEqual({
      imported: 2,
      skipped: 1,
    });
  });
});

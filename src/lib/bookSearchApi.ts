import { apiClient } from "./api-client";
import { createLogger } from "./logger";

const bookSearchLogger = createLogger("BookSearch", { color: "yellow" });

export interface OpenLibraryBook {
  slug?: string | null;
  openLibraryKey: string;
  /** Источник внешнего ID книги (Фаза 2.1): google_books | open_library | livelib | bookstrata */
  source?: "google_books" | "open_library" | "livelib" | "bookstrata";
  /** ID книги в источнике (volumeId / OpenLibrary key / LiveLib id / BookStrata book id) */
  externalId?: string;
  title: string;
  author: string;
  coverUrl: string | null;
  coverUrlLarge: string | null;
  publishYear?: number;
  numberOfPages?: number;
  subjects?: string[];
  /** Статус книги в источнике (только LiveLib-импорт): read → «Прочитано», want_to_read → «Хочу прочитать» */
  shelfStatus?: "read" | "want_to_read";
}

export async function searchGoogleBooks(
  query: string,
  startIndex = 0,
): Promise<OpenLibraryBook[]> {
  if (!query || query.length < 2) return [];

  try {
    bookSearchLogger.info("Поиск книг через backend API", {
      query,
      startIndex,
    });
    const result = await apiClient.get<{ books: OpenLibraryBook[] }>(
      "/books/search",
      { q: query, startIndex },
    );
    bookSearchLogger.info("Поиск книг завершён", {
      count: result.books.length,
    });
    return result.books;
  } catch (err) {
    if (err instanceof Error) {
      bookSearchLogger.error(err, { action: "searchGoogleBooks", query });
    }
    throw err;
  }
}

type SearchBookResult = {
  id: number;
  title: string;
  author: string | null;
  coverImageUrl: string;
};

export async function addBookFromGoogleBooks(
  tierListId: string,
  book: OpenLibraryBook,
): Promise<SearchBookResult | null> {
  try {
    bookSearchLogger.info("Добавление книги из поиска в тир-лист", {
      tierListId,
      title: book.title,
    });
    const result = await apiClient.post<{ book: SearchBookResult | null }>(
      `/tier-lists/${tierListId}/books/search`,
      {
        externalId: book.externalId ?? book.openLibraryKey,
        source: book.source ?? "google_books",
        title: book.title,
        author: book.author,
        coverUrl: book.coverUrlLarge || book.coverUrl,
      },
    );
    if (result.book === null) return null;
    if (!result.book) throw new Error("Book was not returned from server");
    bookSearchLogger.info("Книга добавлена из поиска", {
      tierListId,
      bookId: result.book.id,
    });
    return result.book;
  } catch (err) {
    if (err instanceof Error) {
      bookSearchLogger.error(err, {
        action: "addBookFromGoogleBooks",
        tierListId,
        title: book.title,
      });
    }
    throw err;
  }
}

type AddedBook = {
  id: number;
  title: string;
  author: string | null;
  coverImageUrl: string;
};

/**
 * Размер чанка пакетного добавления. Один большой POST с сотнями книг
 * не укладывается в таймаут транзакции на бэке — режем на части.
 */
export const BATCH_ADD_CHUNK_SIZE = 50;

/**
 * Ошибка пакетного добавления с уже добавленными книгами: чанки идут
 * последовательно и идемпотентны, поэтому предыдущие остаются в силе.
 */
export class BatchAddError extends Error {
  public readonly addedBooks: AddedBook[];

  constructor(message: string, addedBooks: AddedBook[]) {
    super(message);
    this.name = "BatchAddError";
    this.addedBooks = addedBooks;
  }
}

export async function batchAddBooksFromSearch(
  tierListId: string,
  books: OpenLibraryBook[],
): Promise<AddedBook[]> {
  bookSearchLogger.info("Пакетное добавление книг в тир-лист", {
    tierListId,
    count: books.length,
  });
  if (books.length === 0) return [];

  const addedBooks: AddedBook[] = [];

  for (let start = 0; start < books.length; start += BATCH_ADD_CHUNK_SIZE) {
    const chunk = books.slice(start, start + BATCH_ADD_CHUNK_SIZE);
    try {
      const result = await apiClient.post<{
        results: Array<{ book: AddedBook }>;
      }>(`/tier-lists/${tierListId}/books`, {
        books: chunk.map((b) => ({
          externalId: b.externalId ?? b.openLibraryKey,
          source: b.source,
          title: b.title,
          author: b.author,
          coverImageUrl: b.coverUrlLarge || b.coverUrl || "",
        })),
      });
      addedBooks.push(...(result.results?.map((r) => r.book) ?? []));
    } catch (err) {
      bookSearchLogger.error(err as Error, {
        action: "batchAddBooksFromSearch",
        tierListId,
        chunk: Math.floor(start / BATCH_ADD_CHUNK_SIZE) + 1,
        addedBefore: addedBooks.length,
      });
      throw new BatchAddError(
        err instanceof Error ? err.message : "Не удалось добавить книги",
        addedBooks,
      );
    }
  }

  bookSearchLogger.info("Книги успешно добавлены", {
    tierListId,
    count: addedBooks.length,
  });
  return addedBooks;
}

export async function searchOpenLibraryBooks(
  query: string,
): Promise<OpenLibraryBook[]> {
  if (!query || query.length < 2) return [];

  try {
    bookSearchLogger.info("Поиск книг в Open Library", { query });
    const result = await apiClient.get<{ books: OpenLibraryBook[] }>(
      "/books/search",
      { q: query },
    );
    bookSearchLogger.info("Поиск в Open Library завершён", {
      count: result.books.length,
    });
    return result.books;
  } catch (err) {
    if (err instanceof Error) {
      bookSearchLogger.error(err, { action: "searchOpenLibraryBooks", query });
    }
    throw err;
  }
}

export interface LiveLibBook {
  openLibraryKey: string;
  title: string;
  author: string;
  coverUrl: string | null;
  coverUrlLarge: string | null;
  source?: "livelib";
  externalId?: string;
  /** Статус полки, куда книгу нужно положить: read → «Прочитано», want_to_read → «Хочу прочитать» */
  shelfStatus?: "read" | "want_to_read";
}

export interface LiveLibImportResult {
  books: LiveLibBook[];
  /** True, если бэкенд не дочитал все страницы (лимит, дедлайн, ошибка страницы) */
  truncated: boolean;
}

export async function importFromLiveLib(
  username: string,
  forceRefresh?: boolean,
): Promise<LiveLibImportResult> {
  bookSearchLogger.info("Импорт книг из LiveLib", { username, forceRefresh });
  try {
    const result = await apiClient.post<{
      books: LiveLibBook[];
      username: string;
      truncated?: boolean;
    }>("/books/livelib-import", { username, forceRefresh });
    bookSearchLogger.info("Импорт из LiveLib завершён", {
      username,
      count: result.books.length,
      truncated: result.truncated === true,
    });
    return { books: result.books, truncated: result.truncated === true };
  } catch (err) {
    if (err instanceof Error) {
      bookSearchLogger.error(err, { action: "importFromLiveLib", username });
    }
    throw err;
  }
}

export async function addBookFromOpenLibrary(
  tierListId: string,
  book: OpenLibraryBook,
): Promise<SearchBookResult | null> {
  try {
    bookSearchLogger.info("Добавление книги из Open Library", {
      tierListId,
      title: book.title,
    });
    const result = await apiClient.post<{ book: SearchBookResult | null }>(
      `/tier-lists/${tierListId}/books/search`,
      {
        externalId: book.openLibraryKey,
        source: "open_library",
        title: book.title,
        author: book.author,
        coverUrl: book.coverUrlLarge || book.coverUrl,
      },
    );
    if (result.book === null) return null;
    bookSearchLogger.info("Книга добавлена из Open Library", {
      tierListId,
      bookId: result.book.id,
    });
    return result.book;
  } catch (err) {
    if (err instanceof Error) {
      bookSearchLogger.error(err, {
        action: "addBookFromOpenLibrary",
        tierListId,
        title: book.title,
      });
    }
    throw err;
  }
}

/**
 * Поиск книг по каталогу BookStrata (site-search).
 * Возвращает книги в формате OpenLibraryBook с source='bookstrata'.
 */
export async function searchSiteBooks(
  query: string,
  limit = 10,
): Promise<OpenLibraryBook[]> {
  if (!query || query.length < 2) return [];

  try {
    bookSearchLogger.info("Поиск книг на сайте", { query, limit });
    const result = await apiClient.get<{ books: OpenLibraryBook[] }>(
      "/books/site-search",
      { q: query, limit },
    );
    bookSearchLogger.info("Поиск на сайте завершён", {
      count: result.books.length,
    });
    return result.books;
  } catch (err) {
    if (err instanceof Error) {
      bookSearchLogger.error(err, { action: "searchSiteBooks", query });
    }
    throw err;
  }
}

/**
 * Линковка существующих каталоговых книг к тир-листу по bookId.
 * Используется для книг с source='bookstrata' — книга уже в каталоге,
 * создаём только BookPlacement.
 */
export async function linkSiteBooksToTierList(
  tierListId: string,
  bookIds: number[],
): Promise<
  Array<{
    id: number;
    title: string;
    author: string | null;
    coverImageUrl: string;
  }>
> {
  if (bookIds.length === 0) return [];

  try {
    bookSearchLogger.info("Линковка site-книг к тир-листу", {
      tierListId,
      bookIds,
    });
    const result = await apiClient.post<{
      results: Array<{
        book: {
          id: number;
          title: string;
          author: string | null;
          coverImageUrl: string;
        };
      }>;
    }>(`/tier-lists/${tierListId}/link-books`, { bookIds });
    const linkedBooks = result.results?.map((r) => r.book) ?? [];
    bookSearchLogger.info("Site-книги привязаны", {
      tierListId,
      count: linkedBooks.length,
    });
    return linkedBooks;
  } catch (err) {
    if (err instanceof Error) {
      bookSearchLogger.error(err, {
        action: "linkSiteBooksToTierList",
        tierListId,
        bookIds,
      });
    }
    throw err;
  }
}

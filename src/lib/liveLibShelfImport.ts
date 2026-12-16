import type { LiveLibBook } from "./bookSearchApi";
import {
  apiImportShelf,
  type ShelfBookData,
  type ShelfImportResult,
  type ShelfState,
} from "./shelfApi";

/**
 * Размер чанка импорта LiveLib на полку. Бэкенд принимает до 1000 книг
 * за запрос, но каждая книга — find-or-create в каталоге: режем, чтобы
 * запрос предсказуемо укладывался в таймаут и был прогресс.
 */
export const LIVE_LIB_SHELF_CHUNK_SIZE = 100;

/** Ошибка импорта на полку с итогом уже обработанных чанков */
export class LiveLibShelfImportError extends Error {
  public readonly partial: ShelfImportResult;

  constructor(message: string, partial: ShelfImportResult) {
    super(message);
    this.name = "LiveLibShelfImportError";
    this.partial = partial;
  }
}

export interface LiveLibShelfItem {
  bookKey: string;
  status: "read" | "want_to_read";
  book: ShelfBookData;
}

/** LiveLib-книга → элемент импорта полки (read → «Прочитано», wish → «Хочу прочитать») */
export function liveLibBookToShelfItem(book: LiveLibBook): LiveLibShelfItem {
  return {
    bookKey: book.openLibraryKey,
    status: book.shelfStatus === "want_to_read" ? "want_to_read" : "read",
    book: {
      title: book.title,
      author: book.author || undefined,
      coverImageUrl: book.coverUrlLarge || book.coverUrl || undefined,
    },
  };
}

export interface ImportLiveLibOptions {
  chunkSize?: number;
  onProgress?: (done: number, total: number) => void;
}

/**
 * Импортировать выбранные книги LiveLib на полку чанками.
 * Существующие книги на полке пропускаются (skipExisting) — их статусы не меняются.
 */
export async function importLiveLibBooksToShelf(
  books: LiveLibBook[],
  options?: ImportLiveLibOptions,
): Promise<ShelfImportResult> {
  const chunkSize = options?.chunkSize ?? LIVE_LIB_SHELF_CHUNK_SIZE;
  let imported = 0;
  let skipped = 0;

  for (let start = 0; start < books.length; start += chunkSize) {
    const chunk = books.slice(start, start + chunkSize);
    const state: ShelfState = {};
    const meta: Record<string, ShelfBookData> = {};
    for (const book of chunk) {
      const item = liveLibBookToShelfItem(book);
      state[item.bookKey] = item.status;
      meta[item.bookKey] = item.book;
    }

    try {
      const result = await apiImportShelf(state, meta, {}, {}, {}, {
        skipExisting: true,
      });
      imported += result.imported;
      skipped += result.skipped;
      options?.onProgress?.(Math.min(start + chunkSize, books.length), books.length);
    } catch (err) {
      throw new LiveLibShelfImportError(
        err instanceof Error ? err.message : "Не удалось добавить книги на полку",
        { imported, skipped },
      );
    }
  }

  return { imported, skipped };
}

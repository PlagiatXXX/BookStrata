import type { ShelfState, SlugShelfState } from "./shelfApi";
import type { Book } from "@/types";

type Identity = {
  id?: string | number;
  catalogId?: number;
  openLibraryKey?: string;
  slug?: string | null;
  source?: string | null;
  externalId?: string | null;
};

export function editionKey(book?: Identity) {
  return book?.source && book.source !== "bookstrata" && book.source !== "local" && book.externalId
    ? `${book.source}:${book.externalId}` : undefined;
}

export function shelfBookKey(book: Identity) {
  if (book.source === "bookstrata" && book.externalId) return book.externalId;
  return String(book.catalogId ?? book.id ?? editionKey(book) ?? book.openLibraryKey ?? "");
}

export function shelfStatusFor(shelf: ShelfState, slugShelf: SlugShelfState, id: string, book?: Identity) {
  const edition = editionKey(book);
  return shelf[id] ?? (book?.slug ? slugShelf?.[book.slug] : null) ??
    (edition ? slugShelf?.[edition] : null) ?? null;
}

export function collectionShelf(books: Record<string, Book> | null | undefined, shelf: ShelfState, slugShelf: SlugShelfState) {
  const result: ShelfState = {};
  for (const book of Object.values(books ?? {})) {
    const status = shelfStatusFor(shelf, slugShelf, shelfBookKey(book), book);
    if (status) result[book.id] = status;
  }
  return result;
}

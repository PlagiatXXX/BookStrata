import { describe, it, expect } from "vitest";
import type { ShelfBookEntry } from "@/lib/shelfApi";
import { applyReorderToEntries } from "./shelfOrder";

function entry(
  bookId: number,
  status: ShelfBookEntry["status"],
  extra: Partial<ShelfBookEntry> = {},
): ShelfBookEntry {
  return {
    bookId,
    status,
    plannedStartAt: null,
    readingSessions: [],
    book: {
      id: bookId,
      title: `Книга ${bookId}`,
      author: null,
      authorSlug: null,
      coverImageUrl: "",
      genre: null,
      description: null,
      slug: null,
      pageCount: null,
      series: null,
    },
    ...extra,
  };
}

describe("applyReorderToEntries", () => {
  const entries = [
    entry(1, "read", { sortOrder: 0, statusSortOrder: 1 }),
    entry(2, "want_to_read", { sortOrder: 1, statusSortOrder: 0 }),
    entry(3, "read", { sortOrder: 2, statusSortOrder: 0 }),
    entry(4, "want_to_read", { sortOrder: 3, statusSortOrder: 1 }),
  ];

  it("во вкладке статуса меняет только statusSortOrder/statusRowStart, не переставляя «Все книги»", () => {
    const next = applyReorderToEntries(entries, {
      bookIds: [3, 1],
      status: "read",
      rowStartIds: [3],
    });

    // Порядок массива (он же порядок «Всех книг») не изменился
    expect(next.map((e) => e.bookId)).toEqual([1, 2, 3, 4]);
    expect(next.find((e) => e.bookId === 3)?.statusSortOrder).toBe(0);
    expect(next.find((e) => e.bookId === 1)?.statusSortOrder).toBe(1);
    expect(next.find((e) => e.bookId === 3)?.statusRowStart).toBe(true);
    expect(next.find((e) => e.bookId === 1)?.statusRowStart).toBe(false);
    // Чужие статусы и глобальные поля не тронуты
    expect(next.find((e) => e.bookId === 2)).toEqual(entries[1]);
    expect(next.find((e) => e.bookId === 3)?.sortOrder).toBe(2);
    expect(next.find((e) => e.bookId === 3)?.rowStart).toBeUndefined();
  });

  it("без статуса («Все книги») меняет порядок и sortOrder/rowStart, не трогая statusSortOrder", () => {
    const next = applyReorderToEntries(entries, {
      bookIds: [4, 1],
      rowStartIds: [4],
    });

    expect(next.map((e) => e.bookId)).toEqual([4, 1, 2, 3]);
    expect(next[0]).toMatchObject({
      sortOrder: 0,
      rowStart: true,
      statusSortOrder: 1,
    });
    expect(next[1]).toMatchObject({
      sortOrder: 1,
      rowStart: false,
      statusSortOrder: 1,
    });
    expect(next[2]).toMatchObject({ statusSortOrder: 0, rowStart: false });
    expect(next[3]).toMatchObject({ statusSortOrder: 0, rowStart: false });
  });

  it("игнорирует чужие id и дубли, недостающие книги дописывает в конец", () => {
    const next = applyReorderToEntries(entries, {
      bookIds: [999, 2, 2, 1],
      rowStartIds: [],
    });

    expect(next.map((e) => e.bookId)).toEqual([2, 1, 3, 4]);
  });

  it("во вкладке статуса игнорирует чужие id и дописывает недостающие книги статуса", () => {
    const next = applyReorderToEntries(entries, {
      bookIds: [999, 3],
      status: "read",
      rowStartIds: [],
    });

    expect(next.find((e) => e.bookId === 3)?.statusSortOrder).toBe(0);
    expect(next.find((e) => e.bookId === 1)?.statusSortOrder).toBe(1);
    expect(next.map((e) => e.bookId)).toEqual([1, 2, 3, 4]);
  });
});

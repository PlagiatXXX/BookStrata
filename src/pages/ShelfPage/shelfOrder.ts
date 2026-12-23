import type { ShelfBookEntry, ShelfStatus } from "@/lib/shelfApi";

export interface ShelfReorderPayload {
  bookIds: number[];
  status?: ShelfStatus;
  rowStartIds: number[];
}

/**
 * Optimistic-копия серверного reorderShelf. Вкладки независимы:
 * - без status: «Все книги» — меняет порядок массива, sortOrder и rowStart;
 * - со status: меняет только statusSortOrder и statusRowStart у книг статуса;
 *   порядок массива (порядок «Всех книг») и чужие записи не трогает.
 */
export function applyReorderToEntries(
  entries: readonly ShelfBookEntry[],
  { bookIds, status, rowStartIds }: ShelfReorderPayload,
): ShelfBookEntry[] {
  const rowStartSet = new Set(rowStartIds);

  if (!status) {
    const byId = new Map(entries.map((entry) => [Number(entry.bookId), entry]));
    const existing = new Set(byId.keys());
    const seen = new Set<number>();
    const orderedIds = [
      ...bookIds.filter((id) => existing.has(id) && !seen.has(id) && seen.add(id)),
      ...entries.map((entry) => Number(entry.bookId)).filter((id) => !seen.has(id)),
    ];
    return orderedIds.map((id, index) => ({
      ...byId.get(id)!,
      sortOrder: index,
      rowStart: rowStartSet.has(id),
    }));
  }

  const scoped = entries.filter((entry) => entry.status === status);
  const existing = new Set(scoped.map((entry) => Number(entry.bookId)));
  const seen = new Set<number>();
  const orderedIds = [
    ...bookIds.filter((id) => existing.has(id) && !seen.has(id) && seen.add(id)),
    ...scoped.map((entry) => Number(entry.bookId)).filter((id) => !seen.has(id)),
  ];
  const nextOrder = new Map(orderedIds.map((id, index) => [id, index]));
  return entries.map((entry) => {
    if (entry.status !== status) return entry;
    const id = Number(entry.bookId);
    return {
      ...entry,
      statusSortOrder: nextOrder.get(id) ?? entry.statusSortOrder ?? null,
      statusRowStart: rowStartSet.has(id),
    };
  });
}

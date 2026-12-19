import { useReducer, useEffect, useRef, useMemo } from "react";
import type { DragEndEvent } from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import type { TierListData, Tier, Book } from "@/types";
import { UNRANKED_AREA_ID } from "@/constants/dnd";
import { createLogger } from "@/lib/logger";
import { getDragEndAction } from "@/utils/dragDrop";

// Логгер для хука useTierList
const tierListHookLogger = createLogger("UseTierList", { color: "purple" });

export type Action =
  | { type: "SET_STATE"; payload: TierListData }
  | { type: "SET_TITLE"; payload: string }
  | { type: "ADD_ROW"; payload: { id: string; title: string; color: string } }
  | { type: "REMOVE_ROW"; payload: string }
  | {
      type: "REORDER_ITEMS";
      payload: {
        sourceContainer: string;
        destContainer: string;
        sourceIndex: number;
        destIndex: number;
      };
    }
  | { type: "REORDER_TIERS"; payload: { activeId: string; overId: string } }
  | { type: "CLEAR_ROWS" }
  | {
      type: "UPDATE_TIER_SETTINGS";
      payload: {
        tierId: string;
        settings: Partial<Omit<Tier, "id" | "bookIds">>;
      };
    }
  | { type: "ADD_BOOKS"; payload: { newBooks: Book[] } }
  | { type: "DELETE_BOOK"; payload: { bookId: string } }
  | {
      type: "RESTORE_BOOK";
      payload: {
        book: Book;
        containerId: string | null;
        index: number;
      };
    }
  | { type: "UPDATE_BOOK"; payload: { bookId: string; updates: Partial<Book> } }
  | { type: "REPLACE_BOOK_IDS"; payload: import('@/lib/tierListApi').BookReplacement[] }
  | { type: "REPLACE_TIER_IDS"; payload: { tempId: string; realId: string }[] }
  | { type: "CLEAR_DELETED_BOOK_IDS" }
  | { type: "CLEAR_DELETED_TIER_IDS"; payload: number[] }
  | { type: "PRUNE_MISSING_BOOKS"; payload: number[] }
  | {
      type: "MOVE_BOOK_TO_CONTAINER";
      payload: { bookId: string; destContainer: string };
    };

function removeBookIdsFromContainers(
  state: TierListData,
  idsToRemove: Set<string>,
): Pick<TierListData, "books" | "tiers" | "unrankedBookIds"> {
  const newBooks = { ...state.books };
  for (const id of idsToRemove) {
    delete newBooks[id];
  }

  const newTiers = { ...state.tiers };
  let tiersChanged = false;
  Object.keys(newTiers).forEach((tierId) => {
    const tier = newTiers[tierId];
    if (tier.bookIds.some((id) => idsToRemove.has(id))) {
      newTiers[tierId] = {
        ...tier,
        bookIds: tier.bookIds.filter((id) => !idsToRemove.has(id)),
      };
      tiersChanged = true;
    }
  });

  const newUnrankedBookIds = state.unrankedBookIds.filter(
    (id) => !idsToRemove.has(id),
  );
  const unrankedChanged =
    newUnrankedBookIds.length !== state.unrankedBookIds.length;

  return {
    books: newBooks,
    tiers: tiersChanged ? newTiers : state.tiers,
    unrankedBookIds: unrankedChanged
      ? newUnrankedBookIds
      : state.unrankedBookIds,
  };
}

const tierListReducer = (state: TierListData, action: Action): TierListData => {
  switch (action.type) {
    case "SET_STATE":
      return action.payload;

    case "ADD_ROW": {
      const newTier: Tier = {
        id: action.payload.id,
        title: action.payload.title,
        color: action.payload.color,
        bookIds: [],
        // Высота не задана — блок по высоте контента (CSS min-height),
        // выше можно сделать слайдером «Высота» в настройках блока
        labelSize: "md",
      };
      return {
        ...state,
        tiers: { ...state.tiers, [newTier.id]: newTier },
        tierOrder: [...state.tierOrder, newTier.id],
      };
    }

    case "SET_TITLE":
      // Guard: Return current state if title is unchanged to prevent redundant re-renders
      if (state.title === action.payload) return state;
      return { ...state, title: action.payload };

    case "REMOVE_ROW": {
      const tierIdToRemove = action.payload;
      const tierToRemove = state.tiers[tierIdToRemove];
      if (!tierToRemove) return state;

      const booksToUnrank = tierToRemove.bookIds;
      const newUnrankedBookIds = Array.from(
        new Set([...state.unrankedBookIds, ...booksToUnrank]),
      );
      const newTiers = { ...state.tiers };
      delete newTiers[tierIdToRemove];

      const newTierOrder = state.tierOrder.filter(
        (id) => id !== tierIdToRemove,
      );

      // Отслеживаем удаление реального тира (не временного)
      const newDeletedTierIds = [...(state.deletedTierIds || [])];
      if (!tierIdToRemove.startsWith("tier-")) {
        const numericId = parseInt(tierIdToRemove, 10);
        if (!isNaN(numericId)) {
          newDeletedTierIds.push(numericId);
        }
      }

      return {
        ...state,
        tiers: newTiers,
        tierOrder: newTierOrder,
        unrankedBookIds: newUnrankedBookIds,
        deletedTierIds: newDeletedTierIds,
      };
    }

    case "REORDER_ITEMS": {
      const { sourceContainer, destContainer, sourceIndex, destIndex } =
        action.payload;

      // Guard: Return current state if position hasn't changed
      if (sourceContainer === destContainer && sourceIndex === destIndex) {
        return state;
      }

      // --- Сценарий 1: Перемещение внутри ОДНОГО контейнера ---
      if (sourceContainer === destContainer) {
        if (sourceContainer === UNRANKED_AREA_ID) {
          const newUnrankedBookIds = arrayMove(
            state.unrankedBookIds,
            sourceIndex,
            destIndex,
          );
          return { ...state, unrankedBookIds: newUnrankedBookIds };
        }
        const tier = state.tiers[sourceContainer];
        const newBookIds = arrayMove(tier.bookIds, sourceIndex, destIndex);
        return {
          ...state,
          tiers: {
            ...state.tiers,
            [sourceContainer]: { ...tier, bookIds: newBookIds },
          },
        };
      }

      // --- Сценарий 2: Перемещение между РАЗНЫМИ контейнерами ---
      const sourceIsUnranked = sourceContainer === UNRANKED_AREA_ID;
      const destIsUnranked = destContainer === UNRANKED_AREA_ID;
      const newTiers = { ...state.tiers };
      const newUnrankedBookIds = [...state.unrankedBookIds];
      let movedItem;
      if (sourceIsUnranked) {
        [movedItem] = newUnrankedBookIds.splice(sourceIndex, 1);
      } else {
        const sourceTierBookIds = [...newTiers[sourceContainer].bookIds];
        [movedItem] = sourceTierBookIds.splice(sourceIndex, 1);
        newTiers[sourceContainer] = {
          ...newTiers[sourceContainer],
          bookIds: sourceTierBookIds,
        };
      }
      if (!movedItem) return state;
      if (destIsUnranked) {
        newUnrankedBookIds.splice(destIndex, 0, movedItem);
      } else {
        const destTierBookIds = [...newTiers[destContainer].bookIds];
        destTierBookIds.splice(destIndex, 0, movedItem);
        newTiers[destContainer] = {
          ...newTiers[destContainer],
          bookIds: destTierBookIds,
        };
      }

      return {
        ...state,
        tiers: newTiers,
        unrankedBookIds: newUnrankedBookIds,
      };
    }

    case "CLEAR_ROWS": {
      const booksInTiers = Object.values(state.tiers).flatMap(
        (tier) => tier.bookIds,
      );
      const newUnrankedBookIds = Array.from(
        new Set([...state.unrankedBookIds, ...booksInTiers]),
      );
      return {
        ...state,
        tiers: {},
        tierOrder: [],
        unrankedBookIds: newUnrankedBookIds,
      };
    }

    case "UPDATE_TIER_SETTINGS": {
      const { tierId, settings } = action.payload;
      const tier = state.tiers[tierId];
      if (!tier) return state;

      // Guard: Check if any setting actually changed to maintain referential integrity
      const hasChanges = Object.entries(settings).some(
        ([key, value]) =>
          tier[key as keyof Omit<Tier, "id" | "bookIds">] !== value,
      );

      if (!hasChanges) return state;

      return {
        ...state,
        tiers: {
          ...state.tiers,
          [tierId]: { ...tier, ...settings },
        },
      };
    }

    case "REORDER_TIERS": {
      const { activeId, overId } = action.payload;
      // Guard: Return current state if same tier or indices match
      if (activeId === overId) return state;

      const oldIndex = state.tierOrder.indexOf(activeId);
      const newIndex = state.tierOrder.indexOf(overId);
      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) {
        return state;
      }
      const newTierOrder = arrayMove(state.tierOrder, oldIndex, newIndex);
      return {
        ...state,
        tierOrder: newTierOrder,
      };
    }

    case "ADD_BOOKS": {
      const { newBooks } = action.payload;
      if (newBooks.length === 0) return state;

      // У разных изданий могут совпадать название и автор.
      const existingIds = new Set(Object.keys(state.books));

      const uniqueNewBooks = newBooks.filter((book) => {
        if (existingIds.has(book.id)) return false;
        existingIds.add(book.id);
        return true;
      });

      if (uniqueNewBooks.length === 0) return state;

      const updatedBooks = { ...state.books };
      uniqueNewBooks.forEach((book) => {
        updatedBooks[book.id] = book;
      });
      const updatedUnrankedIds = [
        ...uniqueNewBooks.map((b) => b.id),
        ...state.unrankedBookIds,
      ];
      return {
        ...state,
        books: updatedBooks,
        unrankedBookIds: updatedUnrankedIds,
      };
    }

    case "DELETE_BOOK": {
      // Оптимизация: изменяем ссылки на объекты только если книга действительно там была.
      // Это позволяет React Compiler эффективно пропускать ререндер строк, которые не изменились.
      const { bookId } = action.payload;
      const updated = removeBookIdsFromContainers(state, new Set([bookId]));

      const newDeletedBookIds = [...(state.deletedBookIds || [])];
      if (/^\d+$/.test(bookId)) {
        newDeletedBookIds.push(parseInt(bookId, 10));
      }

      return {
        ...state,
        ...updated,
        deletedBookIds: newDeletedBookIds,
      };
    }

    case "CLEAR_DELETED_BOOK_IDS": {
      if (!state.deletedBookIds?.length) return state;
      return {
        ...state,
        deletedBookIds: [],
      };
    }

    case "CLEAR_DELETED_TIER_IDS": {
      if (!state.deletedTierIds?.length) return state;
      const savedIds = new Set(action.payload);
      const remaining = state.deletedTierIds.filter((id) => !savedIds.has(id));
      if (remaining.length === state.deletedTierIds.length) return state;
      return { ...state, deletedTierIds: remaining };
    }

    case "PRUNE_MISSING_BOOKS": {
      if (action.payload.length === 0) return state;
      const idsToRemove = new Set(action.payload.map((id) => String(id)));
      const hasAny = Array.from(idsToRemove).some((id) => Boolean(state.books[id]));
      if (!hasAny) return state;
      const updated = removeBookIdsFromContainers(state, idsToRemove);
      return {
        ...state,
        ...updated,
      };
    }

    case "RESTORE_BOOK": {
      const { book, containerId, index } = action.payload;

      if (state.books[book.id]) return state;

      const restoredBooks = {
        ...state.books,
        [book.id]: book,
      };

      if (containerId && state.tiers[containerId]) {
        const targetTier = state.tiers[containerId];
        const targetBookIds = [...targetTier.bookIds];
        const insertIndex = Math.max(0, Math.min(index, targetBookIds.length));

        targetBookIds.splice(insertIndex, 0, book.id);

        return {
          ...state,
          books: restoredBooks,
          tiers: {
            ...state.tiers,
            [containerId]: {
              ...targetTier,
              bookIds: targetBookIds,
            },
          },
          deletedBookIds: (state.deletedBookIds ?? []).filter(
            (id) => String(id) !== String(book.id),
          ),
        };
      }

      const restoredUnranked = [...state.unrankedBookIds];
      const insertIndex = Math.max(0, Math.min(index, restoredUnranked.length));
      restoredUnranked.splice(insertIndex, 0, book.id);

      return {
        ...state,
        books: restoredBooks,
        unrankedBookIds: restoredUnranked,
        deletedBookIds: (state.deletedBookIds ?? []).filter(
          (id) => String(id) !== String(book.id),
        ),
      };
    }

    case "UPDATE_BOOK": {
      const { bookId, updates } = action.payload;
      const book = state.books[bookId];
      if (!book) return state;

      // Guard: Check if any field actually changed to maintain referential integrity
      const hasChanges = Object.entries(updates).some(
        ([key, value]) => book[key as keyof Book] !== value,
      );

      if (!hasChanges) return state;

      return {
        ...state,
        books: {
          ...state.books,
          [bookId]: { ...book, ...updates },
        },
      };
    }

    case "REPLACE_BOOK_IDS": {
      const newBooks = { ...state.books };
      const ids = new Map<string, string>();
      for (const { tempId, realId, ...fields } of action.payload) {
        const book = newBooks[tempId];
        if (!book || tempId === realId) continue;
        ids.set(tempId, realId);
        newBooks[realId] = { ...(newBooks[realId] ?? book), id: realId, ...fields };
        delete newBooks[tempId];
      }
      if (!ids.size) return state;
      const seen = new Set<string>();
      const replace = (bookIds: string[]) => {
        const next: string[] = [];
        for (const id of bookIds) {
          const real = ids.get(id) ?? id;
          if (!seen.has(real)) next.push(real);
          seen.add(real);
        }
        return next.length === bookIds.length && next.every((id, i) => id === bookIds[i]) ? bookIds : next;
      };
      const tiers = { ...state.tiers };
      for (const id of state.tierOrder) {
        const tier = tiers[id];
        if (!tier) continue;
        const bookIds = replace(tier.bookIds);
        if (bookIds !== tier.bookIds) tiers[id] = { ...tier, bookIds };
      }
      return { ...state, books: newBooks, tiers, unrankedBookIds: replace(state.unrankedBookIds) };
    }

    case "REPLACE_TIER_IDS": {
      const newTiers = { ...state.tiers };
      const newTierOrder = [...state.tierOrder];
      action.payload.forEach(({ tempId, realId }) => {
        if (newTiers[tempId]) {
          newTiers[realId] = { ...newTiers[tempId], id: realId };
          delete newTiers[tempId];
          // replace in tierOrder
          const idx = newTierOrder.indexOf(tempId);
          if (idx !== -1) newTierOrder[idx] = realId;
        }
      });
      return {
        ...state,
        tiers: newTiers,
        tierOrder: newTierOrder,
        deletedTierIds: [],
      };
    }

    case "MOVE_BOOK_TO_CONTAINER": {
      const { bookId, destContainer } = action.payload;
      if (!state.books[bookId]) return state;

      const destIsUnranked = destContainer === UNRANKED_AREA_ID;
      if (!destIsUnranked && !state.tiers[destContainer]) return state;

      const inUnranked = state.unrankedBookIds.includes(bookId);
      if (destIsUnranked && inUnranked) return state;
      if (!destIsUnranked && state.tiers[destContainer].bookIds.includes(bookId)) {
        return state;
      }

      const newUnrankedBookIds = inUnranked
        ? state.unrankedBookIds.filter((id) => id !== bookId)
        : [...state.unrankedBookIds];

      const newTiers = { ...state.tiers };
      Object.keys(newTiers).forEach((tierId) => {
        const tier = newTiers[tierId];
        if (tier.bookIds.includes(bookId)) {
          newTiers[tierId] = {
            ...tier,
            bookIds: tier.bookIds.filter((id) => id !== bookId),
          };
        }
      });

      if (destIsUnranked) {
        newUnrankedBookIds.push(bookId);
      } else {
        const target = newTiers[destContainer];
        newTiers[destContainer] = {
          ...target,
          bookIds: [...target.bookIds, bookId],
        };
      }

      return {
        ...state,
        tiers: newTiers,
        unrankedBookIds: newUnrankedBookIds,
      };
    }

    default:
      return state;
  }
};

export const useTierList = (
  initialData: TierListData,
  allowSync: boolean = true,
) => {
  // Защита от undefined tiers (может возникнуть при несовместимости формата данных)
  const safeInitialData: TierListData = useMemo(
    () => ({
      ...initialData,
      tiers: initialData?.tiers ?? {},
      tierOrder: initialData?.tierOrder ?? [],
      unrankedBookIds: initialData?.unrankedBookIds ?? [],
      books: initialData?.books ?? {},
    }),
    [initialData],
  );

  const [listData, dispatch] = useReducer(tierListReducer, safeInitialData);
  const syncedTierListIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!safeInitialData?.id || !allowSync) return;

    if (syncedTierListIdRef.current !== safeInitialData.id) {
      syncedTierListIdRef.current = safeInitialData.id;
      tierListHookLogger.info(
        "useTierList: Инициализация нового тир-листа",
        { listId: safeInitialData.id },
      );
      dispatch({ type: "SET_STATE", payload: safeInitialData });
    }
  }, [safeInitialData, allowSync]);

  const setTitle = (newTitle: string) => {
    dispatch({ type: "SET_TITLE", payload: newTitle });
  };

  const addRow = (title: string = "Новый тир") => {
    dispatch({
      type: "ADD_ROW",
      payload: { id: `tier-${Date.now()}`, title, color: "#808080" },
    });
  };

  const removeTier = (tierId: string) => {
    dispatch({ type: "REMOVE_ROW", payload: tierId });
  };

  const handleDragEnd = (event: DragEndEvent): boolean => {
    const action = getDragEndAction(event, listData);
    if (!action) return false;

    if (action.type === "tier") {
      dispatch({
        type: "REORDER_TIERS",
        payload: { activeId: action.activeId, overId: action.overId },
      });
      return true;
    }

    if (action.type === "book") {
      dispatch({
        type: "REORDER_ITEMS",
        payload: {
          sourceContainer: action.sourceContainer,
          destContainer: action.destContainer,
          sourceIndex: action.sourceIndex,
          destIndex: action.destIndex,
        },
      });
      return true;
    }

    return false;
  };

  const clearRows = () => {
    dispatch({ type: "CLEAR_ROWS" });
  };

  const updateTierSettings = (
    tierId: string,
    settings: Partial<Omit<Tier, "id" | "bookIds">>,
  ) => {
    dispatch({ type: "UPDATE_TIER_SETTINGS", payload: { tierId, settings } });
  };

  const renameTier = (tierId: string, newTitle: string) => {
    updateTierSettings(tierId, { title: newTitle });
  };

  const addBooks = async (files: File[]) => {
    try {
      tierListHookLogger.info("Обработка загруженных файлов", {
        fileCount: files.length,
      });
      const newBooks: Book[] = await Promise.all(
        files.map(async (file) => {
          const base64 = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.readAsDataURL(file);
          });
          return {
            id: `book-${Date.now()}-${Math.random()}`,
            title: file.name.replace(/\.[^/.]+$/, ""),
            author: "Неизвестен",
            coverImageUrl: base64,
          };
        }),
      );

      if (newBooks.length > 0) {
        tierListHookLogger.info("Книги созданы из файлов", {
          count: newBooks.length,
        });
        dispatch({ type: "ADD_BOOKS", payload: { newBooks } });
      }
    } catch (err) {
      tierListHookLogger.error(
        err instanceof Error ? err : new Error(String(err)),
        { action: "addBooks" },
      );
    }
  };

  const deleteBook = (bookId: string) => {
    tierListHookLogger.info("Удаление книги", { bookId });
    dispatch({ type: "DELETE_BOOK", payload: { bookId } });
  };

  const restoreBook = (
    book: Book,
    containerId: string | null,
    index: number,
  ) => {
    tierListHookLogger.info("restoreBook", {
      bookId: book.id,
      containerId,
      index,
    });
    dispatch({
      type: "RESTORE_BOOK",
      payload: { book, containerId, index },
    });
  };

  const replaceBookIds = (
    replacements: { tempId: string; realId: string }[],
  ) => {
    dispatch({ type: "REPLACE_BOOK_IDS", payload: replacements });
  };

  const replaceTierIds = (
    replacements: { tempId: string; realId: string }[],
  ) => {
    dispatch({ type: "REPLACE_TIER_IDS", payload: replacements });
  };

  const updateBook = (bookId: string, updates: Partial<Book>) => {
    tierListHookLogger.info("Обновление книги", {
      bookId,
      fields: Object.keys(updates),
    });
    dispatch({ type: "UPDATE_BOOK", payload: { bookId, updates } });
  };

  const moveBookToContainer = (
    bookId: string,
    destContainer: string,
  ): boolean => {
    if (!listData.books[bookId]) return false;
    const destIsUnranked = destContainer === UNRANKED_AREA_ID;
    if (destIsUnranked) {
      if (listData.unrankedBookIds.includes(bookId)) return false;
    } else {
      const target = listData.tiers[destContainer];
      if (!target || target.bookIds.includes(bookId)) return false;
    }

    dispatch({
      type: "MOVE_BOOK_TO_CONTAINER",
      payload: { bookId, destContainer },
    });
    return true;
  };

  return {
    listData,
    dispatch,
    setTitle,
    addRow,
    removeTier,
    handleDragEnd,
    clearRows,
    updateTierSettings,
    renameTier,
    addBooks,
    deleteBook,
    restoreBook,
    replaceBookIds,
    replaceTierIds,
    updateBook,
    moveBookToContainer,
  };
};

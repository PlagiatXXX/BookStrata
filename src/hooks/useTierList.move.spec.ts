import { describe, it, expect } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useTierList } from "./useTierList";
import { UNRANKED_AREA_ID } from "@/constants/dnd";
import type { TierListData } from "@/types";

const makeInitialData = (): TierListData => ({
  id: "list-1",
  title: "Тест",
  isPublic: false,
  tierIdToTempIdMap: {},
  books: {
    b1: { id: "b1", title: "Книга 1", author: "Автор 1", coverImageUrl: "" },
    b2: { id: "b2", title: "Книга 2", author: "Автор 2", coverImageUrl: "" },
  },
  tiers: {
    "tier-s": { id: "tier-s", title: "Шедевр", color: "#FF6B6B", bookIds: ["b2"] },
    "tier-a": { id: "tier-a", title: "Отлично", color: "#4ECDC4", bookIds: [] },
  },
  tierOrder: ["tier-s", "tier-a"],
  unrankedBookIds: ["b1"],
});

describe("useTierList — moveBookToContainer", () => {
  it("переносит книгу из unranked на выбранную полку", () => {
    const { result } = renderHook(() => useTierList(makeInitialData()));

    let changed = false;
    act(() => {
      changed = result.current.moveBookToContainer("b1", "tier-s");
    });

    expect(changed).toBe(true);
    expect(result.current.listData.unrankedBookIds).toEqual([]);
    expect(result.current.listData.tiers["tier-s"].bookIds).toEqual(["b2", "b1"]);
  });

  it("переносит книгу между полками и обратно в unranked", () => {
    const { result } = renderHook(() => useTierList(makeInitialData()));

    act(() => {
      result.current.moveBookToContainer("b2", "tier-a");
    });
    expect(result.current.listData.tiers["tier-s"].bookIds).toEqual([]);
    expect(result.current.listData.tiers["tier-a"].bookIds).toEqual(["b2"]);

    act(() => {
      result.current.moveBookToContainer("b2", UNRANKED_AREA_ID);
    });
    expect(result.current.listData.tiers["tier-a"].bookIds).toEqual([]);
    expect(result.current.listData.unrankedBookIds).toEqual(["b1", "b2"]);
  });

  it("возвращает false и не меняет состояние, если книга уже в целевой полке", () => {
    const { result } = renderHook(() => useTierList(makeInitialData()));
    const prev = result.current.listData;

    let changed = true;
    act(() => {
      changed = result.current.moveBookToContainer("b2", "tier-s");
    });

    expect(changed).toBe(false);
    expect(result.current.listData).toBe(prev);
  });
});

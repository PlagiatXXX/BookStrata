import { describe, it, expect, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useQuickShelf } from "./useQuickShelf";
import { flyToShelf } from "@/lib/flyToShelf";

const toggleStatusMock = vi.fn();
let shelfState: Record<string, string> = {};
let slugState: Record<string, string> = {};

vi.mock("@/hooks/useBookshelf", () => ({
  useBookshelf: () => ({ shelf: shelfState, slugShelf: slugState, toggleStatus: toggleStatusMock }),
}));
vi.mock("@/lib/flyToShelf", () => ({ flyToShelf: vi.fn() }));

describe("useQuickShelf", () => {
  it("книга не на полке: flyToShelf + toggleStatus(want_to_read, {pulse:true}), возвращает true", () => {
    shelfState = {}; slugState = {}; toggleStatusMock.mockClear();
    const { result } = renderHook(() => useQuickShelf());
    const src = document.createElement("div");
    let added = false;
    act(() => { added = result.current.addToShelf("b1", { title: "Оно", slug: "ono" }, src); });
    expect(added).toBe(true);
    expect(flyToShelf).toHaveBeenCalledWith(src);
    expect(toggleStatusMock).toHaveBeenCalledWith("b1", "want_to_read",
      { title: "Оно", slug: "ono" }, { pulse: true, source: "rankings" });
  });

  it("книга уже на полке (по slug): no-op, возвращает false, статус не снимает", () => {
    shelfState = {}; slugState = { ono: "read" }; toggleStatusMock.mockClear();
    const { result } = renderHook(() => useQuickShelf());
    expect(result.current.getStatus("b1", "ono")).toBe("read");
    let added = true;
    act(() => { added = result.current.addToShelf("b1", { title: "Оно", slug: "ono" }); });
    expect(added).toBe(false);
    expect(toggleStatusMock).not.toHaveBeenCalled();
  });
});

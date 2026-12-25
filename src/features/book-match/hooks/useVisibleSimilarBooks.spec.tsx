import { describe, it, expect, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useVisibleSimilarBooks } from "./useVisibleSimilarBooks";
import { setShownAlternatives } from "../alternativesShown";

function books(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    slug: `book-${index + 1}`,
    title: `Книга ${index + 1}`,
  }));
}

describe("useVisibleSimilarBooks (§8)", () => {
  beforeEach(() => setShownAlternatives([]));

  it("сначала показывает четыре книги", () => {
    const { result } = renderHook(() => useVisibleSimilarBooks(books(10)));

    expect(result.current.visible).toHaveLength(4);
    expect(result.current.hasMore).toBe(true);
    expect(result.current.canCollapse).toBe(false);
  });

  it("раскрывает по четыре до двенадцати", () => {
    const { result } = renderHook(() => useVisibleSimilarBooks(books(20)));

    act(() => result.current.showMore());
    expect(result.current.visible).toHaveLength(8);

    act(() => result.current.showMore());
    expect(result.current.visible).toHaveLength(12);

    act(() => result.current.showMore());
    expect(result.current.visible).toHaveLength(12);
    // На максимуме раскрытия кнопка исчезает, даже если кандидатов больше
    expect(result.current.hasMore).toBe(false);
  });

  it("сворачивает до первых четырёх", () => {
    const { result } = renderHook(() => useVisibleSimilarBooks(books(12)));

    act(() => result.current.showMore());
    expect(result.current.canCollapse).toBe(true);

    act(() => result.current.collapse());
    expect(result.current.visible).toHaveLength(4);
    expect(result.current.canCollapse).toBe(false);
  });

  it("убирает только показанные альтернативы BookMatch", () => {
    setShownAlternatives(["book-2", "book-5"]);
    const { result } = renderHook(() => useVisibleSimilarBooks(books(6)));

    const slugs = result.current.visible.map((book) => book.slug);
    expect(slugs).toEqual(["book-1", "book-3", "book-4", "book-6"]);
  });

  it("глубина раскрытия сохраняется, выпавшие книги заменяются следующими", () => {
    const { result, rerender } = renderHook(() =>
      useVisibleSimilarBooks(books(8)),
    );

    act(() => result.current.showMore());
    expect(result.current.visible).toHaveLength(8);

    // Пересчёт совместимости пометил первую книгу как альтернативу
    act(() => setShownAlternatives(["book-1"]));
    rerender();

    expect(result.current.visible).toHaveLength(7);
    expect(result.current.visible.map((book) => book.slug)).not.toContain(
      "book-1",
    );
    expect(result.current.visible.at(-1)?.slug).toBe("book-8");
  });

  it("резерв под альтернативы BookMatch закрывает просадку сетки (№20)", () => {
    // Сервер отдал 15 = 12 + 3 в резерв; три книги совпали с альтернативами
    setShownAlternatives(["book-1", "book-2", "book-3"]);
    const { result } = renderHook(() => useVisibleSimilarBooks(books(15)));

    act(() => result.current.showMore());
    act(() => result.current.showMore());

    expect(result.current.visible).toHaveLength(12);
    expect(result.current.hasMore).toBe(false);
  });

  it("без книг ничего не показывает", () => {
    const { result } = renderHook(() => useVisibleSimilarBooks([]));
    expect(result.current.visible).toHaveLength(0);
    expect(result.current.hasMore).toBe(false);
  });
});

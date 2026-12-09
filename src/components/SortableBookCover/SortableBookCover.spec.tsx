import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { DndContext } from "@dnd-kit/core";
import { SortableContext } from "@dnd-kit/sortable";
import { SortableBookCover } from "./SortableBookCover";
import { LandedBookContext } from "./LandedBookContext";
import type { Book } from "@/types";

const slamMocks = vi.hoisted(() => ({
  slamCard: vi.fn(() => vi.fn()),
}));

vi.mock("@/utils/bookSlam", () => ({
  slamCard: slamMocks.slamCard,
  destroyBookSlam: vi.fn(),
}));

const mockBook: Book = {
  id: "b1",
  title: "Тестовая книга",
  author: "Автор",
  coverImageUrl: "/cover.jpg",
};

describe("SortableBookCover", () => {
  it("не содержит класс touch-none, чтобы не блокировать нативный скролл на мобильных устройствах", () => {
    const { container } = render(
      <DndContext>
        <SortableContext items={["book-b1"]}>
          <SortableBookCover book={mockBook} containerId="tier-1" />
        </SortableContext>
      </DndContext>,
    );

    const sortableWrapper = container.firstElementChild as HTMLElement;
    expect(sortableWrapper).toBeInTheDocument();
    expect(sortableWrapper.className).not.toContain("touch-none");
    expect(sortableWrapper.className).toContain("select-none");
  });

  const renderWithLanded = (landed: { bookId: string; landingKey: number } | null) =>
    render(
      <DndContext>
        <SortableContext items={["book-b1"]}>
          <LandedBookContext.Provider value={landed}>
            <SortableBookCover book={mockBook} containerId="tier-1" />
          </LandedBookContext.Provider>
        </SortableContext>
      </DndContext>,
    );

  it("запускает bookSlam для книги из landed-контекста с её внутренним враппером", () => {
    slamMocks.slamCard.mockClear();
    const { container } = renderWithLanded({ bookId: "b1", landingKey: 3 });

    expect(slamMocks.slamCard).toHaveBeenCalledTimes(1);
    const [cardEl, opts] = slamMocks.slamCard.mock.calls[0] as unknown as [
      HTMLElement,
      { surface: HTMLElement | null; neighbours: HTMLElement[] },
    ];

    // Анимация применяется к внутреннему врапперу, а не к sortable-элементу dnd-kit
    expect(cardEl).toBe(container.querySelector("[data-book-land-target]"));
    expect(cardEl).not.toBe(container.firstElementChild);
    expect(opts.surface).toBeNull(); // трека .nb-book-track в тесте нет
    expect(Array.isArray(opts.neighbours)).toBe(true);
  });

  it("не запускает bookSlam без landed-контекста (публичный просмотр)", () => {
    slamMocks.slamCard.mockClear();
    renderWithLanded(null);

    expect(slamMocks.slamCard).not.toHaveBeenCalled();
  });

  it("не запускает bookSlam для другой книги", () => {
    slamMocks.slamCard.mockClear();
    renderWithLanded({ bookId: "other-book", landingKey: 1 });

    expect(slamMocks.slamCard).not.toHaveBeenCalled();
  });

  it("отменяет slam при размонтировании", () => {
    const cancel = vi.fn();
    slamMocks.slamCard.mockImplementationOnce(() => cancel);
    const { unmount } = renderWithLanded({ bookId: "b1", landingKey: 1 });

    unmount();
    expect(cancel).toHaveBeenCalled();
  });
});

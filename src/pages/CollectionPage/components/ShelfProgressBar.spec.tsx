import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ShelfProgressBar } from "./ShelfProgressBar";

describe("ShelfProgressBar", () => {
  it("показывает прогресс и количество книг в планах", () => {
    render(
      <ShelfProgressBar
        markedCount={3}
        plannedCount={2}
        totalBooks={17}
        shelfFilter="all"
        onShelfFilterChange={vi.fn()}
      />,
    );
    expect(screen.getByText(/Отмечено/)).toHaveTextContent("Отмечено: 3 из 17");
    expect(screen.getByRole("button", { name: "Все" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "В планах (2)" })).toHaveAttribute("aria-pressed", "false");
  });

  it("переключает фильтр по клику", () => {
    const onShelfFilterChange = vi.fn();
    render(
      <ShelfProgressBar
        markedCount={0}
        plannedCount={0}
        totalBooks={5}
        shelfFilter="all"
        onShelfFilterChange={onShelfFilterChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "В планах (0)" }));
    expect(onShelfFilterChange).toHaveBeenCalledWith("planned");
  });

  it("при пустой полке активен «Все» и прогресс 0%", () => {
    const { container } = render(
      <ShelfProgressBar
        markedCount={0}
        plannedCount={0}
        totalBooks={0}
        shelfFilter="all"
        onShelfFilterChange={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Все" })).toHaveAttribute("aria-pressed", "true");
    const fill = container.querySelector(".collection-progress-fill") as HTMLElement;
    expect(fill.style.width).toBe("0%");
  });
});

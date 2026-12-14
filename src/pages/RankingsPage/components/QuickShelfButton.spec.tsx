import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QuickShelfButton } from "./QuickShelfButton";

const toggleStatusMock = vi.fn();
let shelfState: Record<string, string> = {};

vi.mock("@/hooks/useBookshelf", () => ({
  useBookshelf: () => ({ shelf: shelfState, slugShelf: {}, toggleStatus: toggleStatusMock }),
}));
vi.mock("@/lib/flyToShelf", () => ({ flyToShelf: vi.fn() }));

function renderBtn() {
  return render(
    <MemoryRouter>
      <QuickShelfButton bookKey="b1" bookData={{ title: "Оно", slug: "ono" }} />
    </MemoryRouter>,
  );
}

describe("QuickShelfButton", () => {
  it("без статуса: кнопка «Хочу прочитать», клик добавляет на полку", async () => {
    shelfState = {}; toggleStatusMock.mockClear();
    renderBtn();
    const btn = screen.getByRole("button", { name: /Хочу прочитать: «Оно»/ });
    expect(btn).toHaveAttribute("data-analytics", "rankings.quick_shelf.add");
    await userEvent.click(btn);
    expect(toggleStatusMock).toHaveBeenCalledWith("b1", "want_to_read",
      expect.objectContaining({ title: "Оно" }), { pulse: true, source: "rankings" });
  });

  it("со статусом: подпись про статус, клик не трогает toggleStatus (ведёт на /shelf)", async () => {
    shelfState = { b1: "reading" }; toggleStatusMock.mockClear();
    renderBtn();
    const btn = screen.getByRole("button", { name: /на полке — Читаю/ });
    expect(btn).toHaveAttribute("data-analytics", "rankings.quick_shelf.open");
    await userEvent.click(btn);
    expect(toggleStatusMock).not.toHaveBeenCalled();
  });
});

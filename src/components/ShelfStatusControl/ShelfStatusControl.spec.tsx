import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ShelfStatusControl } from "./ShelfStatusControl";

const toggleStatusMock = vi.fn();
let shelfState: Record<string, string> = {};

vi.mock("@/hooks/useBookshelf", () => ({
  useBookshelf: () => ({ shelf: shelfState, toggleStatus: toggleStatusMock }),
}));

describe("ShelfStatusControl", () => {
  it("ставит активный статус и снимает его повторным кликом", async () => {
    shelfState = { "42": "reading" };
    toggleStatusMock.mockClear();
    const onStatusChange = vi.fn();
    render(
      <MemoryRouter>
        <ShelfStatusControl
          bookId="42"
          bookData={{ title: "Дюна" }}
          onStatusChange={onStatusChange}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("button", { name: /хочу прочитать/i })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByRole("button", { name: "Читаю" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await userEvent.click(screen.getByRole("button", { name: /хочу прочитать/i }));
    expect(toggleStatusMock).toHaveBeenCalledWith(
      "42",
      "want_to_read",
      expect.objectContaining({ title: "Дюна" }),
    );
    expect(onStatusChange).toHaveBeenCalledWith("want_to_read");

    await userEvent.click(screen.getByRole("button", { name: "Читаю" }));
    expect(toggleStatusMock).toHaveBeenCalledWith(
      "42",
      "reading",
      expect.objectContaining({ title: "Дюна" }),
    );
    expect(onStatusChange).toHaveBeenCalledWith(null);
  });

  it("addOnly: одна кнопка — добавляет в «Хочу прочитать», на полке не трогает статус", async () => {
    shelfState = {};
    toggleStatusMock.mockClear();
    const onStatusChange = vi.fn();
    const { rerender } = render(
      <MemoryRouter>
        <ShelfStatusControl
          bookId="42"
          bookData={{ title: "Дюна" }}
          onStatusChange={onStatusChange}
          addOnly
        />
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole("button", { name: /на полку/i }));
    expect(toggleStatusMock).toHaveBeenCalledWith(
      "42",
      "want_to_read",
      expect.objectContaining({ title: "Дюна" }),
    );
    expect(onStatusChange).toHaveBeenCalledWith("want_to_read");

    // Уже на полке: та же кнопка ведёт на /shelf, toggle не вызывается
    toggleStatusMock.mockClear();
    shelfState = { "42": "read" };
    rerender(
      <MemoryRouter>
        <ShelfStatusControl
          bookId="42"
          bookData={{ title: "Дюна" }}
          onStatusChange={onStatusChange}
          addOnly
        />
      </MemoryRouter>,
    );
    const shelfButton = screen.getByRole("button", { name: /прочитано/i });
    expect(shelfButton).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(shelfButton);
    expect(toggleStatusMock).not.toHaveBeenCalled();
  });
});

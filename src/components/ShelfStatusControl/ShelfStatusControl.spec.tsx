import { createRef } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ShelfStatusControl } from "./ShelfStatusControl";
import { flyToShelf } from "@/lib/flyToShelf";

const toggleStatusMock = vi.fn();
let shelfState: Record<string, string> = {};

vi.mock("@/hooks/useBookshelf", () => ({
  useBookshelf: () => ({ shelf: shelfState, toggleStatus: toggleStatusMock }),
}));

// Реальный flyToShelf в happy-dom не анимирует (нет animate) — мокаем только
// границу анимации, чтобы проверить источник полёта; статус/логика клика — настоящие.
vi.mock("@/lib/flyToShelf", () => ({ flyToShelf: vi.fn() }));

describe("ShelfStatusControl", () => {
  beforeEach(() => {
    vi.mocked(flyToShelf).mockClear();
  });

  it("игнорирует повтор статуса и снимает его только явной командой", async () => {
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

    // Компактный дропдаун: кнопка показывает текущий статус, меню — все четыре
    const trigger = screen.getByRole("button", { name: "Читаю" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(trigger);
    expect(
      screen.getByRole("menuitemradio", { name: /хочу прочитать/i }),
    ).toHaveAttribute("aria-checked", "false");
    expect(
      screen.getByRole("menuitemradio", { name: "Читаю" }),
    ).toHaveAttribute("aria-checked", "true");

    await userEvent.click(
      screen.getByRole("menuitemradio", { name: /хочу прочитать/i }),
    );
    expect(toggleStatusMock).toHaveBeenCalledWith(
      "42",
      "want_to_read",
      expect.objectContaining({ title: "Дюна" }),
      { source: "book_modal" },
    );
    expect(onStatusChange).toHaveBeenCalledWith("want_to_read");

    await userEvent.click(screen.getByRole("button", { name: "Читаю" }));
    await userEvent.click(screen.getByRole("menuitemradio", { name: "Читаю" }));
    expect(toggleStatusMock).toHaveBeenCalledTimes(1);
    expect(onStatusChange).toHaveBeenCalledTimes(1);
    await userEvent.click(trigger);
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Убрать с полки" }),
    );
    expect(toggleStatusMock).toHaveBeenCalledWith(
      "42",
      "reading",
      expect.objectContaining({ title: "Дюна" }),
      { source: "book_modal" },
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

    const addButton = screen.getByRole("button", { name: /на полку/i });
    expect(addButton).toHaveAttribute(
      "data-analytics",
      "cta.book.want_to_read",
    );
    await userEvent.click(addButton);
    expect(toggleStatusMock).toHaveBeenCalledWith(
      "42",
      "want_to_read",
      expect.objectContaining({ title: "Дюна" }),
      { pulse: true, source: "book_page" },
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
    expect(shelfButton).toHaveAttribute(
      "data-analytics",
      "nav.book.open_shelf",
    );
    await userEvent.click(shelfButton);
    expect(toggleStatusMock).not.toHaveBeenCalled();
  });

  it("split: без статуса основная кнопка добавляет «Хочу прочитать»", async () => {
    shelfState = {};
    toggleStatusMock.mockClear();
    const onStatusChange = vi.fn();
    render(
      <MemoryRouter>
        <ShelfStatusControl
          bookId="42"
          bookData={{ title: "Дюна" }}
          variant="glass"
          onStatusChange={onStatusChange}
          split
        />
      </MemoryRouter>,
    );

    const addButton = screen.getByRole("button", { name: /хочу прочитать/i });
    expect(addButton).toHaveAttribute(
      "data-analytics",
      "cta.book.want_to_read",
    );
    await userEvent.click(addButton);
    expect(toggleStatusMock).toHaveBeenCalledWith(
      "42",
      "want_to_read",
      expect.objectContaining({ title: "Дюна" }),
      { pulse: true, source: "book_page" },
    );
    expect(onStatusChange).toHaveBeenCalledWith("want_to_read");
  });

  it("split: стрелка открывает список даже без статуса, «Анхола» в нём нет", async () => {
    shelfState = {};
    toggleStatusMock.mockClear();
    render(
      <MemoryRouter>
        <ShelfStatusControl
          bookId="42"
          bookData={{ title: "Дюна" }}
          variant="glass"
          split
        />
      </MemoryRouter>,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Статус на полке" }),
    );

    const items = screen.getAllByRole("menuitemradio");
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      "Хочу прочитать",
      "Читаю",
      "Прочёл",
    ]);
    expect(screen.queryByRole("menuitemradio", { name: /анхол/i })).toBeNull();
    // «Убрать с полки» показываем только когда книга на полке
    expect(
      screen.queryByRole("menuitem", { name: "Убрать с полки" }),
    ).toBeNull();
  });

  it("split: со статусом кнопка открывает меню, смена статуса и снятие", async () => {
    shelfState = { "42": "want_to_read" };
    toggleStatusMock.mockClear();
    const onStatusChange = vi.fn();
    render(
      <MemoryRouter>
        <ShelfStatusControl
          bookId="42"
          bookData={{ title: "Дюна" }}
          variant="glass"
          onStatusChange={onStatusChange}
          split
        />
      </MemoryRouter>,
    );

    const mainButton = screen.getByRole("button", { name: /уже в плане/i });
    expect(mainButton).toHaveAttribute("data-analytics", "cta.book.shelf_menu");
    await userEvent.click(mainButton);
    expect(toggleStatusMock).not.toHaveBeenCalled();
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(
      screen.getByRole("menuitemradio", { name: "Хочу прочитать" }),
    ).toHaveAttribute("aria-checked", "true");

    await userEvent.click(
      screen.getByRole("menuitemradio", { name: "Прочёл" }),
    );
    expect(toggleStatusMock).toHaveBeenCalledWith(
      "42",
      "read",
      expect.objectContaining({ title: "Дюна" }),
      { pulse: true, source: "book_page" },
    );
    expect(onStatusChange).toHaveBeenCalledWith("read");
    expect(screen.queryByRole("menu")).toBeNull();

    toggleStatusMock.mockClear();
    await userEvent.click(screen.getByRole("button", { name: /уже в плане/i }));
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Убрать с полки" }),
    );
    expect(toggleStatusMock).toHaveBeenCalledWith(
      "42",
      "want_to_read",
      expect.objectContaining({ title: "Дюна" }),
      { pulse: true, source: "book_page" },
    );
    expect(onStatusChange).toHaveBeenCalledWith(null);
  });

  it("flyOnAdd + flySourceRef: при добавлении обложка летит с элемента обложки", async () => {
    shelfState = {};
    toggleStatusMock.mockClear();
    const coverRef = createRef<HTMLDivElement>();
    render(
      <MemoryRouter>
        <div ref={coverRef} data-testid="book-cover" />
        <ShelfStatusControl
          bookId="42"
          bookData={{ title: "Дюна" }}
          variant="glass"
          addOnly
          flyOnAdd
          flySourceRef={coverRef}
        />
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole("button", { name: /на полку/i }));

    expect(coverRef.current).not.toBeNull();
    expect(flyToShelf).toHaveBeenCalledWith(coverRef.current);
    expect(toggleStatusMock).toHaveBeenCalledWith(
      "42",
      "want_to_read",
      expect.objectContaining({ title: "Дюна" }),
      { pulse: true, source: "book_page" },
    );
  });

  it("flyOnAdd без ref: источник полёта — сама нажатая кнопка", async () => {
    shelfState = {};
    toggleStatusMock.mockClear();
    render(
      <MemoryRouter>
        <ShelfStatusControl
          bookId="42"
          bookData={{ title: "Дюна" }}
          variant="glass"
          addOnly
          flyOnAdd
        />
      </MemoryRouter>,
    );
    const button = screen.getByRole("button", { name: /на полку/i });

    await userEvent.click(button);

    expect(flyToShelf).toHaveBeenCalledWith(button);
  });

  it("снятие отметки с flyOnAdd полёт не запускает", async () => {
    shelfState = { "42": "reading" };
    toggleStatusMock.mockClear();
    const coverRef = createRef<HTMLDivElement>();
    render(
      <MemoryRouter>
        <div ref={coverRef} data-testid="book-cover" />
        <ShelfStatusControl
          bookId="42"
          bookData={{ title: "Дюна" }}
          variant="glass"
          flyOnAdd
          flySourceRef={coverRef}
        />
      </MemoryRouter>,
    );

    // На странице книги glass-группа: «Читаю» активна, клик снимает статус
    await userEvent.click(
      screen.getByRole("button", { name: /читаю на полке/i }),
    );

    expect(toggleStatusMock).toHaveBeenCalledWith(
      "42",
      "reading",
      expect.objectContaining({ title: "Дюна" }),
      { source: "book_modal" },
    );
    expect(flyToShelf).not.toHaveBeenCalled();
  });

  it("без flyOnAdd полёта нет (прежнее поведение остальных мест)", async () => {
    shelfState = {};
    toggleStatusMock.mockClear();
    render(
      <MemoryRouter>
        <ShelfStatusControl
          bookId="42"
          bookData={{ title: "Дюна" }}
          variant="glass"
          addOnly
        />
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole("button", { name: /на полку/i }));

    expect(flyToShelf).not.toHaveBeenCalled();
  });
});

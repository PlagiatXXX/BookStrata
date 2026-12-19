import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createRef } from "react";

const mocks = vi.hoisted(() => ({
  setStatus: vi.fn(),
  flyToShelf: vi.fn(),
  state: { current: null as string | null },
}));

vi.mock("sileo", () => ({
  sileo: { success: vi.fn(), error: vi.fn(), action: vi.fn() },
}));

vi.mock("@/hooks/useBookshelf", () => ({
  useBookshelf: () => ({
    shelf: mocks.state.current ? { "1": mocks.state.current } : {},
    slugShelf: {},
    setStatus: mocks.setStatus,
  }),
}));

vi.mock("@/lib/flyToShelf", () => ({
  flyToShelf: mocks.flyToShelf,
}));

import { BookReadingStatusPanel } from "./BookReadingStatusPanel";
import { sileo } from "sileo";

const bookData = {
  title: "Коул",
  author: "Мила Кейн",
  slug: "koul",
};

function renderPanel(overrides?: {
  counts?: { wantToRead: number; reading: number; read: number } | null;
  status?: string | null;
}) {
  if (overrides?.status !== undefined) {
    mocks.state.current = overrides.status;
  }
  const cover = createRef<HTMLDivElement>();
  const el = <div ref={cover} data-testid="cover" />;
  return {
    cover,
    element: el,
    ...render(
      <>
        {el}
        <BookReadingStatusPanel
          bookId="1"
          bookData={bookData}
          counts={
            overrides && "counts" in overrides
              ? overrides.counts
              : { wantToRead: 3, reading: 2, read: 7 }
          }
          coverRef={cover}
        />
      </>,
    ),
  };
}

describe("BookReadingStatusPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.state.current = null;
  });

  it("показывает заголовок-действие, три кнопки статуса и строку счётчиков", () => {
    renderPanel();
    expect(screen.getByText("Отметить книгу")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "В планах" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Читаю" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Прочел" })).toBeInTheDocument();
    expect(screen.getByText("хотят")).toBeInTheDocument();
    expect(screen.getByText("читают")).toBeInTheDocument();
    expect(screen.getByText("прочли")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
  });

  it("кнопки кликабельны: имеют cursor-pointer и подсказку для новой отметки", () => {
    renderPanel();
    for (const name of ["В планах", "Читаю", "Прочел"]) {
      expect(screen.getByRole("button", { name })).toHaveClass("cursor-pointer");
    }
    expect(
      screen.getByText("Нажмите статус — книга появится на полке"),
    ).toBeInTheDocument();
  });

  it("подставляет нули, если счётчиков нет", () => {
    renderPanel({ counts: null });
    expect(screen.getAllByText("0")).toHaveLength(3);
  });

  it("повторное нажатие на активный статус ничего не делает", async () => {
    mocks.state.current = "reading";
    const user = userEvent.setup();
    renderPanel({ status: "reading" });

    const active = screen.getByRole("button", { name: "Читаю" });
    expect(active).toHaveAttribute("aria-pressed", "true");

    await user.click(active);
    expect(mocks.setStatus).not.toHaveBeenCalled();
    expect(mocks.flyToShelf).not.toHaveBeenCalled();
  });

  it("нажатие другого статуса запускает полёт обложки и setStatus с pulse", async () => {
    mocks.state.current = null;
    const user = userEvent.setup();
    const { cover } = renderPanel();

    await user.click(screen.getByRole("button", { name: "Прочел" }));

    expect(mocks.flyToShelf).toHaveBeenCalledWith(cover.current);
    expect(mocks.setStatus).toHaveBeenCalledWith(
      "1",
      "read",
      bookData,
      { pulse: true, source: "book_page" },
    );
    expect(sileo.success).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Книга прочитана" }),
    );
  });

  it("на активной полке показывает бейдж «На полке» и не показывает подсказку", () => {
    mocks.state.current = "reading";
    renderPanel({ status: "reading" });
    expect(screen.getByText("На полке")).toBeInTheDocument();
    expect(
      screen.queryByText("Нажмите статус — книга появится на полке"),
    ).not.toBeInTheDocument();
  });

  it("при статусе anhol ни одна из трёх кнопок не активна", () => {
    mocks.state.current = "anhol";
    renderPanel({ status: "anhol" });
    for (const name of ["В планах", "Читаю", "Прочел"]) {
      expect(screen.getByRole("button", { name })).toHaveAttribute(
        "aria-pressed",
        "false",
      );
    }
  });
});

import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { flyToShelf } from "@/lib/flyToShelf";
import { BookSpreadInspector } from "./BookSpreadInspector";
import type { Book } from "@/types";

vi.mock("@/lib/flyToShelf", () => ({
  flyToShelf: vi.fn(),
}));

const baseBook: Book = {
  id: "1",
  title: "Про Федота-стрельца, удалого молодца",
  author: "Леонид Филатов",
  genre: "Комедия",
  coverImageUrl: "/img/fedot.webp",
  description: "Первый абзац про стрельца. Второй абзац про царя. Третий абзац про Марусю.",
  quote: "Жил-был стрелец — и был он молодец.",
  targetAudience: "Тем, кто любит сатиру и добрый юмор",
  rating: 9.4,
};

function renderInspector(overrides: Partial<React.ComponentProps<typeof BookSpreadInspector>> = {}) {
  const props = {
    book: baseBook,
    tier: { title: "Анекдот года", color: "#E6B655" },
    isOnShelf: false,
    onToggleShelf: vi.fn(),
    onViewBook: vi.fn(),
    ...overrides,
  };
  render(<BookSpreadInspector {...props} />);
  return props;
}

describe("BookSpreadInspector", () => {
  it("показывает название, автора, жанр, ярус и рейтинг", () => {
    renderInspector();
    expect(screen.getByRole("heading", { name: /Про Федота-стрельца/ })).toBeInTheDocument();
    expect(screen.getByText(/Леонид Филатов/)).toBeInTheDocument();
    expect(screen.getByText(/Комедия/)).toBeInTheDocument();
    expect(screen.getByText("Анекдот года")).toBeInTheDocument();
    expect(screen.getByText(/9,4/)).toBeInTheDocument();
  });

  it("по умолчанию открывает «Сюжет» и обрезает длинную аннотацию до двух предложений", () => {
    renderInspector();
    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveTextContent("Первый абзац про стрельца. Второй абзац про царя.");
    expect(panel).toHaveTextContent("…");
    expect(panel).not.toHaveTextContent("Третий абзац");
  });

  it("переключает вкладки на цитату и «кому зайдёт»", () => {
    renderInspector();
    fireEvent.click(screen.getByRole("tab", { name: "Цитата" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Жил-был стрелец — и был он молодец.");
    expect(screen.getByRole("tab", { name: "Цитата" })).toHaveAttribute("aria-selected", "true");

    fireEvent.click(screen.getByRole("tab", { name: "Кому зайдёт" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Тем, кто любит сатиру и добрый юмор");
  });

  it("не добавляет лишние кавычки к цитате, которая уже в кавычках", () => {
    renderInspector({
      book: { ...baseBook, quote: "«Жил-был стрелец — и был он молодец»" },
    });
    fireEvent.click(screen.getByRole("tab", { name: "Цитата" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("«Жил-был стрелец — и был он молодец»");
    expect(screen.getByRole("tabpanel").textContent).toBe("«Жил-был стрелец — и был он молодец»");
  });

  it("не рисует вкладки, если кроме сюжета ничего нет", () => {
    renderInspector({ book: { ...baseBook, quote: null, targetAudience: null } });
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(screen.getByText(/Первый абзац про стрельца/)).toBeInTheDocument();
  });

  it("скрывает пустые вкладки, оставляя только заполненные", () => {
    renderInspector({ book: { ...baseBook, quote: undefined } });
    expect(screen.getByRole("tab", { name: "Сюжет" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Цитата" })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Кому зайдёт" })).toBeInTheDocument();
  });

  it("если нет описания, первой открывается доступная вкладка", () => {
    renderInspector({ book: { ...baseBook, description: undefined } });
    expect(screen.getByRole("tab", { name: "Цитата" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Жил-был стрелец — и был он молодец.");
  });

  it("сбрасывает активную вкладку при смене книги", () => {
    const { rerender } = render(
      <BookSpreadInspector
        book={baseBook}
        tier={null}
        isOnShelf={false}
        onToggleShelf={vi.fn()}
        onViewBook={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("tab", { name: "Цитата" }));
    expect(screen.getByRole("tab", { name: "Цитата" })).toHaveAttribute("aria-selected", "true");

    rerender(
      <BookSpreadInspector
        book={{ ...baseBook, id: "2", title: "Другая книга" }}
        tier={null}
        isOnShelf={false}
        onToggleShelf={vi.fn()}
        onViewBook={vi.fn()}
      />,
    );
    expect(screen.getByRole("tab", { name: "Сюжет" })).toHaveAttribute("aria-selected", "true");
  });

  it("кнопка полки вызывает onToggleShelf и меняет подпись по статусу", () => {
    const props = renderInspector();
    fireEvent.click(screen.getByRole("button", { name: /На полку/ }));
    expect(props.onToggleShelf).toHaveBeenCalledWith(baseBook);

    render(
      <BookSpreadInspector
        book={baseBook}
        tier={null}
        isOnShelf
        onToggleShelf={vi.fn()}
        onViewBook={vi.fn()}
      />,
    );
    expect(screen.getAllByRole("button", { name: /На полке/ }).length).toBeGreaterThan(0);
  });

  it("кнопка «Подробнее о книге» открывает карточку", () => {
    const props = renderInspector();
    fireEvent.click(screen.getByRole("button", { name: /Подробнее о книге/ }));
    expect(props.onViewBook).toHaveBeenCalledWith(baseBook);
  });

  it("показывает строку «Разворот книги» и счётчик страниц", () => {
    renderInspector();
    expect(screen.getByText("Разворот книги")).toBeInTheDocument();
    expect(screen.getByText("Стр. 1 / 3")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Цитата" }));
    expect(screen.getByText("Стр. 2 / 3")).toBeInTheDocument();
  });

  it("кнопка «Перелистнуть» переключает вкладки по кругу", () => {
    renderInspector();
    const next = () => fireEvent.click(screen.getByRole("button", { name: /Перелистнуть/ }));

    next();
    expect(screen.getByRole("tab", { name: "Цитата" })).toHaveAttribute("aria-selected", "true");
    next();
    expect(screen.getByRole("tab", { name: "Кому зайдёт" })).toHaveAttribute("aria-selected", "true");
    next();
    expect(screen.getByRole("tab", { name: "Сюжет" })).toHaveAttribute("aria-selected", "true");
  });

  it("не показывает «Перелистнуть», если вкладка одна", () => {
    renderInspector({ book: { ...baseBook, quote: null, targetAudience: null } });
    expect(screen.queryByRole("button", { name: /Перелистнуть/ })).not.toBeInTheDocument();
  });

  it("кнопка «Другая книга» просит выбрать другую книгу", () => {
    const onRandomBook = vi.fn();
    renderInspector({ onRandomBook });
    fireEvent.click(screen.getByRole("button", { name: /Другая книга/ }));
    expect(onRandomBook).toHaveBeenCalledTimes(1);
  });

  it("без onRandomBook кнопка «Другая книга» не рисуется", () => {
    renderInspector();
    expect(screen.queryByRole("button", { name: /Другая книга/ })).not.toBeInTheDocument();
  });

  it("«На полку» запускает полёт обложки на полку", () => {
    vi.mocked(flyToShelf).mockClear();
    renderInspector();
    fireEvent.click(screen.getByRole("button", { name: /На полку/ }));
    expect(flyToShelf).toHaveBeenCalledTimes(1);
    expect(vi.mocked(flyToShelf).mock.calls[0]?.[0]).toBeInstanceOf(HTMLElement);
  });

  it("при снятии с полки полёт не запускается", () => {
    vi.mocked(flyToShelf).mockClear();
    renderInspector({ isOnShelf: true });
    fireEvent.click(screen.getByRole("button", { name: /На полке/ }));
    expect(flyToShelf).not.toHaveBeenCalled();
  });
});

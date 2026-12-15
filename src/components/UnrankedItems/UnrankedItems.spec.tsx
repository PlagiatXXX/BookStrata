import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { DndContext } from "@dnd-kit/core";
import { UnrankedItems } from "./UnrankedItems";

function renderWithDnd(ui: React.ReactElement) {
  return render(<DndContext>{ui}</DndContext>);
}

describe("UnrankedItems — пустое состояние и CTA добавления книг", () => {
  it('предлагает поиск и импорт из LiveLib в пустом годовом рейтинге', () => {
    const search = vi.fn();
    const importBooks = vi.fn();
    renderWithDnd(<UnrankedItems books={[]} onFindBook={search} onImportFromLiveLib={importBooks} />);
    fireEvent.click(screen.getByRole('button', { name: 'Найти книгу' }));
    expect(search).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Импортировать из LiveLib' }));
    expect(importBooks).toHaveBeenCalledOnce();
  });

  it("при 0 книгах в режиме редактирования показывает заметный CTA «Найти и добавить книги»", () => {
    const onFindBook = vi.fn();
    renderWithDnd(
      <UnrankedItems books={[]} booksCount={0} onFindBook={onFindBook} />,
    );

    expect(screen.getByText(/В тир-листе пока нет книг/i)).toBeInTheDocument();
    const btn = screen.getByRole("button", { name: /Найти и добавить книги/i });
    expect(btn).toBeInTheDocument();

    fireEvent.click(btn);
    expect(onFindBook).toHaveBeenCalledTimes(1);
  });

  it("в режиме только чтения (без onFindBook) не рендерит кнопку добавления книг", () => {
    renderWithDnd(<UnrankedItems books={[]} booksCount={0} linkToBook={true} />);

    expect(
      screen.queryByRole("button", { name: /Найти и добавить книги/i }),
    ).not.toBeInTheDocument();
  });

  it("когда все книги уже расставлены по полкам, показывает кнопку «Добавить ещё книги»", () => {
    const onFindBook = vi.fn();
    renderWithDnd(
      <UnrankedItems books={[]} booksCount={4} onFindBook={onFindBook} />,
    );

    expect(screen.getByText(/Все книги расставлены по полкам/i)).toBeInTheDocument();
    const btn = screen.getByRole("button", { name: /Добавить ещё книги/i });
    fireEvent.click(btn);
    expect(onFindBook).toHaveBeenCalledTimes(1);
  });

  it("при 0 книгах и наличии книг на Полке показывает кнопку «Загрузить с Полки (N)»", () => {
    const onImportFromShelf = vi.fn();
    renderWithDnd(
      <UnrankedItems
        books={[]}
        booksCount={0}
        onFindBook={vi.fn()}
        shelfBooksCount={5}
        onImportFromShelf={onImportFromShelf}
      />,
    );

    const shelfBtn = screen.getByRole("button", { name: /загрузить с полки \(5\)/i });
    fireEvent.click(shelfBtn);
    expect(onImportFromShelf).toHaveBeenCalledTimes(1);
  });
});

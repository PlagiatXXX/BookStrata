import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Book } from "@/types";
import { BookcasePreview } from "./BookcasePreview";
import { colorFor, thicknessForBook } from "./bookcaseGeometry";

const { playBookcaseSound } = vi.hoisted(() => ({
  playBookcaseSound: vi.fn(),
}));

vi.mock("./bookcaseSounds", () => ({
  createBookcaseSoundPlayer: () => ({
    play: playBookcaseSound,
    dispose: vi.fn(),
  }),
}));

const books: Book[] = [
  {
    id: "thin",
    title: "Тонкая книга",
    author: "Автор",
    coverImageUrl: "/thin.jpg",
    pageCount: 120,
    slug: "thin-book",
  },
  {
    id: "thick",
    title: "Дюна",
    author: "Фрэнк Герберт",
    coverImageUrl: "/dune.jpg",
    pageCount: 560,
    slug: "dune",
  },
];

describe("BookcasePreview", () => {
  it("opens the selected cover at its spine and closes the previous book", () => {
    const { container } = render(
      <MemoryRouter>
        <BookcasePreview
          readBooks={books}
          wantToReadBooks={[]}
          isLoading={false}
          onAddBook={vi.fn()}
        />
      </MemoryRouter>,
    );

    const thinBook = screen.getByRole("button", {
      name: /тонкая книга, .*120 страниц/i,
    });
    const thickBook = screen.getByRole("button", {
      name: /дюна, .*560 страниц/i,
    });

    // Корешки: цветные, толщина от pageCount, текст вертикальный (название+автор)
    const thinSpine = thinBook.parentElement?.querySelector<HTMLElement>(".bc-spine");
    const thickSpine = thickBook.parentElement?.querySelector<HTMLElement>(".bc-spine");
    expect(thinBook.parentElement?.style.getPropertyValue("--bc-t")).toBe(
      `${thicknessForBook("thin", 120)}px`,
    );
    expect(thickBook.parentElement?.style.getPropertyValue("--bc-t")).toBe(
      `${thicknessForBook("thick", 560)}px`,
    );
    expect(thinBook.parentElement?.style.getPropertyValue("--bc-c")).toBe(colorFor("thin"));
    expect(thinSpine?.querySelector("b")?.textContent).toBe("Тонкая книга");
    expect(thickSpine?.querySelector("i")?.textContent).toBe("Фрэнк Герберт");
    expect(thicknessForBook("thick", 560)).toBeGreaterThan(thicknessForBook("thin", 120));
    // До клика пользователя все книги закрыты
    expect(thinBook).toHaveAttribute("aria-pressed", "false");
    expect(thickBook).toHaveAttribute("aria-pressed", "false");
    expect(container.querySelector(".bc-book.is-open")).toBeNull();

    const bookOrder = Array.from(
      container.querySelectorAll(".bc-hit"),
      (book) => book.getAttribute("aria-label"),
    );
    fireEvent.click(thickBook);

    expect(thickBook).toHaveAttribute("aria-pressed", "true");
    expect(thickBook.parentElement).toHaveClass("is-open");
    expect(thickBook.parentElement?.querySelector(".bc-cover")).not.toBeNull();
    // Открытая книга позиционируется через left и занимает ширину обложки ряда
    expect(
      Number.parseFloat(thickBook.parentElement?.style.left ?? "-1"),
    ).toBeGreaterThanOrEqual(0);
    const row = thickBook.parentElement?.closest<HTMLElement>(".bc-rw");
    expect(Number.parseFloat(row?.style.getPropertyValue("--bc-cw") ?? "0")).toBeGreaterThan(
      thicknessForBook("thick", 560),
    );
    expect(
      Array.from(
        container.querySelectorAll(".bc-hit"),
        (book) => book.getAttribute("aria-label"),
      ),
    ).toEqual(bookOrder);

    fireEvent.click(thinBook);
    expect(thinBook).toHaveAttribute("aria-pressed", "true");
    expect(thinBook.parentElement).toHaveClass("is-open");
    expect(thickBook).toHaveAttribute("aria-pressed", "false");
    expect(thinBook.parentElement?.querySelector(".bc-cover")).not.toBeNull();

    fireEvent.click(thickBook);
    expect(thickBook).toHaveAttribute("aria-pressed", "true");
    expect(thinBook).toHaveAttribute("aria-pressed", "false");
    expect(thickBook.parentElement?.querySelector(".bc-cover")).not.toBeNull();
  });

  it("на фильтре «Все книги» показывает книги в переданном общем порядке, а не сгруппированными по статусу", () => {
    const { container } = render(
      <MemoryRouter>
        <BookcasePreview
          readBooks={[books[1]!]}
          wantToReadBooks={[books[0]!]}
          allBooksOrder={[books[0]!, books[1]!]}
          isLoading={false}
          onAddBook={vi.fn()}
        />
      </MemoryRouter>,
    );

    const order = Array.from(
      container.querySelectorAll(".bc-hit"),
      (el) => el.getAttribute("aria-label")?.split(",")[0],
    );
    expect(order).toEqual(["Тонкая книга", "Дюна"]);
  });

  it("opens book search from the preview", () => {
    const onAddBook = vi.fn();
    render(
      <MemoryRouter>
        <BookcasePreview
          readBooks={[]}
          wantToReadBooks={[]}
          isLoading={false}
          onAddBook={onAddBook}
        />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getAllByRole("button", { name: /найти книгу/i })[0]);
    expect(onAddBook).toHaveBeenCalledOnce();
  });

  it("uses the cached image proxy for external covers", () => {
    const externalCoverUrl = "https://books.google.com/books/content?id=cover";
    const externalBook: Book = {
      ...books[0]!,
      coverImageUrl: externalCoverUrl,
    };
    const { container } = render(
      <MemoryRouter>
        <BookcasePreview
          readBooks={[externalBook]}
          wantToReadBooks={[]}
          isLoading={false}
          onAddBook={vi.fn()}
        />
      </MemoryRouter>,
    );

    fireEvent.click(container.querySelector(".bc-hit")!);
    // Обложка — только в развёрнутой части книги; корешок цветной, без картинки
    const coverImages = container.querySelectorAll<HTMLImageElement>(".bc-cover img");
    expect(coverImages).toHaveLength(1);
    expect(container.querySelector(".bc-spine img")).toBeNull();
    for (const image of coverImages) {
      expect(image.getAttribute("src")).toContain("/api/images/proxy?url=");
      expect(decodeURIComponent(image.getAttribute("src") ?? "")).toContain(
        externalCoverUrl,
      );
    }
  });

  it("держит одиночную книгу закрытой и не открывает закрытый ряд при добавлении книги", () => {
    const thirdBook: Book = {
      id: "newest",
      title: "Новая книга",
      author: "Автор",
      coverImageUrl: "/newest.jpg",
      pageCount: 300,
      slug: "newest-book",
    };

    const { rerender } = render(
      <MemoryRouter>
        <BookcasePreview
          readBooks={books.slice(0, 1)}
          wantToReadBooks={[]}
          isLoading={false}
          onAddBook={vi.fn()}
        />
      </MemoryRouter>,
    );

    const thinBook = screen.getByRole("button", {
      name: /тонкая книга, .*120 страниц/i,
    });
    expect(thinBook).toHaveAttribute("aria-pressed", "false");

    rerender(
      <MemoryRouter>
        <BookcasePreview
          readBooks={books}
          wantToReadBooks={[]}
          isLoading={false}
          onAddBook={vi.fn()}
        />
      </MemoryRouter>,
    );

    const thickBook = screen.getByRole("button", {
      name: /дюна, .*560 страниц/i,
    });
    // Добавление книги само по себе не раскрывает закрытый ряд
    expect(thinBook).toHaveAttribute("aria-pressed", "false");
    expect(thickBook).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(thinBook);
    expect(thinBook).toHaveAttribute("aria-pressed", "true");

    rerender(
      <MemoryRouter>
        <BookcasePreview
          readBooks={[...books, thirdBook]}
          wantToReadBooks={[]}
          isLoading={false}
          onAddBook={vi.fn()}
        />
      </MemoryRouter>,
    );

    const newestBook = screen.getByRole("button", {
      name: /новая книга, .*300 страниц/i,
    });
    // Уже открытая книга остаётся открытой, новая сама не раскрывается
    expect(thinBook).toHaveAttribute("aria-pressed", "true");
    expect(newestBook).toHaveAttribute("aria-pressed", "false");
  });

  it("обратный клик по открытой книге складывает её к корешку", () => {
    render(
      <MemoryRouter>
        <BookcasePreview
          readBooks={books}
          wantToReadBooks={[]}
          isLoading={false}
          onAddBook={vi.fn()}
        />
      </MemoryRouter>,
    );

    const thickBook = screen.getByRole("button", {
      name: /дюна, .*560 страниц/i,
    });
    // До клика пользователя книга закрыта
    expect(thickBook).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(thickBook);
    expect(thickBook).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(thickBook);
    expect(thickBook).toHaveAttribute("aria-pressed", "false");
    expect(thickBook.parentElement).not.toHaveClass("is-open");

    // И снова клик — открывается обратно
    fireEvent.click(thickBook);
    expect(thickBook).toHaveAttribute("aria-pressed", "true");
  });

  it("plays the pull sound only while sound is enabled externally", () => {
    playBookcaseSound.mockClear();
    const { rerender } = render(
      <MemoryRouter>
        <BookcasePreview
          readBooks={books}
          wantToReadBooks={[]}
          isLoading={false}
          onAddBook={vi.fn()}
          soundEnabled
        />
      </MemoryRouter>,
    );

    const thinBook = screen.getByRole("button", {
      name: /тонкая книга, .*120 страниц/i,
    });
    const thickBook = screen.getByRole("button", {
      name: /дюна, .*560 страниц/i,
    });

    fireEvent.click(thinBook);
    expect(playBookcaseSound).toHaveBeenCalledWith("pull");

    rerender(
      <MemoryRouter>
        <BookcasePreview
          readBooks={books}
          wantToReadBooks={[]}
          isLoading={false}
          onAddBook={vi.fn()}
          soundEnabled={false}
        />
      </MemoryRouter>,
    );

    fireEvent.click(thickBook);
    expect(playBookcaseSound).toHaveBeenCalledOnce();
  });

  it("keeps each shelf selection independent and limits arrow navigation to that shelf", () => {
    const manyBooks: Book[] = Array.from({ length: 40 }, (_, index) => ({
      id: `book-${index}`,
      title: `Книга ${index}`,
      author: "Автор",
      coverImageUrl: `/book-${index}.jpg`,
      pageCount: 1000,
      slug: `book-${index}`,
    }));

    const { container } = render(
      <MemoryRouter>
        <BookcasePreview
          readBooks={manyBooks}
          wantToReadBooks={[]}
          isLoading={false}
          onAddBook={vi.fn()}
        />
      </MemoryRouter>,
    );

    const shelves = Array.from(
      container.querySelectorAll<HTMLElement>(".bc-rw"),
    );
    expect(shelves.length).toBeGreaterThan(1);

    const firstShelfBooks = Array.from(
      shelves[0]?.querySelectorAll<HTMLButtonElement>(".bc-hit") ?? [],
    );
    const secondShelfBooks = Array.from(
      shelves[1]?.querySelectorAll<HTMLButtonElement>(".bc-hit") ?? [],
    );
    expect(firstShelfBooks.length).toBeGreaterThan(1);
    expect(secondShelfBooks.length).toBeGreaterThan(1);

    const firstShelfLastBook = firstShelfBooks[firstShelfBooks.length - 1];
    const firstShelfFirstBook = firstShelfBooks[0];
    const secondShelfFirstBook = secondShelfBooks[0];
    const secondShelfSecondBook = secondShelfBooks[1];

    if (
      !firstShelfLastBook ||
      !firstShelfFirstBook ||
      !secondShelfFirstBook ||
      !secondShelfSecondBook
    ) {
      throw new Error("Expected books to be present on two shelves");
    }

    // Изначально все ряды закрыты
    expect(
      container.querySelectorAll(".bc-book.is-open").length,
    ).toBe(0);

    // Открываем книгу в нижнем ряду
    fireEvent.click(secondShelfFirstBook);
    expect(secondShelfFirstBook).toHaveAttribute("aria-pressed", "true");

    // Стрелки открывают книгу в верхнем ряду, не трогая нижний
    fireEvent.keyDown(firstShelfLastBook, { key: "ArrowRight" });
    expect(firstShelfFirstBook).toHaveAttribute("aria-pressed", "true");
    expect(secondShelfFirstBook).toHaveAttribute("aria-pressed", "true");

    // Выбор в нижнем ряду не закрывает верхний
    fireEvent.click(secondShelfSecondBook);
    expect(secondShelfSecondBook).toHaveAttribute("aria-pressed", "true");
    expect(firstShelfFirstBook).toHaveAttribute("aria-pressed", "true");
  });

  it("сохраняет открытые книги и закрытое состояние по вкладкам в localStorage", () => {
    const storageKey = "test-shelf-open-books";
    const renderTab = (
      status: "read" | "want_to_read",
      readBooks: Book[],
      wantToReadBooks: Book[],
    ) => (
      <MemoryRouter>
        <BookcasePreview
          readBooks={readBooks}
          wantToReadBooks={wantToReadBooks}
          isLoading={false}
          onAddBook={vi.fn()}
          activeStatus={status}
          openBooksStorageKey={storageKey}
        />
      </MemoryRouter>
    );

    const first = render(renderTab("read", books, []));
    const thinBook = screen.getByRole("button", {
      name: /тонкая книга, .*120 страниц/i,
    });
    fireEvent.click(thinBook);
    expect(thinBook).toHaveAttribute("aria-pressed", "true");
    first.unmount();

    // После перезагрузки открытая книга восстанавливается
    const second = render(renderTab("read", books, []));
    expect(
      screen.getByRole("button", { name: /тонкая книга, .*120 страниц/i }),
    ).toHaveAttribute("aria-pressed", "true");

    // Соседняя вкладка имеет своё состояние — закрыта
    second.rerender(renderTab("want_to_read", [], books));
    expect(
      screen.getByRole("button", { name: /тонкая книга, .*120 страниц/i }),
    ).toHaveAttribute("aria-pressed", "false");

    // Возврат во вкладку «Прочитано» сохраняет открытую книгу
    second.rerender(renderTab("read", books, []));
    expect(
      screen.getByRole("button", { name: /тонкая книга, .*120 страниц/i }),
    ).toHaveAttribute("aria-pressed", "true");

    // Явное закрытие тоже переживает перезагрузку
    fireEvent.click(
      screen.getByRole("button", { name: /тонкая книга, .*120 страниц/i }),
    );
    second.unmount();
    render(renderTab("read", books, []));
    expect(
      screen.getByRole("button", { name: /тонкая книга, .*120 страниц/i }),
    ).toHaveAttribute("aria-pressed", "false");
  });
});

// src/components/BookViewModal/BookViewModal.spec.tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { BookViewModal } from "./BookViewModal";
import { UNRANKED_AREA_ID } from "@/constants/dnd";
import { sileo } from "sileo";

vi.mock("@/ui/Modal", () => ({
  Modal: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/hooks/useBookshelf", () => ({
  useBookshelf: () => ({
    shelf: { "42": "reading" },
    slugShelf: {},
    toggleStatus: vi.fn(),
  }),
}));
vi.mock("@/lib/ratingsApi", () => ({
  getBookRatings: vi.fn().mockResolvedValue(null),
}));
vi.mock("sileo", () => ({
  sileo: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const baseBook = {
  id: "1",
  title: "1984",
  author: "Джордж Оруэлл",
  coverImageUrl: "/c.jpg",
  description: "Антиутопия",
  thoughts: "Прочитал в школе",
};

describe("BookViewModal: ссылка на страницу книги (единый каталог, 19.08)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    { source: "bookstrata", externalId: "42", openLibraryKey: "site-42" },
    { id: "local-42", catalogId: 42 },
  ])("находит книгу из поиска и редактора по каталожному ID %o", (identity) => {
    render(
      <MemoryRouter>
        <BookViewModal
          isOpen
          book={{ title: "Дюна", ...identity }}
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole("button", { name: "Читаю" })).toBeVisible();
  });

  it("длинное описание свёрнуто: видна кнопка «Показать полностью», текст обрезан классом", () => {
    const longDescription = "Очень длинное описание книги. ".repeat(30);
    render(
      <MemoryRouter>
        <BookViewModal
          isOpen
          book={{ ...baseBook, description: longDescription }}
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    );

    const desc = screen.getByText((content) =>
      content.startsWith("Очень длинное описан"),
    );
    expect(desc.className).toContain("line-clamp-5");
    expect(
      screen.getByRole("button", { name: /показать полностью/i }),
    ).toBeInTheDocument();
  });

  it("клик «Показать полностью» разворачивает описание", () => {
    const longDescription = "Очень длинное описание книги. ".repeat(30);
    render(
      <MemoryRouter>
        <BookViewModal
          isOpen
          book={{ ...baseBook, description: longDescription }}
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /показать полностью/i }),
    );
    const desc = screen.getByText((content) =>
      content.startsWith("Очень длинное описан"),
    );
    expect(desc.className).not.toContain("line-clamp-5");
    expect(
      screen.getByRole("button", { name: /свернуть/i }),
    ).toBeInTheDocument();
  });

  it("короткое описание без кнопки сворачивания", () => {
    render(
      <MemoryRouter>
        <BookViewModal isOpen book={baseBook} onClose={vi.fn()} />
      </MemoryRouter>,
    );

    expect(
      screen.queryByRole("button", { name: /показать полностью|свернуть/i }),
    ).not.toBeInTheDocument();
  });

  it("published-книга с slug → кнопка «Страница книги» с ?from=tierListId", () => {
    render(
      <MemoryRouter>
        <BookViewModal
          isOpen
          book={{ ...baseBook, status: "published", slug: "1984" } as never}
          onClose={() => {}}
          tierListId="list-1"
        />
      </MemoryRouter>,
    );
    const link = screen.getByRole("link", { name: "Открыть страницу книги" });
    expect(link).toHaveAttribute("href", "/books/1984?from=list-1");
  });

  it("published-книга: без tierListId ссылка без ?from", () => {
    render(
      <MemoryRouter>
        <BookViewModal
          isOpen
          book={{ ...baseBook, status: "published", slug: "1984" } as never}
          onClose={() => {}}
        />
      </MemoryRouter>,
    );
    const link = screen.getByRole("link", { name: "Открыть страницу книги" });
    expect(link).toHaveAttribute("href", "/books/1984");
  });

  it("draft-книга → ссылки на страницу книги нет", () => {
    render(
      <MemoryRouter>
        <BookViewModal
          isOpen
          book={{ ...baseBook, status: "draft", slug: null } as never}
          onClose={() => {}}
          tierListId="list-1"
        />
      </MemoryRouter>,
    );
    expect(
      screen.queryByRole("link", { name: "Открыть страницу книги" }),
    ).not.toBeInTheDocument();
  });

  it("автор есть в каталоге → имя автора и «ещё от автора» ведут на /authors/{slug}", () => {
    render(
      <MemoryRouter>
        <BookViewModal
          isOpen
          book={{ ...baseBook, authorSlug: "george-orwell" } as never}
          onClose={() => {}}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "Джордж Оруэлл" })).toHaveAttribute(
      "href",
      "/authors/george-orwell",
    );
    expect(
      screen.getByRole("link", { name: /ещё от автора/i }),
    ).toHaveAttribute("href", "/authors/george-orwell");
  });

  it("автора нет в каталоге → имя текстом, «ещё от автора» нет", () => {
    render(
      <MemoryRouter>
        <BookViewModal isOpen book={baseBook as never} onClose={() => {}} />
      </MemoryRouter>,
    );

    expect(
      screen.queryByRole("link", { name: "Джордж Оруэлл" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /ещё от автора/i }),
    ).not.toBeInTheDocument();
  });

  it("published без slug → ссылки нет", () => {
    render(
      <MemoryRouter>
        <BookViewModal
          isOpen
          book={{ ...baseBook, status: "published", slug: null } as never}
          onClose={() => {}}
        />
      </MemoryRouter>,
    );
    expect(
      screen.queryByRole("link", { name: "Открыть страницу книги" }),
    ).not.toBeInTheDocument();
  });

  describe("перенос книги в тир внутри модального окна редактора", () => {
    const tiers = [
      { id: "tier-s", title: "Шедевр", color: "#FF6B6B", bookIds: [] },
      { id: "tier-a", title: "Отлично", color: "#4ECDC4", bookIds: ["1"] },
    ];

    it("показывает полки тир-листа в режиме редактирования и переносит книгу по клику", () => {
      const onMoveToTier = vi.fn();
      const onClose = vi.fn();

      render(
        <MemoryRouter>
          <BookViewModal
            isOpen
            book={baseBook as never}
            onClose={onClose}
            tiers={tiers}
            currentTierId="tier-a"
            onMoveToTier={onMoveToTier}
          />
        </MemoryRouter>,
      );

      expect(screen.getByText(/поставить на полку/i)).toBeInTheDocument();
      const tierSBtn = screen.getByRole("button", { name: /Шедевр/ });
      const tierABtn = screen.getByRole("button", { name: /Отлично/ });

      expect(tierSBtn).toBeEnabled();
      expect(tierABtn).toBeDisabled();

      fireEvent.click(tierSBtn);
      expect(onMoveToTier).toHaveBeenCalledWith("1", "tier-s");
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("показывает кнопку «Без рейтинга», если книга сейчас в тире", () => {
      const onMoveToTier = vi.fn();
      render(
        <MemoryRouter>
          <BookViewModal
            isOpen
            book={baseBook as never}
            onClose={vi.fn()}
            tiers={tiers}
            currentTierId="tier-a"
            onMoveToTier={onMoveToTier}
          />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole("button", { name: /без рейтинга/i }));
      expect(onMoveToTier).toHaveBeenCalledWith("1", UNRANKED_AREA_ID);
    });

    it("не показывает выбор тира в режиме только чтения (isReadOnly)", () => {
      render(
        <MemoryRouter>
          <BookViewModal
            isOpen
            book={baseBook as never}
            onClose={vi.fn()}
            isReadOnly
            tiers={tiers}
            currentTierId="tier-a"
            onMoveToTier={vi.fn()}
          />
        </MemoryRouter>,
      );

      expect(screen.queryByText(/поставить на полку/i)).not.toBeInTheDocument();
    });

    it("показывает тост с названием книги и полки после переноса", () => {
      const onMoveToTier = vi.fn();

      render(
        <MemoryRouter>
          <BookViewModal
            isOpen
            book={baseBook as never}
            onClose={vi.fn()}
            tiers={tiers}
            currentTierId="tier-a"
            onMoveToTier={onMoveToTier}
          />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole("button", { name: /Шедевр/ }));

      expect(sileo.success).toHaveBeenCalledWith(
        expect.objectContaining({
          description: "«1984» → «Шедевр»",
        }),
      );
    });

    it("кнопки полок рассчитаны на тач: min-h-11 и перенос длинных названий", () => {
      const longTitle =
        "Очень длинное название полки, которое не должно ломать вёрстку";

      render(
        <MemoryRouter>
          <BookViewModal
            isOpen
            book={baseBook as never}
            onClose={vi.fn()}
            tiers={[
              {
                id: "tier-long",
                title: longTitle,
                color: "#000000",
                bookIds: [],
              },
            ]}
            currentTierId="tier-a"
            onMoveToTier={vi.fn()}
          />
        </MemoryRouter>,
      );

      const longBtn = screen.getByRole("button", { name: /Очень длинное/ });

      expect(longBtn).toHaveClass("min-h-11");
      expect(longBtn).toHaveClass("max-w-full");
      // Tailwind 4: и break-words, и wrap-break-word допустимы
      expect(screen.getByText(longTitle).className).toMatch(/break-word/);
    });

    it("подписывает личные статусы как «Моя полка», чтобы не путать с полками тир-листа", () => {
      render(
        <MemoryRouter>
          <BookViewModal
            isOpen
            book={baseBook as never}
            onClose={vi.fn()}
            tiers={tiers}
            currentTierId="tier-a"
            onMoveToTier={vi.fn()}
          />
        </MemoryRouter>,
      );

      expect(screen.getByText("Моя полка")).toBeInTheDocument();
    });

    it("вызывает onEdit и onDelete на мобильных (скрыты на десктопе через md:hidden) и закрывает просмотр", () => {
      const onEdit = vi.fn();
      const onDelete = vi.fn();
      const onClose = vi.fn();

      render(
        <MemoryRouter>
          <BookViewModal
            isOpen
            book={baseBook as never}
            onClose={onClose}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        </MemoryRouter>,
      );

      const editBtn = screen.getByRole("button", { name: /редактировать/i });
      const deleteBtn = screen.getByRole("button", { name: /удалить книгу/i });

      expect(editBtn).toHaveClass("md:hidden");
      expect(deleteBtn).toHaveClass("md:hidden");

      fireEvent.click(editBtn);
      expect(onEdit).toHaveBeenCalledWith(baseBook);

      fireEvent.click(deleteBtn);
      expect(onDelete).toHaveBeenCalledWith("1");
      expect(onClose).toHaveBeenCalledTimes(2);
    });
  });

  it("не показывает каталожную Book.rating: только рейтинг читателей с сервера", async () => {
    const { getBookRatings } = await import("@/lib/ratingsApi");
    vi.mocked(getBookRatings).mockResolvedValue({
      count: 0,
      averages: { style: 9 },
      overall: null,
      categories: {},
    } as never);

    render(
      <MemoryRouter>
        <BookViewModal
          isOpen
          book={{ ...baseBook, rating: 9.2 } as never}
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    );

    // Редакционная оценка каталога в модалке не выводится
    expect(screen.queryByText("9.2")).toBeNull();
  });

  it("показывает средний балл читателей, когда оценки есть", async () => {
    const { getBookRatings } = await import("@/lib/ratingsApi");
    vi.mocked(getBookRatings).mockResolvedValue({
      count: 3,
      averages: {},
      overall: 6.5,
      categories: {},
    } as never);

    render(
      <MemoryRouter>
        <BookViewModal isOpen book={baseBook as never} onClose={vi.fn()} />
      </MemoryRouter>,
    );

    expect(await screen.findByText("6.5")).toBeInTheDocument();
  });
});

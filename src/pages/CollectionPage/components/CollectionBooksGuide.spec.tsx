import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { CollectionBooksGuide } from "./CollectionBooksGuide";
import { ThemeProvider } from "@/themes/ThemeProvider";
import { autumnTheme } from "@/themes/themes/autumn";
import type { Tier, Book } from "@/types";

const mockTiers: Record<string, Tier> = {
  tier_master: {
    id: "tier_master",
    title: "Шедевр",
    color: "#ef4444",
    bookIds: ["b1", "b2"],
  },
  tier_great: {
    id: "tier_great",
    title: "Отлично",
    color: "#f97316",
    bookIds: ["b3"],
  },
};

const mockBooks: Record<string, Book> = {
  b1: {
    id: "b1",
    title: "Властелин Колец",
    author: "Дж. Р. Р. Толкин",
    coverImageUrl: "/images/mistborn.jpeg",
    description: "Эпическое фэнтези о Кольце Всевластия.",
    slug: "vlastelin-kolec",
    authorSlug: "tolkien",
    genre: "Фэнтези",
  },
  b2: {
    id: "b2",
    title: "Имя ветра",
    author: "Патрик Ротфусс",
    coverImageUrl: "/images/wind.jpeg",
    description: "История Квоута — мага и музыканта.",
    slug: "imya-vetra",
    genre: "Героическое фэнтези",
  },
  b3: {
    id: "b3",
    title: "Ведьмак",
    author: "Анджей Сапковский",
    coverImageUrl: "/images/witcher.jpeg",
    description: "Приключения охотника на чудовищ.",
    slug: "vedmak",
    genre: "Темное фэнтези",
  },
};

describe("CollectionBooksGuide", () => {
  it("рендерит заголовок секции h2 и заголовки книг h3 с авторами и описанием", () => {
    render(
      <MemoryRouter>
        <CollectionBooksGuide
          tiers={mockTiers}
          tierOrder={["tier_master", "tier_great"]}
          books={mockBooks}
        />
      </MemoryRouter>,
    );

    // Секционный заголовок
    expect(
      screen.getByRole("heading", { level: 2, name: /Гид по книгам рейтинга/i }),
    ).toBeInTheDocument();

    // Уровни тиров
    expect(screen.getAllByText("Шедевр").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Отлично").length).toBeGreaterThan(0);

    // Заголовки книг h3
    expect(
      screen.getByRole("heading", { level: 3, name: /Властелин Колец/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: /Имя ветра/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: /Ведьмак/i }),
    ).toBeInTheDocument();

    // Авторы и описания
    const authorLink = screen.getByRole("link", { name: "Дж. Р. Р. Толкин" });
    expect(authorLink).toHaveAttribute("href", "/authors/tolkien");
    expect(
      screen.getByText("Эпическое фэнтези о Кольце Всевластия."),
    ).toBeInTheDocument();

    // Ссылки на книги
    const bookLinks = screen.getAllByRole("link", { name: /Властелин Колец/i });
    expect(bookLinks.length).toBeGreaterThan(0);
    expect(bookLinks[0]).toHaveAttribute("href", "/books/vlastelin-kolec");
  });

  it("вызывает onToggleShelf при клике по кнопке полки", () => {
    const handleToggle = vi.fn();

    render(
      <MemoryRouter>
        <CollectionBooksGuide
          tiers={mockTiers}
          tierOrder={["tier_master", "tier_great"]}
          books={mockBooks}
          shelfStatuses={{ b1: "want_to_read" }}
          onToggleShelf={handleToggle}
        />
      </MemoryRouter>,
    );

    // У книги b1 активен статус "В планах"
    const inPlanButtons = screen.getAllByRole("button", { name: /В планах/i });
    expect(inPlanButtons.length).toBeGreaterThan(0);

    // У книги b2 кнопка "Хочу прочитать"
    const wantButtons = screen.getAllByRole("button", { name: /Хочу прочитать/i });
    expect(wantButtons.length).toBeGreaterThan(0);

    fireEvent.click(wantButtons[0]);
    expect(handleToggle).toHaveBeenCalledWith(
      expect.objectContaining({ id: "b2" }),
      "want_to_read",
    );
  });

  it("отображает кастомный критерий тира из данных tier.description", () => {
    const customTiers: Record<string, Tier> = {
      tier_custom: {
        id: "tier_custom",
        title: "Золотой фонд",
        color: "#f59e0b",
        description: "Книги с невероятной концовкой",
        bookIds: ["b1"],
      },
    };

    render(
      <MemoryRouter>
        <CollectionBooksGuide
          tiers={customTiers}
          tierOrder={["tier_custom"]}
          books={mockBooks}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("— Книги с невероятной концовкой")).toBeInTheDocument();
  });

  it("рендерит семантические классы для тем оформления (осенняя и др.)", () => {
    const { container } = render(
      <MemoryRouter>
        <ThemeProvider theme={autumnTheme}>
          <CollectionBooksGuide
            tiers={mockTiers}
            tierOrder={["tier_master"]}
            books={mockBooks}
            shelfStatuses={{ b1: "want_to_read" }}
            onToggleShelf={() => {}}
          />
        </ThemeProvider>
      </MemoryRouter>,
    );

    const guideSection = container.querySelector(".collection-books-guide");
    expect(guideSection).toBeInTheDocument();
    expect(container.querySelector(".collection-books-guide-heading")).toBeInTheDocument();
    expect(container.querySelector(".collection-books-guide-badge")).toBeInTheDocument();
    expect(container.querySelector(".collection-books-guide-text")).toBeInTheDocument();
    expect(container.querySelector(".collection-books-guide-card")).toBeInTheDocument();
    expect(container.querySelector(".collection-books-guide-card-title")).toBeInTheDocument();
    expect(container.querySelector(".collection-books-guide-card-author")).toBeInTheDocument();
    expect(container.querySelector(".collection-books-guide-card-desc")).toBeInTheDocument();
    expect(container.querySelector(".collection-books-guide-btn-want")).toBeInTheDocument();
  });

  it("длинная аннотация обрезается до двух предложений", () => {
    const books: Record<string, Book> = {
      b1: {
        ...mockBooks.b1,
        description:
          "Первое предложение аннотации. Второе предложение аннотации. Третий фрагмент не должен попасть в гид и раскрывает финал сюжета подробно.",
      },
    };

    const { container } = render(
      <MemoryRouter>
        <CollectionBooksGuide tiers={mockTiers} tierOrder={["tier_master"]} books={books} />
      </MemoryRouter>,
    );

    const desc = container.querySelector(".collection-books-guide-card-desc");
    expect(desc?.textContent).toContain("Первое предложение аннотации. Второе предложение аннотации.");
    expect(desc?.textContent).not.toContain("Третий фрагмент");
    expect(desc?.textContent).toContain("…");
  });

  it("очень длинное первое предложение обрезается по границе слова до ~280 символов", () => {
    const longSentence = `Очень длинное предложение без конца ${"и слова продолжаются дальше ".repeat(12)}`;
    const books: Record<string, Book> = {
      b1: { ...mockBooks.b1, description: longSentence },
    };

    const { container } = render(
      <MemoryRouter>
        <CollectionBooksGuide tiers={mockTiers} tierOrder={["tier_master"]} books={books} />
      </MemoryRouter>,
    );

    const desc = container.querySelector(".collection-books-guide-card-desc");
    expect(desc?.textContent?.length ?? 999).toBeLessThanOrEqual(281);
    expect(desc?.textContent).toContain("Очень длинное предложение без конца");
  });

  it("показывает рейтинг книги, когда он есть в данных", () => {
    const books: Record<string, Book> = {
      b1: { ...mockBooks.b1, rating: 7.1 },
      b2: { ...mockBooks.b2 },
    };

    render(
      <MemoryRouter>
        <CollectionBooksGuide tiers={mockTiers} tierOrder={["tier_master"]} books={books} />
      </MemoryRouter>,
    );

    expect(screen.getByText("7,1")).toBeInTheDocument();
  });

  it("градиентный цвет тира: шапка — градиент, бейдж карточки — первый стоп", () => {
    const gradientTiers: Record<string, Tier> = {
      tier_grad: {
        id: "tier_grad",
        title: "Неон",
        color: "linear-gradient(180deg, #8b5cf6, #ec4899)",
        bookIds: ["b1"],
      },
    };

    const { container } = render(
      <MemoryRouter>
        <CollectionBooksGuide
          tiers={gradientTiers}
          tierOrder={["tier_grad"]}
          books={mockBooks}
        />
      </MemoryRouter>,
    );

    // Шапка уровня залита градиентом (background, а не backgroundColor)
    const headerBadge = screen.getAllByText("Неон")[0];
    expect(headerBadge.style.background).toContain("linear-gradient");
    expect(headerBadge.style.background).toContain("#8b5cf6");

    // Бейдж на карточке книги: альфа-подложка и текст — первый стоп градиента
    const cardBadge = screen.getAllByText("Неон")[1];
    expect(cardBadge.style.color.toLowerCase()).toBe("#8b5cf6");
    expect(cardBadge.style.backgroundColor.toLowerCase()).toBe("#8b5cf620");

    expect(container.querySelector(".collection-books-guide")).toBeInTheDocument();
  });

  it("целый рейтинг форматируется без дробной части", () => {
    const books: Record<string, Book> = {
      b1: { ...mockBooks.b1, rating: 9 },
    };

    render(
      <MemoryRouter>
        <CollectionBooksGuide tiers={mockTiers} tierOrder={["tier_master"]} books={books} />
      </MemoryRouter>,
    );

    expect(screen.getByText("9")).toBeInTheDocument();
  });

  it("затемняет карточки из dimmedBookIds (фильтр по настроению с полки)", () => {
    const { container } = render(
      <MemoryRouter>
        <CollectionBooksGuide
          tiers={mockTiers}
          tierOrder={["tier_master"]}
          books={mockBooks}
          dimmedBookIds={new Set(["b2"])}
        />
      </MemoryRouter>,
    );

    const dimmed = container.querySelector('[data-book-id="b2"]');
    const normal = container.querySelector('[data-book-id="b1"]');
    expect(dimmed?.className).toContain("opacity-25");
    expect(normal?.className).not.toContain("opacity-25");
  });
});

describe("CollectionBooksGuide — фильтр по ярусам", () => {
  const renderGuide = () =>
    render(
      <MemoryRouter>
        <CollectionBooksGuide
          tiers={mockTiers}
          tierOrder={["tier_master", "tier_great"]}
          books={mockBooks}
        />
      </MemoryRouter>,
    );

  it("рендерит чипы «Все» и по ярусу с количеством книг", () => {
    renderGuide();
    expect(screen.getByRole("button", { name: "Все (3)" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Шедевр (2)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Отлично (1)" })).toBeInTheDocument();
  });

  it("клик по ярусу оставляет только его книги, «Все» возвращает список", () => {
    renderGuide();
    fireEvent.click(screen.getByRole("button", { name: "Шедевр (2)" }));

    expect(screen.getByRole("button", { name: "Шедевр (2)" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("heading", { level: 3, name: /Ведьмак/i })).toBeNull();
    expect(screen.getByRole("heading", { level: 3, name: /Властелин Колец/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: /Имя ветра/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Все (3)" }));
    expect(screen.getByRole("heading", { level: 3, name: /Ведьмак/i })).toBeInTheDocument();
  });
});

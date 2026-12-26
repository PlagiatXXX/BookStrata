import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { BookTierListsSection } from "./BookTierListsSection";
import type { BookPageTierList } from "@/lib/bookApi";

function makeTierList(
  index: number,
  overrides: Partial<BookPageTierList> = {},
): BookPageTierList {
  return {
    id: `tl-${index}`,
    slug: `tier-list-${index}`,
    title: `Тир-лист ${index}`,
    isPublic: true,
    authorUsername: `reader${index}`,
    coverImageUrl: null,
    likesCount: index * 10,
    booksCount: index * 5,
    publishedAt: "2026-12-24T10:00:00.000Z",
    bookTier: { title: "Шедевр", color: "#FF6B6B" },
    ...overrides,
  };
}

function renderSection(
  tierLists: BookPageTierList[],
  onCollapseScroll = vi.fn(),
) {
  render(
    <MemoryRouter>
      <BookTierListsSection
        tierLists={tierLists}
        onCollapseScroll={onCollapseScroll}
      />
    </MemoryRouter>,
  );
  return { onCollapseScroll };
}

describe("BookTierListsSection", () => {
  it("показывает только собственную обложку тир-листа, без неё оставляет однотонный фон", () => {
    renderSection([makeTierList(1, { coverImageUrl: "/uploads/list.jpg" }), makeTierList(2)]);
    const [withCover, withoutCover] = screen.getAllByRole("link");
    expect(withCover.querySelectorAll("img")).toHaveLength(1);
    expect(withCover.querySelector("img")).toHaveAttribute("src", "/uploads/list.jpg");
    expect(withoutCover.querySelector("img")).toBeNull();
    expect(withoutCover.firstElementChild?.childElementCount).toBe(0);
  });

  it("показывает число публичных тир-листов, первые три карточки и счётчик", () => {
    renderSection([
      makeTierList(1),
      makeTierList(2),
      makeTierList(3),
      makeTierList(4),
      makeTierList(5),
      makeTierList(6),
      makeTierList(7),
    ]);

    const heading = screen.getByRole("heading", {
      name: /Встречается в тир-листах/,
    });
    expect(heading).toHaveTextContent("7");

    expect(screen.getByText("Тир-лист 1")).toBeTruthy();
    expect(screen.getByText("Тир-лист 2")).toBeTruthy();
    expect(screen.getByText("Тир-лист 3")).toBeTruthy();
    expect(screen.queryByText("Тир-лист 4")).toBeNull();

    expect(screen.getByText("Показано 3 из 7")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Показать ещё 3 тир-листа" }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Свернуть" })).toBeNull();
  });

  it("раскрывает следующую тройку, остаток и добавляет «Свернуть»", async () => {
    const user = userEvent.setup();
    renderSection(
      Array.from({ length: 7 }, (_, i) => makeTierList(i + 1)),
    );

    await user.click(
      screen.getByRole("button", { name: "Показать ещё 3 тир-листа" }),
    );

    expect(screen.getByText("Тир-лист 4")).toBeTruthy();
    expect(screen.getByText("Тир-лист 6")).toBeTruthy();
    expect(screen.queryByText("Тир-лист 7")).toBeNull();
    expect(screen.getByText("Показано 6 из 7")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Показать ещё 1 тир-лист" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Свернуть" })).toBeTruthy();

    await user.click(
      screen.getByRole("button", { name: "Показать ещё 1 тир-лист" }),
    );

    expect(screen.getByText("Тир-лист 7")).toBeTruthy();
    expect(screen.getByText("Показано 7 из 7")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: /Показать ещё/ }),
    ).toBeNull();
    // «Свернуть» остаётся и после загрузки всех списков
    expect(screen.getByRole("button", { name: "Свернуть" })).toBeTruthy();
  });

  it("«Свернуть» оставляет первые три карточки, просит прокрутку и ставит фокус на заголовок", async () => {
    const user = userEvent.setup();
    const { onCollapseScroll } = renderSection(
      Array.from({ length: 5 }, (_, i) => makeTierList(i + 1)),
    );

    await user.click(
      screen.getByRole("button", { name: "Показать ещё 2 тир-листа" }),
    );
    expect(screen.getByText("Тир-лист 5")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Свернуть" }));

    expect(screen.queryByText("Тир-лист 4")).toBeNull();
    expect(screen.queryByText("Тир-лист 5")).toBeNull();
    expect(screen.getByText("Показано 3 из 5")).toBeTruthy();
    expect(onCollapseScroll).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: /Встречается в тир-листах/ }),
    );
    expect(screen.queryByRole("button", { name: "Свернуть" })).toBeNull();
  });

  it("показывает уровень книги из тир-листа, «Без ряда» и доступную статистику", () => {
    renderSection([
      makeTierList(1, {
        title: "С моим рядом",
        likesCount: 24,
        booksCount: 12,
        commentsCount: 5,
        bookTier: { title: "Отлично", color: "#4ECDC4" },
      }),
      makeTierList(2, {
        title: "Список без ряда",
        bookTier: null,
        likesCount: 8,
        booksCount: 3,
      }),
      makeTierList(3, {
        title: "Без комментариев",
        bookTier: { title: "Отлично", color: "#4ECDC4" },
        likesCount: 1,
        booksCount: 2,
      }),
    ]);

    const cardWithTier = screen.getByRole("link", {
      name: /С моим рядом/,
    });
    expect(within(cardWithTier).getByText("Отлично")).toBeTruthy();
    expect(within(cardWithTier).getByLabelText("Лайков: 24")).toBeTruthy();
    expect(
      within(cardWithTier).getByLabelText("Комментариев: 5"),
    ).toBeTruthy();
    expect(within(cardWithTier).getByLabelText("Книг: 12")).toBeTruthy();
    expect(cardWithTier.getAttribute("href")).toBe("/tier-lists/tier-list-1");

    const cardWithoutTier = screen.getByRole("link", {
      name: /Список без ряда/,
    });
    expect(within(cardWithoutTier).getByText("Без ряда")).toBeTruthy();
    expect(
      within(cardWithoutTier).queryByLabelText(/Комментариев/),
    ).toBeNull();

    const cardWithoutComments = screen.getByRole("link", {
      name: /Без комментариев/,
    });
    expect(within(cardWithoutComments).getByText("Отлично")).toBeTruthy();
    expect(
      within(cardWithoutComments).queryByLabelText(/Комментариев/),
    ).toBeNull();
  });

  it("при трёх и менее тир-листах не показывает счётчик и кнопки раскрытия", () => {
    renderSection([makeTierList(1), makeTierList(2), makeTierList(3)]);

    expect(screen.getByText("Тир-лист 3")).toBeTruthy();
    expect(screen.queryByText(/Показано \d+ из \d+/)).toBeNull();
    expect(
      screen.queryByRole("button", { name: /Показать ещё/ }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: "Свернуть" })).toBeNull();
  });

  it("ссылка ведёт по id, если у тир-листа нет slug", () => {
    renderSection([makeTierList(1, { slug: null, id: "uuid-1" })]);

    expect(
      screen.getByRole("link", { name: /Тир-лист 1/ }).getAttribute("href"),
    ).toBe("/tier-lists/uuid-1");
  });
});

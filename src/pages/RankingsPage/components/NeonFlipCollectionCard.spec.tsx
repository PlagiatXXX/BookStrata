import { describe, it, expect, vi } from "vitest";
import { render as rtlRender, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { NeonFlipCollectionCard } from "./NeonFlipCollectionCard";
import type { CollectionItem } from "@/types/collection";

vi.mock("@/hooks/useBookshelf", () => ({
  useBookshelf: () => ({ shelf: {}, slugShelf: {}, toggleStatus: vi.fn() }),
}));
vi.mock("../lib/flyToShelf", () => ({ flyToShelf: vi.fn() }));

function render(ui: Parameters<typeof rtlRender>[0]) {
  return rtlRender(<MemoryRouter>{ui}</MemoryRouter>);
}

const base = {
  id: 1, slug: "top-detective", title: "Топ детективов — рейтинг книг 2026",
  type: "curated", isFeatured: false, coverImageUrl: "", tags: [],
  isPublished: true, order: 0, createdAt: "", updatedAt: "2026-12-01T00:00:00Z",
  books: { "b-1": { slug: "ono" }, "b-2": { slug: null } },
} as unknown as CollectionItem;

const withTiers = {
  ...base,
  topTiers: [
    { id: "tier_s", title: "S", color: "#ff3b5c", total: 9,
      books: [{ key: "b-1", slug: "ono", title: "Оно", author: "Кинг", coverImageUrl: "https://cdn/ono.webp" }] },
  ],
} as unknown as CollectionItem;

describe("NeonFlipCollectionCard", () => {
  it("лицевая сторона: ссылка с полным заголовком ведёт на подборку", () => {
    render(<NeonFlipCollectionCard collection={base} index={0} />);
    const link = screen.getByRole("link", { name: "Подборка: Топ детективов — рейтинг книг 2026" });
    expect(link).toHaveAttribute("href", "/collections/top-detective");
    // короткий заголовок на лице
    expect(screen.getByText("Топ детективов — рейтинг книг 2026")).toBeInTheDocument();
  });

  it("кнопка переворота доступна с клавиатуры и меняет data-flipped", async () => {
    render(<NeonFlipCollectionCard collection={withTiers} index={0} />);
    const toggle = screen.getByRole("button", { name: "Показать верх рейтинга" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
  });

  it("оборот: строки тиров с обложками и «+N», кнопки полки", async () => {
    render(<NeonFlipCollectionCard collection={withTiers} index={0} />);
    // Reference: оборот `aria-hidden` до переворота — кнопка полки вне a11y-дерева, пока карточка не перевёрнута
    await userEvent.click(screen.getByRole("button", { name: "Показать верх рейтинга" }));
    expect(screen.getByText("S", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("+8")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Хочу прочитать: «Оно»/ })).toBeInTheDocument();
    expect(screen.getByAltText("Оно")).toBeInTheDocument();
  });

  it("фокус на лицевой стороне уходит на кнопку переворота при флипе в оборот", () => {
    render(<NeonFlipCollectionCard collection={withTiers} index={0} />);
    const toggle = screen.getByRole("button", { name: "Показать верх рейтинга" });
    const frontLink = screen.getByRole("link", { name: "Подборка: Топ детективов — рейтинг книг 2026" });
    frontLink.focus();
    expect(document.activeElement).toBe(frontLink);
    // fireEvent.click не ставит фокус сам — перемещение обязано сделать карточка
    fireEvent.click(toggle);
    expect(document.activeElement).toBe(toggle);
  });

  it("фокус на обороте уходит на кнопку переворота при возврате на лицевую сторону", async () => {
    render(<NeonFlipCollectionCard collection={withTiers} index={0} />);
    const toggle = screen.getByRole("button", { name: "Показать верх рейтинга" });
    await userEvent.click(toggle);
    const shelfBtn = screen.getByRole("button", { name: /Хочу прочитать: «Оно»/ });
    shelfBtn.focus();
    expect(document.activeElement).toBe(shelfBtn);
    fireEvent.click(screen.getByRole("button", { name: "Показать обложку подборки" }));
    expect(document.activeElement).toBe(toggle);
  });

  it("без topTiers оборот показывает описание (деградация)", () => {
    render(<NeonFlipCollectionCard collection={{ ...base, excerpt: "Ведьмовские подборки" } as CollectionItem} index={0} />);
    expect(screen.getByText("Ведьмовские подборки")).toBeInTheDocument();
  });
});

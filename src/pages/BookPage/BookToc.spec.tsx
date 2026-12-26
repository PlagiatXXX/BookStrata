// src/pages/BookPage/BookToc.spec.tsx
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { BookToc } from "./BookToc";
import { formatTocCount, scrollToSection } from "./toc/tocUtils";
import type { TocItem } from "./toc/buildTocItems";

const items: TocItem[] = [
  { id: "guide", label: "Стоит ли читать?" },
  { id: "characters", label: "Ключевые герои", count: 3 },
  {
    id: "discussion",
    label: "Отзывы и обсуждение",
    count: 12,
    countLabel: "в обсуждении",
  },
];

describe("formatTocCount", () => {
  it("отзывы — в склонении «мысль/мысли/мыслей»", () => {
    expect(formatTocCount({ id: "discussion", label: "x", count: 1 })).toBe(
      "1 мысль",
    );
    expect(formatTocCount({ id: "discussion", label: "x", count: 3 })).toBe(
      "3 мысли",
    );
    expect(formatTocCount({ id: "discussion", label: "x", count: 12 })).toBe(
      "12 мыслей",
    );
  });

  it("герои — просто число, без подписи не выводим", () => {
    expect(formatTocCount({ id: "characters", label: "x", count: 4 })).toBe(
      "4",
    );
    expect(formatTocCount({ id: "guide", label: "x" })).toBeNull();
  });
});

describe("BookToc", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("выводит пункты в переданном порядке и подписывает навигацию", () => {
    render(<BookToc items={items} activeId="guide" />);
    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "#guide",
      "#characters",
      "#discussion",
    ]);
    expect(
      screen.getByRole("navigation", { name: "Содержание страницы книги" }),
    ).toBeInTheDocument();
  });

  it("активный пункт помечен aria-current", () => {
    render(<BookToc items={items} activeId="characters" />);
    expect(
      screen.getByRole("link", { name: /Ключевые герои/i }),
    ).toHaveAttribute("aria-current", "true");
    expect(
      screen.getByRole("link", { name: /Стоит ли читать/i }),
    ).not.toHaveAttribute("aria-current");
  });

  it("клик сообщает о выборе и прокручивает к секции", () => {
    const onSelect = vi.fn();
    document.body.insertAdjacentHTML(
      "beforeend",
      '<div id="discussion"></div>',
    );
    render(<BookToc items={items} activeId="guide" onSelect={onSelect} />);

    fireEvent.click(screen.getByRole("link", { name: /Отзывы и обсуждение/i }));

    expect(onSelect).toHaveBeenCalledWith("discussion");
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    document.getElementById("discussion")?.remove();
  });

  it("не рендерится без пунктов", () => {
    const { container } = render(<BookToc items={[]} activeId={null} />);
    expect(container.querySelector("nav")).toBeNull();
  });
});

describe("scrollToSection", () => {
  it("ничего не делает, если секции нет", () => {
    Element.prototype.scrollIntoView = vi.fn();
    scrollToSection("missing");
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
  });
});

// src/pages/BookPage/BookTocMobile.spec.tsx
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BookTocMobile } from "./BookTocMobile";
import type { TocItem } from "./toc/buildTocItems";

const items: TocItem[] = [
  { id: "guide", label: "Стоит ли читать?" },
  { id: "discussion", label: "Отзывы и обсуждение", count: 12 },
];

function setScrollY(value: number) {
  Object.defineProperty(window, "scrollY", {
    value,
    writable: true,
    configurable: true,
  });
}

describe("BookTocMobile", () => {
  beforeEach(() => {
    setScrollY(0);
    Element.prototype.scrollIntoView = vi.fn();
    document.body.innerHTML =
      '<div id="guide"></div><div id="discussion"></div>';
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("кнопка скрыта до прокрутки героя и появляется после", () => {
    render(<BookTocMobile items={items} activeId="guide" />);
    const button = screen.getByRole("button", { name: /содержание/i });
    expect(button.className).toContain("opacity-0");

    setScrollY(700);
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(button.className).toContain("opacity-100");
  });

  it("открывает панель с пунктами и активным пунктом", async () => {
    const user = userEvent.setup();
    render(<BookTocMobile items={items} activeId="discussion" />);

    await user.click(screen.getByRole("button", { name: /содержание/i }));

    const dialog = screen.getByRole("dialog", {
      name: "Содержание страницы книги",
    });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(
      screen.getByRole("link", { name: /Отзывы и обсуждение/i }),
    ).toHaveAttribute("aria-current", "true");
  });

  it("Escape закрывает и возвращает фокус на кнопку", async () => {
    const user = userEvent.setup();
    render(<BookTocMobile items={items} activeId="guide" />);
    const button = screen.getByRole("button", { name: /содержание/i });
    await user.click(button);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("клик по фону закрывает панель", async () => {
    const user = userEvent.setup();
    render(<BookTocMobile items={items} activeId="guide" />);
    await user.click(screen.getByRole("button", { name: /содержание/i }));

    const backdrop = document.querySelector(
      '[aria-hidden="true"].absolute.inset-0',
    );
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop!);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("переход по пункту сообщает id, закрывает панель и прокручивает", async () => {
    vi.useFakeTimers();
    const onSelect = vi.fn();
    render(
      <BookTocMobile items={items} activeId="guide" onSelect={onSelect} />,
    );

    fireEvent.click(screen.getByRole("button", { name: /содержание/i }));
    fireEvent.click(screen.getByRole("link", { name: /Отзывы и обсуждение/i }));

    expect(onSelect).toHaveBeenCalledWith("discussion");
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => {
      vi.runAllTimers();
    });
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("без пунктов не рендерит ничего", () => {
    const { container } = render(<BookTocMobile items={[]} activeId={null} />);
    expect(container.firstChild).toBeNull();
  });
});

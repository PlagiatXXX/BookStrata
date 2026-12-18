import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ScrollToTopButton } from "./ScrollToTopButton";

function setScrollY(value: number) {
  Object.defineProperty(window, "scrollY", {
    configurable: true,
    value,
  });
}

describe("ScrollToTopButton", () => {
  afterEach(() => {
    setScrollY(0);
    vi.restoreAllMocks();
  });

  it("скрыта наверху и появляется после прокрутки", () => {
    setScrollY(0);
    render(<ScrollToTopButton variant="book" />);
    const button = screen.getByRole("button", { name: "Наверх" });
    expect(button.className).not.toContain("is-visible");

    setScrollY(500);
    fireEvent.scroll(window);
    expect(button.className).toContain("is-visible");
  });

  it("скроллит наверх плавно", () => {
    setScrollY(500);
    const scrollTo = vi.fn();
    window.scrollTo = scrollTo as never;
    render(<ScrollToTopButton variant="landing" />);

    fireEvent.click(screen.getByRole("button", { name: "Наверх" }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
  });
});

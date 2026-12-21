import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AiLibrarianWidget } from "./AiLibrarianWidget";

describe("AiLibrarianWidget", () => {
  it("по умолчанию показывает стандартный аватар Букстража", () => {
    render(<AiLibrarianWidget onClick={vi.fn()} />);

    const img = screen.getByAltText("Букстраж") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("/cosmo2.webp");
  });

  it("в теме autumn-rain показывает дождливый аватар", () => {
    render(<AiLibrarianWidget onClick={vi.fn()} theme="autumn-rain" />);

    const img = screen.getByAltText("Букстраж") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("/bukstrazh-rain-avatar.webp");
  });

  it("в теме winter-newyear показывает новогодний аватар Букстража", () => {
    const { container } = render(
      <AiLibrarianWidget onClick={vi.fn()} theme="winter-newyear" />,
    );

    const img = screen.getByAltText("Букстраж") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("/bukstrazh-newyear.webp");
    expect(container.querySelector(".ai-widget--newyear")).not.toBeNull();
  });

  it("вызывает onClick при клике по кнопке", () => {
    const onClick = vi.fn();
    render(<AiLibrarianWidget onClick={onClick} theme="winter-newyear" />);

    fireEvent.click(screen.getByRole("button", { name: /AI-библиотекарь Букстраж/i }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

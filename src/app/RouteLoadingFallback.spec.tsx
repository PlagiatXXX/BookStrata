import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RouteLoadingFallback } from "./RouteLoadingFallback";

describe("RouteLoadingFallback", () => {
  it("рендерит статичный лоадер: логотип BookStrata и текст загрузки", () => {
    render(<RouteLoadingFallback />);

    expect(screen.getByText("BookStrata")).toBeInTheDocument();
    expect(screen.getByText("Загрузка...")).toBeInTheDocument();
  });

  it("совпадает со статичным лоадером из index.html по фону и цвету логотипа", () => {
    const { container } = render(<RouteLoadingFallback />);

    const root = container.firstElementChild;
    expect(root?.className).toContain("bg-[#0b1620]");
    expect(screen.getByText("BookStrata").className).toContain(
      "text-[#d94f2b]",
    );
  });
});

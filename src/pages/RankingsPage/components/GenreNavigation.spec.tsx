// src/pages/RankingsPage/components/GenreNavigation.spec.tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { GenreNavigation } from "./GenreNavigation";

describe("GenreNavigation — навигация и доступность", () => {
  it("кнопки прокрутки карусели имеют доступные названия (aria-label)", () => {
    render(
      <MemoryRouter>
        <GenreNavigation />
      </MemoryRouter>,
    );
    expect(screen.getByRole("button", { name: "Прокрутить жанры влево" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Прокрутить жанры вправо" })).toBeInTheDocument();
  });

  it("подзаголовок про рейтинги редакции", () => {
    render(
      <MemoryRouter>
        <GenreNavigation />
      </MemoryRouter>,
    );
    expect(screen.getByText("Все рейтинги редакции по любимому жанру")).toBeInTheDocument();
  });

  it("под каруселью жанров есть кнопка «Все коллекции» на /collections", () => {
    render(
      <MemoryRouter>
        <GenreNavigation />
      </MemoryRouter>,
    );
    const link = screen.getByRole("link", { name: /Все коллекции/ });
    expect(link).toHaveProperty("href", expect.stringContaining("/collections"));
  });
});

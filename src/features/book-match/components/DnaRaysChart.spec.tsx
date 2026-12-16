import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { DnaRaysChart } from "./DnaRaysChart";
import type { ReadingProfile } from "../domain/types";

const BOOK: ReadingProfile = {
  storyFocus: 82, emotionalWeight: 78, pace: 70, darkness: 84, scope: 45, complexity: 66,
  confidence: { storyFocus: 1, emotionalWeight: 1, pace: 1, darkness: 1, scope: 1, complexity: 1 },
  source: "ai",
};

describe("DnaRaysChart", () => {
  it("рисует маркеры книги на всех шести лучах и точки только заданных осей", () => {
    render(
      <DnaRaysChart
        userAxes={{ pace: 58, darkness: 70 }}
        book={BOOK}
        bookTitle="Степной волк"
      />,
    );
    expect(document.querySelectorAll("[data-book-marker]")).toHaveLength(6);
    expect(document.querySelectorAll("[data-user-dot]")).toHaveLength(2);
    expect(document.querySelector("[data-user-dot='pace']")).not.toBeNull();
    expect(document.querySelector("[data-user-dot='scope']")).toBeNull();
  });

  it("при пустых осях владельца точек нет, книга на месте", () => {
    render(<DnaRaysChart userAxes={{}} book={BOOK} bookTitle="Степной волк" />);
    expect(document.querySelectorAll("[data-user-dot]")).toHaveLength(0);
    expect(document.querySelectorAll("[data-book-marker]")).toHaveLength(6);
  });

  it("подписи правых полюсов осей на месте, жанровой оси нет", () => {
    render(<DnaRaysChart userAxes={{}} book={BOOK} bookTitle="Степной волк" />);
    expect(screen.getByText("Погружение")).toBeInTheDocument();
    expect(screen.getByText("Многослойное")).toBeInTheDocument();
    expect(screen.queryByText("Мимо")).toBeNull();
  });
});

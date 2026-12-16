import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import type { TopicBook } from "@/types/topic";

vi.mock("../hooks/useDnaPoint", () => ({
  useDnaPoint: () => ({
    storyFocus: 80, emotionalWeight: 70, pace: 60,
    darkness: 75, scope: 30, complexity: 50,
  }),
}));

import { TopicMoodMap } from "./TopicMoodMap";

const mood = (over: Partial<TopicBook["mood"] & object> = {}) => ({
  storyFocus: 50, emotionalWeight: 50, pace: 50,
  darkness: 50, scope: 50, complexity: 50,
  ...over,
});
const book = (id: number, title: string, m: TopicBook["mood"]): TopicBook =>
  ({ id, title, mood: m } as TopicBook);

describe("TopicMoodMap", () => {
  const books = [
    book(1, "Ближняя по 2D", mood({ darkness: 74, emotionalWeight: 69, storyFocus: 5, pace: 5, scope: 5, complexity: 5 })),
    book(2, "Ближняя по 6D", mood({ darkness: 70, emotionalWeight: 65, storyFocus: 78, pace: 58, scope: 32, complexity: 48 })),
    ...Array.from({ length: 6 }, (_, i) =>
      book(10 + i, `Фон ${i}`, mood({ darkness: 10 * i, emotionalWeight: 90 - 10 * i }))),
  ];

  it("по умолчанию пара darkness × emotionalWeight, первая в ближайших — по 6D", () => {
    render(<TopicMoodMap books={books} label="Тёмное фэнтези" />);
    const nearestSection = screen.getByText(/Ближе всего к вашему Книжному ДНК/);
    expect(nearestSection).toBeInTheDocument();
    // «Ближняя по 6D» ближе по всем осям, хотя по двум видимым дальше соседки.
    // Скоупим в секцию ближайших: тултипы карты тоже содержат эти названия.
    const items = within(screen.getByTestId("nearest-books")).getAllByText(/Ближняя по/);
    expect(items[0]?.textContent).toContain("Ближняя по 6D");
  });

  it("переключение горизонтальной оси меняет позицию обложки", () => {
    render(<TopicMoodMap books={books} label="Тёмное фэнтези" />);
    const cover = document.querySelector<HTMLElement>("[data-book-point='1']");
    const before = cover?.style.left;
    // чипы есть в обеих группах (X и Y) — кликаем по чипу горизонтальной, первой в DOM
    fireEvent.click(screen.getAllByRole("button", { name: /Сюжет ↔ Рефлексия/ })[0]!);
    const after = document.querySelector<HTMLElement>("[data-book-point='1']")?.style.left;
    expect(after).not.toBe(before);
    expect(after).toBe("5%"); // storyFocus книги №1
  });

  it("выбор занятой оси другой группой меняет пару местами, а не дублирует", () => {
    render(<TopicMoodMap books={books} label="Тёмное фэнтези" />);
    // вертикальная сейчас emotionalWeight; выбираем darkness по вертикали → swap: X=emotionalWeight, Y=darkness
    fireEvent.click(screen.getAllByRole("button", { name: /Светло ↔ Мрачно/ })[1]!);
    const cover = document.querySelector<HTMLElement>("[data-book-point='1']");
    expect(cover?.style.left).toBe("69%");  // emotionalWeight
    expect(cover?.style.bottom).toBe("74%"); // darkness
  });
});

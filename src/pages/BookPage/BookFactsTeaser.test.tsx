// src/pages/BookPage/BookFactsTeaser.test.tsx
// Первый факт в hero (§9.2): полностью, с источником и ссылкой
// «Ещё N фактов о книге ↓»; при единственном факте ссылки нет.
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BookFactsTeaser } from "./BookFactsTeaser";

const fact = {
  icon: "history",
  title: "Название придумала Зельда",
  text: "Фицджеральд дописал роман в Париже",
  sources: [
    { title: "Письма редактора", url: "https://example.com/letters", place: "с. 12" },
  ],
};

describe("BookFactsTeaser", () => {
  it("показывает заголовок и текст факта, ссылка ведёт к рубрике", async () => {
    const user = userEvent.setup();
    const onMoreClick = vi.fn();
    render(<BookFactsTeaser fact={fact} remaining={5} onMoreClick={onMoreClick} />);

    expect(screen.getByText("Факт о книге")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Название придумала Зельда" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Фицджеральд дописал роман в Париже"),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Ещё 5 фактов о книге/ }),
    );
    expect(onMoreClick).toHaveBeenCalledTimes(1);
  });

  it("склоняет число оставшихся фактов", () => {
    render(<BookFactsTeaser fact={fact} remaining={2} onMoreClick={vi.fn()} />);
    expect(
      screen.getByRole("button", { name: /Ещё 2 факта о книге/ }),
    ).toBeInTheDocument();
  });

  it("при единственном факте ссылки нет", () => {
    render(<BookFactsTeaser fact={fact} remaining={0} onMoreClick={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /Ещё/ })).toBeNull();
  });

  it("карточка первого факта имеет якорь и кнопку «Поделиться»", () => {
    render(<BookFactsTeaser fact={fact} remaining={1} onMoreClick={vi.fn()} />);

    expect(document.getElementById("fact-1")).not.toBeNull();
    expect(
      screen.getByRole("button", { name: "Поделиться фактом 1" }),
    ).toBeInTheDocument();
  });

  it("источник факта раскрывается из hero", () => {
    render(<BookFactsTeaser fact={fact} remaining={1} onMoreClick={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Источник" })).toBeInTheDocument();
  });
});

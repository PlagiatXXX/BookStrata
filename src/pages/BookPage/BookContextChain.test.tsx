// src/pages/BookPage/BookContextChain.test.tsx
// «За страницами книги»: узлы в строку, бегущая линия, выбор факта и панель деталей.
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BookContextChain } from "./BookContextChain";

const items = [
  { icon: "history_edu", title: "Исторический контекст", text: "Эпоха Наполеоновских войн." },
  { icon: "menu_book", title: "Издание", text: "Первое полное издание 1869 года." },
];

describe("BookContextChain", () => {
  it("рендерит заголовок, узлы в одну строку и бегущую линию", () => {
    const { container } = render(<BookContextChain items={items} />);

    expect(screen.getByText("За страницами книги")).toBeInTheDocument();
    expect(
      screen.getByText("История создания, неожиданные детали и скрытые связи"),
    ).toBeInTheDocument();
    expect(screen.getByText("2 факта")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Исторический контекст" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByText("Эпоха Наполеоновских войн.")).toBeInTheDocument();
    expect(container.querySelector(".bp-connecting-line")).not.toBeNull();
  });

  it("клик по другому узлу переключает активный шаг и детали", async () => {
    const user = userEvent.setup();
    render(<BookContextChain items={items} />);

    await user.click(screen.getByRole("button", { name: "Издание" }));

    expect(screen.getByRole("button", { name: "Издание" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByRole("button", { name: "Исторический контекст" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Первое полное издание 1869 года.")).toBeInTheDocument();
  });

  it("у фактов есть постоянные ссылки и кнопка «Поделиться» (§9.3)", () => {
    render(<BookContextChain items={items} />);

    // Первый факт страницы уже в hero, поэтому нумерация начинается со второго
    expect(document.getElementById("fact-2")).not.toBeNull();
    expect(document.getElementById("fact-3")).not.toBeNull();
    expect(
      screen.getByRole("button", { name: "Поделиться фактом 2" }),
    ).toBeInTheDocument();
  });

  it("прямая ссылка #fact-3 открывает нужный факт (§9.2)", () => {
    window.location.hash = "#fact-3";
    render(<BookContextChain items={items} />);

    expect(screen.getByRole("button", { name: "Издание" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    window.location.hash = "";
  });

  it("невалидные элементы отфильтровываются; пустой список не рендерится", () => {
    const bad = [
      { icon: "", title: "Пустая иконка", text: "x" },
      { icon: "star", title: "", text: "x" },
      { icon: "star", title: "Без текста", text: "" },
      null as never,
    ];
    const { container } = render(<BookContextChain items={[...bad, items[0]]} />);
    expect(container.querySelectorAll("button[aria-pressed]")).toHaveLength(1);
    expect(screen.getByText("1 факт")).toBeInTheDocument();

    const { container: empty } = render(<BookContextChain items={[]} />);
    expect(empty.firstChild).toBeNull();
  });
});

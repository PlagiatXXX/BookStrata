// src/pages/BookPage/BookContextChain.test.tsx
// «Погружение в контекст»: узлы в строку, бегущая линия, выбор шага и панель деталей.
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

    expect(screen.getByText("Погружение в контекст")).toBeInTheDocument();
    expect(screen.getByText("2 шага")).toBeInTheDocument();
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

  it("невалидные элементы отфильтровываются; пустой список не рендерится", () => {
    const bad = [
      { icon: "", title: "Пустая иконка", text: "x" },
      { icon: "star", title: "", text: "x" },
      { icon: "star", title: "Без текста", text: "" },
      null as never,
    ];
    const { container } = render(<BookContextChain items={[...bad, items[0]]} />);
    expect(container.querySelectorAll("button")).toHaveLength(1);
    expect(screen.getByText("1 шаг")).toBeInTheDocument();

    const { container: empty } = render(<BookContextChain items={[]} />);
    expect(empty.firstChild).toBeNull();
  });
});

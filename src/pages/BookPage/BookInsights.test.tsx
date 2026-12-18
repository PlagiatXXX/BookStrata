import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { BookInsights } from "./BookInsights";

describe("BookInsights", () => {
  it("ничего не рендерит при пустом объекте", () => {
    const { container } = render(<BookInsights insights={{}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("рендерит термины и вопросы", () => {
    render(<BookInsights insights={{
      terms: [{ term: "Новояз", definition: "Язык тоталитарного контроля.", context: "Глава 1" }],
      questions: ["Что ты думаешь о свободе мысли?"],
    }} />);
    expect(screen.getByRole("heading", { name: "Глоссарий книги" })).toBeInTheDocument();
    expect(screen.getByText("Новояз")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Вопросы для размышления" })).toBeInTheDocument();
  });

  it("показывает не больше трёх вопросов и копирует вопрос по клику на карточку", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(
      <BookInsights
        insights={{
          questions: [
            "Первый вопрос для обсуждения?",
            "Второй вопрос для обсуждения?",
            "Третий вопрос для обсуждения?",
            "Четвёртый вопрос для обсуждения?",
          ],
        }}
      />,
    );

    expect(screen.getByText("Первый вопрос для обсуждения?")).toBeInTheDocument();
    expect(screen.getByText("Третий вопрос для обсуждения?")).toBeInTheDocument();
    expect(
      screen.queryByText("Четвёртый вопрос для обсуждения?"),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Первый вопрос для обсуждения/i }),
    );
    expect(writeText).toHaveBeenCalledWith("Первый вопрос для обсуждения?");
    expect(await screen.findByText("Скопировано")).toBeInTheDocument();
  });

  it("показывает блок доказательности с источниками и дисклеймером", () => {
    render(<BookInsights insights={{ evidence: {
      strength: "частично подтверждено",
      summary: "Достаточно длинное описание доказательности.",
      supports: ["Есть исследование"], limitations: ["Малая выборка"], critique: ["Упрощение"],
      sources: [{ title: "Research", url: "https://example.com" }], checkedAt: "2026-12-18",
    } }} />);
    expect(screen.getByText("частично подтверждено")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Research" })).toHaveAttribute("href", "https://example.com");
  });
});

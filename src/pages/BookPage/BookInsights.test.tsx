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

  it("рендерит пункты доказательности отдельными li, а не склеенной строкой", () => {
    render(<BookInsights insights={{ evidence: {
      strength: "подтверждено",
      summary: "Краткое резюме.",
      supports: ["Первый аргумент", "Второй аргумент"],
      limitations: ["Ограничение"],
      critique: ["Замечание"],
      sources: [], checkedAt: "2026-12-18",
    } }} />);
    expect(screen.getByText("Первый аргумент").tagName).toBe("LI");
    expect(screen.getByText("Второй аргумент").tagName).toBe("LI");
    expect(screen.getByText("Ограничение").tagName).toBe("LI");
    expect(screen.getByText("Замечание").tagName).toBe("LI");
    expect(screen.queryByText("Первый аргумент Второй аргумент")).not.toBeInTheDocument();
  });

  it("блок доказательности без практикума занимает всю ширину, а с практикумом делит ряд", () => {
    const { unmount } = render(<BookInsights insights={{ evidence: {
      strength: "подтверждено",
      summary: "Резюме.",
      supports: ["Аргумент"],
      limitations: [], critique: [], sources: [], checkedAt: "2026-12-18",
    } }} />);
    const evidenceGridAlone = screen
      .getByRole("heading", { name: /Насколько это доказательно/i })
      .closest("section")!.parentElement!;
    expect(evidenceGridAlone.className).not.toContain("lg:grid-cols-2");
    unmount();

    render(<BookInsights insights={{
      evidence: {
        strength: "подтверждено",
        summary: "Резюме.",
        supports: ["Аргумент"],
        limitations: [], critique: [], sources: [], checkedAt: "2026-12-18",
      },
      practices: [{ title: "Практика", steps: ["Шаг 1"] }],
    }} />);
    const evidenceGridShared = screen
      .getByRole("heading", { name: /Насколько это доказательно/i })
      .closest("section")!.parentElement!;
    expect(evidenceGridShared.className).toContain("lg:grid-cols-2");
  });

  it("не сворачивает короткий блок доказательности", () => {
    render(<BookInsights insights={{ evidence: {
      strength: "подтверждено",
      summary: "Резюме.",
      supports: ["Короткий аргумент"],
      limitations: [], critique: [], sources: [], checkedAt: "2026-12-18",
    } }} />);
    expect(
      screen.queryByRole("button", { name: /Показать полностью/i }),
    ).not.toBeInTheDocument();
  });

  it("сворачивает длинный блок доказательности и разворачивает по кнопке", () => {
    const longText = "Очень длинное пояснение ".repeat(40);
    render(<BookInsights insights={{ evidence: {
      strength: "частично подтверждено",
      summary: "Резюме.",
      supports: [longText],
      limitations: [longText],
      critique: [longText],
      sources: [], checkedAt: "2026-12-18",
    } }} />);

    const toggle = screen.getByRole("button", { name: /Показать полностью/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls");

    fireEvent.click(toggle);
    expect(
      screen.getByRole("button", { name: /Свернуть/i }),
    ).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(screen.getByRole("button", { name: /Свернуть/i }));
    expect(
      screen.getByRole("button", { name: /Показать полностью/i }),
    ).toHaveAttribute("aria-expanded", "false");
  });
});

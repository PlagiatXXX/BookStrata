import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { DailyDnaCard } from "./DailyDnaCard";

const pending = {
  status: "pending" as const,
  question: {
    templateId: "half-page-sentence",
    text: "Предложение на полстраницы. Перечитали трижды, чтобы понять.",
    options: [{ label: "Кайф. Ради такого и читаю" }, { label: "Пробиваюсь через силу. Не моё" }, { label: "Зависит от книги" }],
  },
  adjustment: {},
};

describe("DailyDnaCard", () => {
  it("pending: показывает вопрос, варианты и кнопку замены; клик зовёт onAnswer", () => {
    const onAnswer = vi.fn();
    render(<DailyDnaCard state={pending} onAnswer={onAnswer} onReplace={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Кайф. Ради такого и читаю" }));
    expect(onAnswer).toHaveBeenCalledWith("half-page-sentence", 0);
    expect(screen.getByRole("button", { name: /другой вариант/i })).toBeInTheDocument();
  });

  it("cooldown: выбранный вариант, effectText и строка про завтра", () => {
    render(
      <DailyDnaCard
        state={{
          status: "cooldown",
          lastOption: { label: "Кайф. Ради такого и читаю", effectText: "Отмечаем: разгадывать текст — часть удовольствия." },
          adjustment: {},
        }}
        onAnswer={vi.fn()}
        onReplace={vi.fn()}
      />,
    );
    expect(screen.getByText(/Отмечаем: разгадывать текст/)).toBeInTheDocument();
    expect(screen.getByText(/завтра/i)).toBeInTheDocument();
  });

  it("unavailable: ничего не рендерит", () => {
    const { container } = render(
      <DailyDnaCard state={{ status: "unavailable" }} onAnswer={vi.fn()} onReplace={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

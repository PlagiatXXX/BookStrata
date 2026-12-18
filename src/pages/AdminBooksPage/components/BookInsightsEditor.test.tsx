import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { BookInsightsEditor } from "./BookInsightsEditor";

const validInsights = {
  terms: [
    {
      term: "Ментальная модель",
      definition: "Упрощённое представление о том, как устроен мир.",
    },
  ],
  questions: ["Что я изменю в своём мышлении после этой книги?"],
};

describe("BookInsightsEditor", () => {
  it("открывает textarea по кнопке и применяет распарсенный JSON", () => {
    const onChange = vi.fn();
    render(<BookInsightsEditor value={{}} onChange={onChange} />);

    expect(
      screen.queryByLabelText(/json смысловых блоков из ии/i),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /вставить json смысловых блоков/i }),
    );
    const textarea = screen.getByLabelText(/json смысловых блоков из ии/i);
    fireEvent.change(textarea, {
      target: { value: JSON.stringify(validInsights) },
    });
    fireEvent.click(screen.getByRole("button", { name: /применить json/i }));

    expect(onChange).toHaveBeenCalledWith(validInsights);
  });

  it("показывает ошибку для битого JSON и не вызывает onChange", () => {
    const onChange = vi.fn();
    render(<BookInsightsEditor value={{}} onChange={onChange} />);

    fireEvent.click(
      screen.getByRole("button", { name: /вставить json смысловых блоков/i }),
    );
    fireEvent.change(
      screen.getByLabelText(/json смысловых блоков из ии/i),
      { target: { value: '{"terms": [{"term": "не закрыл' } },
    );
    fireEvent.click(screen.getByRole("button", { name: /применить json/i }));

    expect(screen.getByText(/невалидный json/i)).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("показывает ошибку валидации для неподходящей структуры", () => {
    const onChange = vi.fn();
    render(<BookInsightsEditor value={{}} onChange={onChange} />);

    fireEvent.click(
      screen.getByRole("button", { name: /вставить json смысловых блоков/i }),
    );
    fireEvent.change(
      screen.getByLabelText(/json смысловых блоков из ии/i),
      {
        target: {
          value: JSON.stringify({
            terms: [{ term: "А", definition: "Коротко" }],
          }),
        },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: /применить json/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(/термин/i);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("очищает смысловые блоки кнопкой очистки", () => {
    const onChange = vi.fn();
    render(
      <BookInsightsEditor value={validInsights} onChange={onChange} />,
    );

    fireEvent.click(screen.getByRole("button", { name: /очистить/i }));
    expect(onChange).toHaveBeenCalledWith({});
  });

  it("сворачивает и разворачивает блок по кнопке", () => {
    render(
      <BookInsightsEditor value={validInsights} onChange={vi.fn()} />,
    );

    expect(screen.getByText("Ментальная модель")).toBeInTheDocument();
    const toggle = screen.getByRole("button", {
      name: /смысловые блоки книги/i,
    });
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Ментальная модель")).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(screen.getByText("Ментальная модель")).toBeInTheDocument();
  });

  it("отображает секции с количеством элементов и краткими списками", () => {
    render(
      <BookInsightsEditor value={validInsights} onChange={vi.fn()} />,
    );

    expect(screen.getByText(/термины/i)).toBeInTheDocument();
    expect(screen.getByText("Ментальная модель")).toBeInTheDocument();
    expect(
      screen.getByText("Что я изменю в своём мышлении после этой книги?"),
    ).toBeInTheDocument();
  });
});

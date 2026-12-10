import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TierColorControls } from "./TierColorControls";

describe("TierColorControls", () => {
  it("колесо палитры на виду сразу, без стены пресетов", () => {
    render(
      <TierColorControls value="#ef4444" label="Шедевр" onChange={vi.fn()} />,
    );

    expect(screen.getByText("Шедевр")).toBeInTheDocument();
    // HEX-инпут колеса виден без клика по кнопкам
    expect(screen.getByLabelText(/HEX код цвета/i)).toHaveValue("EF4444");
    expect(screen.getByRole("button", { name: "Градиент" })).toBeInTheDocument();
    // Никаких пресетов-свотчей
    expect(screen.queryByTitle("#FF6B6B")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Закат/i })).not.toBeInTheDocument();
  });

  it("кручение колеса (HEX) меняет обычный цвет уровня", () => {
    const onChange = vi.fn();
    render(
      <TierColorControls value="#ef4444" label="Шедевр" onChange={onChange} />,
    );

    const hexInput = screen.getByLabelText(/HEX код цвета/i);
    fireEvent.change(hexInput, { target: { value: "22C55E" } });
    expect(onChange).toHaveBeenCalledWith("#22c55e");
  });

  it("редактор градиента: 2 стопа по умолчанию, добавление третьего, удаление", () => {
    const onChange = vi.fn();
    render(
      <TierColorControls value="#ef4444" label="Шедевр" onChange={onChange} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Градиент" }));

    const stopSwatches = () =>
      screen.getAllByRole("button", { name: /Цвет градиента \d/i });
    expect(stopSwatches()).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: /Добавить цвет/i }));
    expect(stopSwatches()).toHaveLength(3);

    expect(
      screen.queryByRole("button", { name: /Добавить цвет/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: /Убрать цвет/i })[1]);
    expect(stopSwatches()).toHaveLength(2);
  });

  it("выбранный стоп градиента крутится тем же колесом", () => {
    const onChange = vi.fn();
    render(
      <TierColorControls value="#ef4444" label="Шедевр" onChange={onChange} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Градиент" }));
    onChange.mockClear();

    // Выбираем второй стоп — колесо теперь показывает его цвет
    fireEvent.click(screen.getByRole("button", { name: /Цвет градиента 2/i }));

    const hexInput = screen.getByLabelText(/HEX код цвета/i);
    fireEvent.change(hexInput, { target: { value: "8B5CF6" } });
    expect(onChange).toHaveBeenCalledWith(
      "linear-gradient(180deg, #ef4444, #8b5cf6)",
    );
  });

  it("существующий градиент открывается в редакторе со своими стопами", () => {
    render(
      <TierColorControls
        value="linear-gradient(180deg, #8b5cf6, #ec4899, #f59e0b)"
        label="Хит"
        onChange={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Градиент" }));
    const hexInputs = screen.getAllByLabelText(
      /HEX градиента \d/i,
    ) as HTMLInputElement[];
    expect(hexInputs.map((i) => i.value)).toEqual([
      "#8B5CF6",
      "#EC4899",
      "#F59E0B",
    ]);
  });
});

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ColorPickerPopover } from "./ColorPickerPopover";

describe("ColorPickerPopover", () => {
  let anchorEl: HTMLDivElement;

  beforeEach(() => {
    anchorEl = document.createElement("div");
    anchorEl.getBoundingClientRect = () => ({
      top: 100,
      bottom: 200,
      left: 50,
      right: 180,
      width: 130,
      height: 100,
      x: 50,
      y: 100,
      toJSON: () => {},
    });
    document.body.appendChild(anchorEl);
  });

  afterEach(() => {
    anchorEl.remove();
    vi.restoreAllMocks();
  });

  it("рендерится в document.body через портал и показывает текущий цвет", () => {
    const anchorRef = { current: anchorEl };
    render(
      <ColorPickerPopover
        currentColor="#FF0000"
        onChangeColor={vi.fn()}
        onClose={vi.fn()}
        anchorRef={anchorRef}
      />,
    );

    const input = screen.getByLabelText("HEX код цвета") as HTMLInputElement;
    expect(input).toBeInTheDocument();
    expect(input.value).toBe("FF0000");

    // Проверяем, что поповер находится прямо в document.body
    const popover = input.closest(".nb-heavy-border");
    expect(popover?.parentElement).toBe(document.body);
  });

  it("вызывает onChangeColor и onClose при клике на базовый цвет (swatch)", () => {
    const anchorRef = { current: anchorEl };
    const onChangeColor = vi.fn();
    const onClose = vi.fn();

    render(
      <ColorPickerPopover
        currentColor="#FF0000"
        onChangeColor={onChangeColor}
        onClose={onClose}
        anchorRef={anchorRef}
      />,
    );

    const blueButton = screen.getByLabelText("Выбрать цвет: #1E90FF");
    fireEvent.click(blueButton);

    expect(onChangeColor).toHaveBeenCalledWith("#1E90FF");
    expect(onClose).toHaveBeenCalled();
  });

  it("закрывается при нажатии Escape", () => {
    const anchorRef = { current: anchorEl };
    const onClose = vi.fn();

    render(
      <ColorPickerPopover
        currentColor="#FF0000"
        onChangeColor={vi.fn()}
        onClose={onClose}
        anchorRef={anchorRef}
      />,
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("закрывается при клике вне поповера и anchor", () => {
    const anchorRef = { current: anchorEl };
    const onClose = vi.fn();

    render(
      <ColorPickerPopover
        currentColor="#FF0000"
        onChangeColor={vi.fn()}
        onClose={onClose}
        anchorRef={anchorRef}
      />,
    );

    const outsideEl = document.createElement("div");
    document.body.appendChild(outsideEl);

    fireEvent.mouseDown(outsideEl);
    expect(onClose).toHaveBeenCalled();

    outsideEl.remove();
  });

  it("включает режим градиента и сразу отдаёт linear-gradient из текущего цвета и второго стопа", () => {
    const anchorRef = { current: anchorEl };
    const onChangeColor = vi.fn();

    render(
      <ColorPickerPopover
        currentColor="#FF0000"
        onChangeColor={onChangeColor}
        onClose={vi.fn()}
        anchorRef={anchorRef}
      />,
    );

    fireEvent.click(screen.getByLabelText("Режим градиента"));

    expect(onChangeColor).toHaveBeenCalledTimes(1);
    const value = onChangeColor.mock.calls[0][0] as string;
    expect(value).toContain("linear-gradient(180deg");
    expect(value).toContain("#ff0000");
    // второй стоп по умолчанию
    expect(value.match(/#[0-9a-f]{6}/g)).toHaveLength(2);
    // стопы видны для выбора
    expect(screen.getByLabelText("Стоп 1 градиента")).toBeInTheDocument();
    expect(screen.getByLabelText("Стоп 2 градиента")).toBeInTheDocument();
  });

  it("принимает существующий градиент в currentColor: HEX показывает первый стоп, режим градиента активен", () => {
    const anchorRef = { current: anchorEl };

    render(
      <ColorPickerPopover
        currentColor="linear-gradient(180deg, #ff0000, #0000ff)"
        onChangeColor={vi.fn()}
        onClose={vi.fn()}
        anchorRef={anchorRef}
      />,
    );

    const input = screen.getByLabelText("HEX код цвета") as HTMLInputElement;
    expect(input.value).toBe("FF0000");
    expect(screen.getByLabelText("Стоп 2 градиента")).toBeInTheDocument();
  });

  it("в режиме градиента HEX правит выбранный стоп, а не весь цвет", () => {
    const anchorRef = { current: anchorEl };
    const onChangeColor = vi.fn();

    render(
      <ColorPickerPopover
        currentColor="linear-gradient(180deg, #ff0000, #0000ff)"
        onChangeColor={onChangeColor}
        onClose={vi.fn()}
        anchorRef={anchorRef}
      />,
    );

    fireEvent.click(screen.getByLabelText("Стоп 2 градиента"));
    const input = screen.getByLabelText("HEX код цвета") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "00FF00" } });
    fireEvent.keyDown(input, { key: "Enter" });

    const value = onChangeColor.mock.calls.at(-1)?.[0] as string;
    expect(value).toContain("linear-gradient(180deg");
    expect(value).toContain("#ff0000");
    expect(value).toContain("#00ff00");
    expect(value).not.toContain("#0000ff");
  });

  it("добавляет третий стоп кнопкой «Добавить стоп градиента»", () => {
    const anchorRef = { current: anchorEl };
    const onChangeColor = vi.fn();

    render(
      <ColorPickerPopover
        currentColor="linear-gradient(180deg, #ff0000, #0000ff)"
        onChangeColor={onChangeColor}
        onClose={vi.fn()}
        anchorRef={anchorRef}
      />,
    );

    fireEvent.click(screen.getByLabelText("Добавить стоп градиента"));

    const value = onChangeColor.mock.calls.at(-1)?.[0] as string;
    expect(value.match(/#[0-9a-f]{6}/g)).toHaveLength(3);
    expect(screen.getByLabelText("Стоп 3 градиента")).toBeInTheDocument();
  });

  it("выключение градиента возвращает обычный (первый стоп) цвет", () => {
    const anchorRef = { current: anchorEl };
    const onChangeColor = vi.fn();

    render(
      <ColorPickerPopover
        currentColor="linear-gradient(180deg, #ff0000, #0000ff)"
        onChangeColor={onChangeColor}
        onClose={vi.fn()}
        anchorRef={anchorRef}
      />,
    );

    fireEvent.click(screen.getByLabelText("Режим градиента"));

    expect(onChangeColor).toHaveBeenCalledWith("#ff0000");
  });

  it("при allowGradient={false} скрывает кнопку градиента и стопы, работает как обычный цвет", () => {
    const anchorRef = { current: anchorEl };
    const onChangeColor = vi.fn();
    const onClose = vi.fn();

    render(
      <ColorPickerPopover
        currentColor="#FF0000"
        onChangeColor={onChangeColor}
        onClose={onClose}
        anchorRef={anchorRef}
        allowGradient={false}
      />,
    );

    expect(screen.queryByLabelText("Режим градиента")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Стоп 1 градиента")).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Выбрать цвет: #1E90FF"));
    expect(onChangeColor).toHaveBeenCalledWith("#1E90FF");
    expect(onClose).toHaveBeenCalled();
  });

  it("не закрывается при клике внутри поповера", () => {
    const anchorRef = { current: anchorEl };
    const onClose = vi.fn();

    render(
      <ColorPickerPopover
        currentColor="#FF0000"
        onChangeColor={vi.fn()}
        onClose={onClose}
        anchorRef={anchorRef}
      />,
    );

    const input = screen.getByLabelText("HEX код цвета");
    fireEvent.mouseDown(input);
    expect(onClose).not.toHaveBeenCalled();
  });
});

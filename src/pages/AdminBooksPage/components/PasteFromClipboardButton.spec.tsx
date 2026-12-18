import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { PasteFromClipboardButton } from "./PasteFromClipboardButton";

const originalClipboard = navigator.clipboard;

afterEach(() => {
  Object.defineProperty(navigator, "clipboard", {
    value: originalClipboard,
    configurable: true,
  });
});

describe("PasteFromClipboardButton", () => {
  it("вставляет текст из буфера обмена по клику и показывает успех", async () => {
    const readText = vi.fn().mockResolvedValue('{"ok":true}');
    Object.defineProperty(navigator, "clipboard", {
      value: { readText },
      configurable: true,
    });
    const onText = vi.fn();

    render(
      <PasteFromClipboardButton onText={onText} fieldName="Гид по чтению" />,
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: /вставить из буфера.*гид по чтению/i,
      }),
    );

    await waitFor(() => {
      expect(onText).toHaveBeenCalledWith('{"ok":true}');
    });
    expect(screen.getByText("Вставлено")).toBeInTheDocument();
  });

  it("не вставляет пустой буфер и сообщает об ошибке", async () => {
    const readText = vi.fn().mockResolvedValue("   ");
    Object.defineProperty(navigator, "clipboard", {
      value: { readText },
      configurable: true,
    });
    const onText = vi.fn();

    render(<PasteFromClipboardButton onText={onText} fieldName="Тест" />);
    fireEvent.click(
      screen.getByRole("button", { name: /вставить из буфера.*тест/i }),
    );

    await waitFor(() => {
      expect(screen.getByText("Нет доступа к буферу")).toBeInTheDocument();
    });
    expect(onText).not.toHaveBeenCalled();
  });

  it("сообщает об ошибке, если браузер запретил чтение буфера", async () => {
    const readText = vi.fn().mockRejectedValue(new Error("denied"));
    Object.defineProperty(navigator, "clipboard", {
      value: { readText },
      configurable: true,
    });
    const onText = vi.fn();

    render(<PasteFromClipboardButton onText={onText} fieldName="Тест" />);
    fireEvent.click(
      screen.getByRole("button", { name: /вставить из буфера.*тест/i }),
    );

    await waitFor(() => {
      expect(screen.getByText("Нет доступа к буферу")).toBeInTheDocument();
    });
    expect(onText).not.toHaveBeenCalled();
  });
});

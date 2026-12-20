import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { BukstrazhPreviewCard } from "./BukstrazhPreviewCard";

describe("BukstrazhPreviewCard", () => {
  it("клик по быстрому вопросу открывает Букстража", () => {
    const onOpen = vi.fn();
    render(<BukstrazhPreviewCard theme="dark" onOpen={onOpen} />);
    expect(screen.getByText(/Букстраж/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Книга на выходные/i }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("показывает заголовок и все три быстрых вопроса", () => {
    render(<BukstrazhPreviewCard theme="craft" onOpen={vi.fn()} />);
    expect(screen.getByText("Букстраж · Диалог о вашем ДНК")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Почему Дадзай — криптонит?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Книга на выходные" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Спор с классиком" })).toBeInTheDocument();
  });

  it("каждый вопрос вызывает onOpen один раз", () => {
    const onOpen = vi.fn();
    render(<BukstrazhPreviewCard theme="dark" onOpen={onOpen} />);
    fireEvent.click(screen.getByRole("button", { name: "Почему Дадзай — криптонит?" }));
    fireEvent.click(screen.getByRole("button", { name: "Спор с классиком" }));
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it("клик по самой карточке тоже вызывает onOpen", () => {
    const onOpen = vi.fn();
    render(<BukstrazhPreviewCard theme="dark" onOpen={onOpen} />);
    fireEvent.click(screen.getByText("Букстраж · Диалог о вашем ДНК"));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

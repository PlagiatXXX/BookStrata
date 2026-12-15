import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import type { Tier } from "@/types";
import { SettingsSidebar } from "./SettingsSidebar";

vi.mock("@/hooks/useShare", () => ({
  useShare: () => ({
    getShareUrls: () => ({ telegram: "https://t.me", vk: "https://vk.com" }),
    copyLink: vi.fn(),
    copied: false,
    shareTo: vi.fn(),
  }),
}));

const activeTier: Tier = {
  id: "tier-s",
  title: "S",
  color: "#ff4444",
  bookIds: [],
  height: 130,
  labelSize: "sm",
  labelWeight: "black",
  labelStyle: "normal",
};

describe("SettingsSidebar", () => {
  it('для черновика предлагает сохранение вместо копирования адреса редактора', () => {
    const onShareDraft = vi.fn();
    render(<SettingsSidebar onShareDraft={onShareDraft} />);
    fireEvent.click(screen.getByRole('button', { name: 'Поделиться' }));
    expect(onShareDraft).toHaveBeenCalledOnce();
    expect(screen.queryByText(/копировать ссылку/i)).toBeNull();
  });
  it("выносит кнопку сохранения в закреплённый футер вне скроллящейся области", () => {
    const onSave = vi.fn();
    render(
      <SettingsSidebar
        activeTier={activeTier}
        onSave={onSave}
        saveStatus="idle"
        hasUnsavedChanges={true}
      />,
    );

    const scrollArea = screen.getByTestId("settings-sidebar-scroll");
    const footer = screen.getByTestId("settings-sidebar-footer");
    const saveBtn = screen.getByRole("button", { name: /сохранить изменения/i });

    expect(footer).toContainElement(saveBtn);
    expect(scrollArea).not.toContainElement(saveBtn);

    fireEvent.click(saveBtn);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("компактно отображает кнопки управления блоками и вызывает onAddRow / onClearRows", () => {
    const onAddRow = vi.fn();
    const onClearRows = vi.fn();

    render(
      <SettingsSidebar
        onAddRow={onAddRow}
        onClearRows={onClearRows}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /добавить блок/i }));
    fireEvent.click(screen.getByRole("button", { name: /очистить блоки/i }));

    expect(onAddRow).toHaveBeenCalledTimes(1);
    expect(onClearRows).toHaveBeenCalledTimes(1);
  });

  it("сворачивает типографику полки в спойлер по умолчанию и раскрывает по клику", () => {
    const onUpdateTier = vi.fn();

    render(
      <SettingsSidebar
        activeTier={activeTier}
        onUpdateTier={onUpdateTier}
      />,
    );

    // Высота и шрифт доступны сразу
    expect(screen.getByText("Высота строки")).toBeInTheDocument();
    expect(screen.getByText("Шрифт")).toBeInTheDocument();

    // Начертание, курсив и цвет текста скрыты до открытия спойлера
    expect(screen.queryByText("Начертание")).not.toBeInTheDocument();
    expect(screen.queryByText("Курсив")).not.toBeInTheDocument();
    expect(screen.queryByText("Цвет текста")).not.toBeInTheDocument();

    const spoilerBtn = screen.getByRole("button", {
      name: /стиль заголовка полки/i,
    });
    expect(spoilerBtn).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(spoilerBtn);

    expect(spoilerBtn).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Начертание")).toBeInTheDocument();
    expect(screen.getByText("Курсив")).toBeInTheDocument();
    expect(screen.getByText("Цвет текста")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "700" }));
    expect(onUpdateTier).toHaveBeenCalledWith("tier-s", { labelWeight: "bold" });
  });

  it("открывает палитру любого цвета текста и применяет выбранный цвет в labelColor", () => {
    const onUpdateTier = vi.fn();

    render(
      <SettingsSidebar
        activeTier={activeTier}
        onUpdateTier={onUpdateTier}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /стиль заголовка полки/i }),
    );

    const customBtn = screen.getByRole("button", {
      name: /любой цвет текста/i,
    });
    fireEvent.click(customBtn);

    // Та же палитра, что и у цвета полки (HEX + колесо), без градиента
    expect(screen.getByLabelText("HEX код цвета")).toBeInTheDocument();
    expect(screen.queryByLabelText("Режим градиента")).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Выбрать цвет: #1E90FF"));
    expect(onUpdateTier).toHaveBeenCalledWith("tier-s", {
      labelColor: "#1E90FF",
    });
  });
});

import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Tier } from "@/types";
import { MobileToolbar } from "./MobileToolbar";

vi.mock("@/lib/analyticsApi", () => ({
  apiTrackEvent: vi.fn(),
}));

const tier = (id: string, title: string): Tier => ({
  id,
  title,
  color: "#ff4444",
  bookIds: [],
});

const defaultProps = {
  onSave: vi.fn(),
  saveStatus: "idle" as const,
  lastSaved: null,
  hasUnsavedChanges: false,
  onDownloadImage: vi.fn(),
  isPublic: false,
  isTogglingPublic: false,
};

const setViewport = (width: number) => {
  Object.defineProperty(window, "innerWidth", {
    writable: true,
    configurable: true,
    value: width,
  });
};

describe("MobileToolbar — настройки полки по шестерёнке", () => {
  beforeEach(() => {
    setViewport(390);
  });

  it("рендерится порталом в body, чтобы быть поверх атмосферы", () => {
    const { container } = render(<MobileToolbar {...defaultProps} />);
    const bar = document.body.querySelector("[data-mobile-bottom-bar]");
    expect(bar).not.toBeNull();
    expect(container.contains(bar)).toBe(false);
  });

  it('просит сохранить черновик вместо публикации ссылки на редактор', () => {
    const onShareDraft = vi.fn();
    render(<MobileToolbar {...defaultProps} onShareDraft={onShareDraft} />);
    fireEvent.click(screen.getByLabelText('Ещё'));
    fireEvent.click(screen.getByText('Поделиться'));
    expect(onShareDraft).toHaveBeenCalledOnce();
    expect(screen.queryByText(/копировать ссылку/i)).toBeNull();
  });

  it("на мобильной ширине при появлении activeTier (клик по шестерёнке) панель открывается сразу", () => {
    const { rerender } = render(
      <MobileToolbar {...defaultProps} activeTier={undefined} />,
    );
    expect(screen.queryByText("Высота")).not.toBeInTheDocument();

    rerender(
      <MobileToolbar
        {...defaultProps}
        activeTier={tier("tier-1", "S")}
        onUpdateTier={vi.fn()}
      />,
    );

    expect(screen.getByText("S")).toBeInTheDocument();
    expect(screen.getByText("Высота")).toBeInTheDocument();
  });

  it("при смене activeTier панель переключается на другую полку", () => {
    const { rerender } = render(
      <MobileToolbar
        {...defaultProps}
        activeTier={tier("tier-1", "S")}
        onUpdateTier={vi.fn()}
      />,
    );
    rerender(
      <MobileToolbar
        {...defaultProps}
        activeTier={tier("tier-2", "A")}
        onUpdateTier={vi.fn()}
      />,
    );

    expect(screen.getByText("A")).toBeInTheDocument();
    expect(screen.queryByText("S")).not.toBeInTheDocument();
  });

  it("клик вне панели снимает активность полки (onDeactivateTier) и закрывает панель", async () => {
    const onDeactivateTier = vi.fn();
    const { rerender } = render(
      <MobileToolbar {...defaultProps} activeTier={undefined} />,
    );
    rerender(
      <MobileToolbar
        {...defaultProps}
        activeTier={tier("tier-1", "S")}
        onUpdateTier={vi.fn()}
        onDeactivateTier={onDeactivateTier}
      />,
    );
    expect(screen.getByText("Высота")).toBeInTheDocument();

    // Клик вне (listener регистрируется через setTimeout 0)
    await new Promise((r) => setTimeout(r, 10));
    fireEvent.click(document.body);

    expect(onDeactivateTier).toHaveBeenCalledTimes(1);
  });

  it("клик внутри панели не снимает активность", async () => {
    const onDeactivateTier = vi.fn();
    const { rerender } = render(
      <MobileToolbar {...defaultProps} activeTier={undefined} />,
    );
    rerender(
      <MobileToolbar
        {...defaultProps}
        activeTier={tier("tier-1", "S")}
        onUpdateTier={vi.fn()}
        onDeactivateTier={onDeactivateTier}
      />,
    );

    await new Promise((r) => setTimeout(r, 10));
    // Клик по кнопке «+» внутри панели (заголовок «Высота» → рядом кнопка увеличения)
    const plus = screen
      .getByText("Высота")
      .closest(".flex.items-center.justify-between")!
      .querySelectorAll("button")[1];
    fireEvent.click(plus);

    expect(onDeactivateTier).not.toHaveBeenCalled();
    expect(screen.getByText("Высота")).toBeInTheDocument();
  });

  it("на десктопной ширине появление activeTier не открывает панель", () => {
    setViewport(1280);
    const { rerender } = render(
      <MobileToolbar {...defaultProps} activeTier={undefined} />,
    );
    rerender(<MobileToolbar {...defaultProps} activeTier={tier("tier-1", "S")} />);

    expect(screen.queryByText("Высота")).not.toBeInTheDocument();
  });

  it("повторная активация той же полки после снятия активности снова открывает панель", () => {
    const { rerender } = render(
      <MobileToolbar
        {...defaultProps}
        activeTier={undefined}
        onUpdateTier={vi.fn()}
      />,
    );

    // Клик по шестерёнке → полка активна → панель открыта
    rerender(
      <MobileToolbar
        {...defaultProps}
        activeTier={tier("tier-1", "S")}
        onUpdateTier={vi.fn()}
      />,
    );
    expect(screen.getByText("Высота")).toBeInTheDocument();

    // Сняли активность (клик вне) → панель закрылась
    rerender(
      <MobileToolbar
        {...defaultProps}
        activeTier={undefined}
        onUpdateTier={vi.fn()}
      />,
    );
    expect(screen.queryByText("Высота")).not.toBeInTheDocument();

    // Снова клик по шестерёнке — панель открывается заново
    rerender(
      <MobileToolbar
        {...defaultProps}
        activeTier={tier("tier-1", "S")}
        onUpdateTier={vi.fn()}
      />,
    );
    expect(screen.getByText("Высота")).toBeInTheDocument();
  });

  it("содержит атрибут data-mobile-bottom-bar на панели", () => {
    render(<MobileToolbar {...defaultProps} />);
    const bar = document.body.querySelector("[data-mobile-bottom-bar]");
    expect(bar).toBeInTheDocument();
  });

  it("открывает палитру любого цвета текста и применяет цвет, не снимая активность полки", async () => {
    const onUpdateTier = vi.fn();
    const onDeactivateTier = vi.fn();
    render(
      <MobileToolbar
        {...defaultProps}
        activeTier={tier("tier-1", "S")}
        onUpdateTier={onUpdateTier}
        onDeactivateTier={onDeactivateTier}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /любой цвет текста/i }),
    );

    expect(screen.getByLabelText("HEX код цвета")).toBeInTheDocument();
    expect(screen.queryByLabelText("Режим градиента")).not.toBeInTheDocument();

    await new Promise((r) => setTimeout(r, 10));
    fireEvent.click(screen.getByLabelText("Выбрать цвет: #1E90FF"));

    expect(onUpdateTier).toHaveBeenCalledWith("tier-1", {
      labelColor: "#1E90FF",
    });
    expect(onDeactivateTier).not.toHaveBeenCalled();
  });

  it("отображает кнопку прожарки в меню «Ещё» и вызывает onRoast при клике", () => {
    const onRoast = vi.fn();
    render(<MobileToolbar {...defaultProps} onRoast={onRoast} />);

    // Открываем меню «Ещё»
    const moreBtn = screen.getByRole("button", { name: "Ещё" });
    fireEvent.click(moreBtn);

    const roastBtn = screen.getByRole("button", { name: /Прожарить тир-лист/i });
    expect(roastBtn).toBeInTheDocument();

    fireEvent.click(roastBtn);
    expect(onRoast).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: /Прожарить тир-лист/i })).not.toBeInTheDocument();
  });

  it("выделяет кнопку «Найти книги» при пустом тир-листе (booksCount === 0) и вызывает onFindBook", () => {
    const onFindBook = vi.fn();
    render(
      <MobileToolbar {...defaultProps} booksCount={0} onFindBook={onFindBook} />,
    );

    const findBtn = screen.getByRole("button", { name: "Найти книги" });
    expect(findBtn.className).toContain("text-[#ffbd58]");

    fireEvent.click(findBtn);
    expect(onFindBook).toHaveBeenCalledTimes(1);
  });
});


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
    const { container } = render(<MobileToolbar {...defaultProps} />);
    const bar = container.querySelector("[data-mobile-bottom-bar]");
    expect(bar).toBeInTheDocument();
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


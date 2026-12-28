// src/ui/MobileBottomNav.spec.tsx
// Drop-up «Рейтинги»: пункт «Все авторы» ведёт на /authors (перелинковка)
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import * as wave from "./navigationWave/wave";
import userEvent from "@testing-library/user-event";
import { useLocation } from "react-router-dom";
import { WaveTestRouter } from "@/test/WaveTestRouter";
import { MobileBottomNav } from "./MobileBottomNav";

vi.mock("@/hooks/useAuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("@/hooks/useBookshelf", () => ({ useBookshelf: vi.fn() }));
vi.mock("@/hooks/useBottomSafeOffset", () => ({
  useBottomSafeOffset: vi.fn(() => 0),
}));

import { useAuth } from "@/hooks/useAuthContext";
import { useBookshelf } from "@/hooks/useBookshelf";

function LocationSpy() {
  return <span data-testid="location-path">{useLocation().pathname}</span>;
}

function renderNav() {
  return render(
    <WaveTestRouter>
      <LocationSpy />
      <MobileBottomNav />
    </WaveTestRouter>,
  );
}

describe("MobileBottomNav — drop-up «Рейтинги»", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: false,
      user: null,
      logout: vi.fn(),
    } as unknown as ReturnType<typeof useAuth>);
    vi.mocked(useBookshelf).mockReturnValue({
      totalCount: 0,
    } as unknown as ReturnType<typeof useBookshelf>);
  });

  afterEach(() => { vi.restoreAllMocks(); });

  it("передаёт волне точку касания нижнего меню, исключая текущую вкладку и раскрытие", () => {
    const start = vi.spyOn(wave, "startWave").mockReturnValue(false);
    renderNav();
    fireEvent.click(screen.getByRole("button", { name: "Главная" }), { detail: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Рейтинги" }), { detail: 1 });
    expect(start).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Все авторы" }), { detail: 1 });
    expect(start).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Полка" }), { detail: 1, clientX: 250, clientY: 707 });
    expect(start).toHaveBeenCalledTimes(2);
    expect(start.mock.calls[1][0]).toMatchObject({ clientX: 250, clientY: 707 });
    expect(screen.getByTestId("location-path").textContent).toBe("/shelf");
  });

  it("пункт «Все авторы» ведёт на /authors", async () => {
    const user = userEvent.setup();
    renderNav();

    await user.click(screen.getByRole("button", { name: "Рейтинги" }));
    await user.click(screen.getByRole("button", { name: "Все авторы" }));

    expect(screen.getByTestId("location-path").textContent).toBe("/authors");
  });

  it("пункт «Циклы книг» ведёт на /series", async () => {
    const user = userEvent.setup();
    renderNav();

    await user.click(screen.getByRole("button", { name: "Рейтинги" }));
    await user.click(screen.getByRole("button", { name: "Циклы книг" }));

    expect(screen.getByTestId("location-path").textContent).toBe("/series");
  });

  it("содержит безопасный отступ pb-[env(safe-area-inset-bottom,0px)] для iPhone", () => {
    renderNav();
    const nav = screen.getByRole("navigation");
    expect(nav.className).toContain("pb-[env(safe-area-inset-bottom,0px)]");
  });

  it("содержит атрибут data-mobile-bottom-bar для адаптивного позиционирования виджета поддержки", () => {
    renderNav();
    const nav = screen.getByRole("navigation");
    expect(nav).toHaveAttribute("data-mobile-bottom-bar");
  });

  it("кнопка «Полка» имеет data-analytics=\"nav.mobile.shelf\" (динамический ключ мобильной навигации)", () => {
    renderNav();
    expect(screen.getByRole("button", { name: "Полка" })).toHaveAttribute(
      "data-analytics",
      "nav.mobile.shelf",
    );
  });

  it("в таббаре вместо «Новости» отображается «ДНК» и ведёт на /reading-dna", async () => {
    const user = userEvent.setup();
    renderNav();

    expect(screen.queryByRole("button", { name: "Новости" })).not.toBeInTheDocument();
    const dnaBtn = screen.getByRole("button", { name: "ДНК" });
    expect(dnaBtn).toBeInTheDocument();

    await user.click(dnaBtn);
    expect(screen.getByTestId("location-path").textContent).toBe("/reading-dna");
  });
});

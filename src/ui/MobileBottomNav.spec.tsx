// src/ui/MobileBottomNav.spec.tsx
// Drop-up «Рейтинги»: пункт «Все авторы» ведёт на /authors (перелинковка)
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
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
    <MemoryRouter initialEntries={["/"]}>
      <LocationSpy />
      <MobileBottomNav />
    </MemoryRouter>,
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

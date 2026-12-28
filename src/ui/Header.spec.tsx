// src/ui/Header.spec.tsx
// Дропдаун «Рейтинги»: пункт «Все авторы» ведёт на /authors (перелинковка)
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as wave from "./navigationWave/wave";
import userEvent from "@testing-library/user-event";
import { useLocation } from "react-router-dom";
import { WaveTestRouter } from "@/test/WaveTestRouter";
import { Header } from "./Header";

vi.mock("@/hooks/useAuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("@/hooks/useBookshelf", () => ({ useBookshelf: vi.fn() }));
vi.mock("@/hooks/useAmbientSound", () => ({
  useAmbientSound: vi.fn(() => ({
    isPlaying: false,
    category: null,
    toggle: vi.fn(),
  })),
}));
vi.mock("@/components/SearchBar/SearchBar", () => ({ SearchBar: () => null }));
vi.mock("./CoffeeCup", () => ({ CoffeeCup: () => null }));
vi.mock("@/components/Avatar", () => ({ Avatar: () => null }));
vi.mock("./ConfirmModal", () => ({
  ConfirmModal: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? <div data-testid="logout-modal" /> : null,
}));

import { useAuth } from "@/hooks/useAuthContext";
import { useBookshelf } from "@/hooks/useBookshelf";

function LocationSpy() {
  return <span data-testid="location-path">{useLocation().pathname}</span>;
}

function renderHeader(initialEntry = "/") {
  return render(
    <WaveTestRouter initialEntry={initialEntry}>
      <LocationSpy />
      <Header />
    </WaveTestRouter>,
  );
}

describe("Header — дропдаун «Рейтинги»", () => {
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

  it.each([
    ["home", "/"], ["tier_lists", "/templates"], ["reading_dna", "/reading-dna"],
    ["news", "/community"], ["shelf", "/shelf"], ["donate", "/pricing"],
  ])("вкладка %s передаёт точку клика волне и не дублирует переход", (tab, path) => {
    const start = vi.spyOn(wave, "startWave").mockReturnValue(true);
    const { container } = renderHeader("/authors");
    fireEvent.click(container.querySelector(`[data-analytics="nav.main.${tab}"]`)!, { clientX: 203, clientY: 16, detail: 1 });
    expect(start.mock.calls[0][0]).toMatchObject({ clientX: 203, clientY: 16 });
    expect(screen.getByTestId("location-path").textContent).toBe("/authors");
    act(() => start.mock.calls[0][1]());
    expect(start).toHaveBeenCalledOnce();
    expect(screen.getByTestId("location-path").textContent).toBe(path);
  });

  it("возвращает с тир-листов на главную через волну при клике по логотипу", () => {
    const start = vi.spyOn(wave, "startWave").mockReturnValue(true);
    renderHeader("/templates");

    fireEvent.click(screen.getByRole("button", { name: "BookStrata - Книжное пространство" }), { detail: 1 });

    expect(screen.getByTestId("location-path")).toHaveTextContent("/templates");
    act(() => start.mock.calls[0][1]());
    expect(screen.getByTestId("location-path").textContent).toBe("/");
  });

  it("не запускает волну по текущему пути и при раскрытии меню, запускает для подпункта", () => {
    const start = vi.spyOn(wave, "startWave").mockReturnValue(false);
    renderHeader("/templates");
    fireEvent.click(screen.getByRole("button", { name: "Тир-листы" }), { detail: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Рейтинги" }), { detail: 1 });
    expect(start).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Все авторы" }), { detail: 1 });
    expect(start).toHaveBeenCalledOnce();
    expect(screen.getByTestId("location-path").textContent).toBe("/authors");
  });

  it("пункт «Все авторы» ведёт на /authors", async () => {
    const user = userEvent.setup();
    renderHeader();

    await user.click(screen.getByRole("button", { name: "Рейтинги" }));
    await user.click(screen.getByRole("button", { name: "Все авторы" }));

    expect(screen.getByTestId("location-path").textContent).toBe("/authors");
  });

  it("пункт «Циклы книг» ведёт на /series", async () => {
    const user = userEvent.setup();
    renderHeader();

    await user.click(screen.getByRole("button", { name: "Рейтинги" }));
    await user.click(screen.getByRole("button", { name: "Циклы книг" }));

    expect(screen.getByTestId("location-path").textContent).toBe("/series");
  });
});

describe("Header — «Полка» и «Угостить» выделены в кнопки правой секции", () => {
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

  it("обе кнопки находятся вне <nav> и в одном контейнере правой секции", () => {
    renderHeader();

    const nav = screen.getByRole("navigation");
    const shelf = screen.getByRole("button", { name: /Полка/ });
    const treat = screen.getByRole("button", { name: /Угостить/ });

    expect(nav).not.toContain(shelf);
    expect(nav).not.toContain(treat);
    // Кнопка «Полка» — внутри своей relative-обёртки (подсказка о добавлении)
    expect(treat.parentElement).toContain(shelf);
    expect(shelf.parentElement).not.toBe(nav);
  });

  it("в навигации отображаются ссылки: Главная, Тир-листы, Рейтинги, Книжный ДНК, Подборки", () => {
    renderHeader();

    const nav = screen.getByRole("navigation");
    const labels = [...nav.querySelectorAll("button")].map(
      (b) => b.textContent ?? "",
    );

    expect(labels).toHaveLength(5);
    expect(labels.join(" ")).toContain("Главная");
    expect(labels.join(" ")).toContain("Тир-листы");
    expect(labels.join(" ")).toContain("Рейтинги");
    expect(labels.join(" ")).toContain("Книжный ДНК");
    expect(labels.join(" ")).toContain("Подборки");
    expect(labels.join(" ")).not.toContain("Новости");
  });

  it("пункт «Книжный ДНК» в десктопном хедере имеет бейдж «Новинка» и ведёт на /reading-dna (без дубля в мобильной шапке)", async () => {
    const user = userEvent.setup();
    renderHeader();

    const dnaBtns = screen.getAllByRole("button", { name: /Книжный ДНК/i });
    expect(dnaBtns).toHaveLength(1);
    expect(dnaBtns[0]).toBeInTheDocument();
    expect(dnaBtns[0]).toHaveTextContent("Новинка");
    expect(dnaBtns[0]).not.toBeDisabled();

    await user.click(dnaBtns[0]);
    expect(screen.getByTestId("location-path").textContent).toBe("/reading-dna");
  });
});

describe("Header — меню аватара", () => {
  const triggerName = /меню пользователя/i;

  function renderAuthenticated(role = "user", initialEntry = "/") {
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: true,
      user: { userId: 42, username: "reader", role },
      isLoading: false,
      logout: vi.fn(),
      refreshUser: vi.fn(),
      loginWithData: vi.fn(),
    } as unknown as ReturnType<typeof useAuth>);
    return renderHeader(initialEntry);
  }

  it("находясь на странице своего профиля, пункт «Мой профиль» скрывается", async () => {
    const user = userEvent.setup();
    renderAuthenticated("user", "/users/42");

    await user.click(screen.getByRole("button", { name: triggerName }));

    expect(
      screen.queryByRole("menuitem", { name: "Мой профиль" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Выйти" }),
    ).toBeInTheDocument();
  });

  it("аватар открывает меню с aria-haspopup/aria-expanded и не ведёт на /profile", async () => {
    const user = userEvent.setup();
    renderAuthenticated();

    const trigger = screen.getByRole("button", { name: triggerName });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await user.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(screen.getByTestId("location-path").textContent).toBe("/");
  });

  it("меню обычного пользователя: «Мой профиль», «Выйти» — без «Админки»", async () => {
    const user = userEvent.setup();
    renderAuthenticated("user");

    await user.click(screen.getByRole("button", { name: triggerName }));

    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual([
      "Мой профиль",
      "Выйти",
    ]);
    expect(
      screen.queryByRole("menuitem", { name: /админка/i }),
    ).not.toBeInTheDocument();
  });

  it("«Админка» доступна администратору", async () => {
    const user = userEvent.setup();
    renderAuthenticated("admin");

    await user.click(screen.getByRole("button", { name: triggerName }));

    expect(
      screen.getByRole("menuitem", { name: "Админка" }),
    ).toBeInTheDocument();
  });

  it("«Админка» доступна модератору", async () => {
    const user = userEvent.setup();
    renderAuthenticated("moderator");

    await user.click(screen.getByRole("button", { name: triggerName }));

    expect(
      screen.getByRole("menuitem", { name: "Админка" }),
    ).toBeInTheDocument();
  });

  it("«Мой профиль» ведёт на /users/:id", async () => {
    const user = userEvent.setup();
    renderAuthenticated();
    const trigger = screen.getByRole("button", { name: triggerName });

    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: "Мой профиль" }));
    expect(screen.getByTestId("location-path").textContent).toBe("/users/42");
  });

  it("«Админка» ведёт на /admin", async () => {
    const user = userEvent.setup();
    renderAuthenticated("admin");

    await user.click(screen.getByRole("button", { name: triggerName }));
    await user.click(screen.getByRole("menuitem", { name: "Админка" }));

    expect(screen.getByTestId("location-path").textContent).toBe("/admin");
  });

  it("«Выйти» открывает подтверждение выхода и закрывает меню", async () => {
    const user = userEvent.setup();
    renderAuthenticated();

    await user.click(screen.getByRole("button", { name: triggerName }));
    await user.click(screen.getByRole("menuitem", { name: "Выйти" }));

    expect(screen.getByTestId("logout-modal")).toBeInTheDocument();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("Esc закрывает меню", async () => {
    const user = userEvent.setup();
    renderAuthenticated();
    const trigger = screen.getByRole("button", { name: triggerName });

    await user.click(trigger);
    expect(screen.getByRole("menu")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("клик вне меню закрывает его", async () => {
    const user = userEvent.setup();
    renderAuthenticated();

    await user.click(screen.getByRole("button", { name: triggerName }));
    expect(screen.getByRole("menu")).toBeInTheDocument();

    fireEvent.mouseDown(document.body);

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("стрелки и Home/End перемещают фокус, Enter активирует пункт, Esc возвращает фокус", async () => {
    const user = userEvent.setup();
    renderAuthenticated("admin");
    const trigger = screen.getByRole("button", { name: triggerName });

    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    const items = await waitFor(() => screen.getAllByRole("menuitem"));
    expect(items).toHaveLength(3);
    await waitFor(() => expect(items[0]).toHaveFocus());

    fireEvent.keyDown(items[0], { key: "ArrowDown" });
    expect(items[1]).toHaveFocus();
    fireEvent.keyDown(items[1], { key: "ArrowUp" });
    expect(items[0]).toHaveFocus();
    fireEvent.keyDown(items[0], { key: "End" });
    expect(items[2]).toHaveFocus();
    fireEvent.keyDown(items[2], { key: "Home" });
    expect(items[0]).toHaveFocus();

    fireEvent.keyDown(items[0], { key: "ArrowDown" });
    await user.keyboard("{Enter}");
    expect(screen.getByTestId("location-path").textContent).toBe("/admin");

    await user.click(trigger);
    const reopened = screen.getAllByRole("menuitem");
    fireEvent.keyDown(reopened[0], { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});

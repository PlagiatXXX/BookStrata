import { lazy, type ComponentType, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { createMemoryRouter, Link, RouterProvider, useBlocker, useNavigate } from "react-router-dom";
import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import * as wave from "@/ui/navigationWave/wave";
import { installNavigationWave } from "@/ui/navigationWave/routerWave";
import AppShell from "./App";

vi.mock("./AppProviders", () => ({ AppProviders: ({ children }: React.PropsWithChildren) => children }));
const auth = vi.hoisted(() => ({ user: null, isLoading: false }));
vi.mock("@/hooks/useAuthContext", () => ({ useAuth: () => auth }));
vi.mock("@/hooks/useAchievementNotifications", () => ({ useAchievementNotifications: () => ({}) }));
vi.mock("@/hooks/useAnalyticsTracker", () => ({ useAnalyticsTracker: vi.fn() }));
vi.mock("@/hooks/usePresence", () => ({ usePresence: vi.fn() }));
vi.mock("@/prompts/PromptProvider", () => ({ usePromptOrchestrator: () => ({}) }));
vi.mock("@/prompts/PromptSurface", () => ({ PromptSurface: () => null }));
vi.mock("@/components/SupportWidget", () => ({ SupportWidget: () => null }));
vi.mock("@/components/SessionExpiredOverlay", () => ({ SessionExpiredOverlay: () => null }));
vi.mock("@/components/DustDelete", () => ({ DustOverlay: () => null }));

const container = document.createElement("div");
container.id = "root";
let root: ReturnType<typeof createRoot>;
let router: ReturnType<typeof createMemoryRouter>;
let uninstallWave: () => void;

afterEach(() => {
  act(() => root.unmount());
  uninstallWave();
  router.dispose();
  container.remove();
  auth.isLoading = false;
});

function deferredPage(title: string, action?: ReactNode) {
  let finish!: () => void;
  const module = new Promise<{ default: ComponentType }>((resolve) => {
    finish = () => resolve({ default: () => <><h1>{title}</h1>{action}</> });
  });
  const Page = lazy(() => module);
  return { element: <Page />, finish };
}

async function start(html: string, action?: ReactNode) {
  container.innerHTML = html;
  document.body.append(container);
  const initial = container.querySelector("h1");
  const landing = deferredPage("Интерактивная страница", action);
  const about = deferredPage("О проекте");
  router = createMemoryRouter([{
    element: <AppShell />,
    children: [{ path: "/", element: landing.element }, { path: "/about", element: about.element }],
  }]);
  uninstallWave = installNavigationWave(router);
  root = createRoot(container);
  await act(async () => root.render(<RouterProvider router={router} />));
  return { initial, finish: landing.finish, about };
}

const snapshot = '<main><div class="lp-root"><h1>Книги</h1></div></main>';

it("сохраняет первый экран гостя до загрузки лендинга и затем показывает страницу один раз", async () => {
  const { initial, finish } = await start(snapshot);
  expect(screen.queryByText("Загрузка...")).not.toBeInTheDocument();
  expect(screen.getByRole("heading")).toBe(initial);
  await act(async () => finish());
  expect(screen.getByRole("heading")).toHaveTextContent("Интерактивная страница");
});

it("при восстановлении сессии запускает приложение, не дожидаясь загрузки лендинга", async () => {
  auth.isLoading = true;
  const { finish } = await start(snapshot);
  expect(screen.getByText("Загрузка...")).toBeVisible();
  await act(async () => finish());
});

it("показывает стандартную загрузку при запуске SPA без пререндера", async () => {
  const { finish } = await start("");
  expect(screen.getByText("Загрузка...")).toBeVisible();
  await act(async () => finish());
  expect(screen.getByRole("heading")).toHaveTextContent("Интерактивная страница");
});

it("после запуска с пререндером показывает индикатор для следующего маршрута", async () => {
  const { finish, about } = await start(snapshot);
  await act(async () => finish());
  await act(async () => { await router.navigate("/about"); });
  expect(screen.getByText("Загрузка...")).toBeVisible();
  await act(async () => about.finish());
  expect(screen.getByRole("heading")).toHaveTextContent("О проекте");
});

async function checkWave(check: (wave: {
  captured: () => boolean;
  loadPage: () => Promise<void>;
  finishWave: () => Promise<void>;
}) => Promise<void>, action = <Link to="/about"><span>О проекте</span></Link>, beforeUpdate?: () => Promise<void>) {
  const { finish, about } = await start("", action);
  await act(async () => finish());

  const original = Object.getOwnPropertyDescriptor(document, "startViewTransition");
  let update!: () => void | Promise<void>;
  let complete!: () => void;
  const finished = new Promise<void>(resolve => { complete = resolve; });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("CSS", { supports: () => true });
  vi.useFakeTimers();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as CanvasRenderingContext2D);
  const transition = vi.fn((callback: typeof update) => {
    update = callback;
    return { ready: new Promise(() => {}), finished, skipTransition: complete };
  });
  Object.defineProperty(document, "startViewTransition", { configurable: true, value: transition });

  const finishWave = async () => {
    await act(async () => { complete(); await finished; });
  };
  try {
    fireEvent.click(screen.getByText("О проекте"), { detail: 1, clientX: 82, clientY: 117 });
    expect(transition).toHaveBeenCalledOnce();
    expect(document.documentElement.style.getPropertyValue("--wave-origin")).toBe("82px 117px");
    expect(router.state.location.pathname).toBe("/");
    if (beforeUpdate) await act(beforeUpdate);
    let captured = false;
    await act(async () => {
      void Promise.resolve(update()).then(() => { captured = true; });
    });
    await check({
      captured: () => captured,
      loadPage: async () => { await act(async () => about.finish()); },
      finishWave,
    });
    expect(transition).toHaveBeenCalledOnce();
  } finally {
    await finishWave();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (original) Object.defineProperty(document, "startViewTransition", original);
    else Reflect.deleteProperty(document, "startViewTransition");
  }
}

it("не теряет адрес и контекст книги при переходе по ссылке, не анимирует историю", () =>
  checkWave(async ({ loadPage, finishWave }) => {
    await loadPage();
    expect(router.state.location).toMatchObject({
      pathname: "/about", search: "?from=books", hash: "#list", state: { fromBookSlug: "dune" },
    });
    expect(router.state.preventScrollReset).toBe(true);
    await finishWave();
    await act(async () => router.navigate(-1));
    expect(router.state.location.pathname).toBe("/");
    await act(async () => router.navigate(1));
    expect(router.state.location.pathname).toBe("/about");
  }, <Link to="/about?from=books#list" state={{ fromBookSlug: "dune" }} preventScrollReset>О проекте</Link>));

it("запускает волну для обычной кнопки с useNavigate и сохраняет replace", () => {
  function Button() {
    const navigate = useNavigate();
    return <button onClick={() => navigate("/about", { replace: true })}>О проекте</button>;
  }
  return checkWave(async ({ loadPage }) => {
    await loadPage();
    expect(router.state.historyAction).toBe("REPLACE");
    expect(screen.getByRole("heading")).toHaveTextContent("О проекте");
  }, <Button />);
});

it("не переносит клик по фильтру, якорю или модалке на следующий программный переход", async () => {
  const { finish, about } = await start("", <>
    <Link to="?sort=title">Сортировка</Link>
    <Link to="#list">Список</Link>
    <Link to="/about" onClick={e => e.preventDefault()}>Открыть модалку</Link>
  </>);
  await act(async () => finish());
  const effect = vi.spyOn(wave, "startWave").mockReturnValue(false);
  try {
    for (const name of ["Сортировка", "Список", "Открыть модалку"]) {
      fireEvent.click(screen.getByText(name), { detail: 1 });
    }
    expect(router.state.location).toMatchObject({ pathname: "/", hash: "#list" });
    await act(async () => router.navigate("/about", { replace: true }));
    await act(async () => about.finish());
    expect(screen.getByRole("heading")).toHaveTextContent("О проекте");
    expect(effect).not.toHaveBeenCalled();
  } finally {
    effect.mockRestore();
  }
});

it("сразу снимает старый кадр, если до захвата начался другой переход", () =>
  checkWave(async ({ captured }) => {
    expect(router.state.location).toMatchObject({ pathname: "/", search: "?sort=year" });
    expect(document.querySelector("canvas[data-nav-wave]")).toBeNull();
    expect(captured()).toBe(true);
  }, undefined, () => router.navigate("/?sort=year")));

it.each(["Остаться", "Уйти"])("не замораживает диалог блокировки до таймаута: %s", choice => {
  function Editor() {
    const blocker = useBlocker(true);
    if (blocker.state === "blocked") return <div role="dialog">
      <button onClick={blocker.reset}>Остаться</button>
      <button onClick={blocker.proceed}>Уйти</button>
    </div>;
    return <Link to="/about">О проекте</Link>;
  }
  return checkWave(async ({ captured, loadPage }) => {
    expect(screen.getByRole("dialog")).toBeVisible();
    expect(router.state.location.pathname).toBe("/");
    expect(document.querySelector("canvas[data-nav-wave]")).toBeNull();
    expect(captured()).toBe(true);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: choice }), { detail: 1 });
    });
    await loadPage();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(router.state.location.pathname).toBe(choice === "Уйти" ? "/about" : "/");
  }, <Editor />);
});

it("на быстром переходе захватывает страницу, а не кратковременный индикатор", () =>
  checkWave(async ({ captured, loadPage }) => {
    await act(async () => vi.advanceTimersByTimeAsync(320));
    expect(captured()).toBe(false);
    await loadPage();
    expect(captured()).toBe(true);
    expect(screen.getByRole("heading")).toHaveTextContent("О проекте");
    expect(document.querySelector("canvas[data-nav-wave]")).toBeInTheDocument();
  }));

it("на медленном переходе не заменяет индикатор страницей посреди волны", () =>
  checkWave(async ({ captured, loadPage, finishWave }) => {
    await act(async () => vi.advanceTimersByTimeAsync(500));
    expect(captured()).toBe(true);
    expect(screen.getByText("Загрузка...")).toBeVisible();
    expect(document.querySelector("canvas[data-nav-wave]")).toBeInTheDocument();
    await loadPage();
    expect(screen.getByText("Загрузка...")).toBeVisible();
    expect(screen.queryByRole("heading")).toBeNull();
    await finishWave();
    expect(screen.getByRole("heading")).toHaveTextContent("О проекте");
  }));

it("сразу открывает готовую страницу при прерывании волны пользователем", () =>
  checkWave(async ({ loadPage }) => {
    await act(async () => vi.advanceTimersByTimeAsync(500));
    await loadPage();
    expect(screen.getByText("Загрузка...")).toBeVisible();
    await act(async () => { fireEvent.wheel(window); });
    expect(screen.getByRole("heading")).toHaveTextContent("О проекте");
    expect(document.querySelector("canvas[data-nav-wave]")).toBeNull();
  }));

it("при отмене до захвата индикатора не блокирует страницу отложенным таймером", () =>
  checkWave(async ({ captured, loadPage }) => {
    await act(async () => vi.advanceTimersByTimeAsync(200));
    expect(captured()).toBe(false);
    await act(async () => { fireEvent.wheel(window); });
    expect(captured()).toBe(true);
    expect(document.querySelector("canvas[data-nav-wave]")).toBeNull();

    await act(async () => vi.advanceTimersByTimeAsync(300));
    await loadPage();
    expect(screen.getByRole("heading")).toHaveTextContent("О проекте");
    expect(screen.queryByText("Загрузка...")).toBeNull();
  }));

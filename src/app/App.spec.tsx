import { lazy, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { act, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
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

afterEach(() => {
  act(() => root.unmount());
  router.dispose();
  container.remove();
  auth.isLoading = false;
});

function deferredPage(title: string) {
  let finish!: () => void;
  const module = new Promise<{ default: ComponentType }>((resolve) => {
    finish = () => resolve({ default: () => <h1>{title}</h1> });
  });
  const Page = lazy(() => module);
  return { element: <Page />, finish };
}

async function start(html: string) {
  container.innerHTML = html;
  document.body.append(container);
  const initial = container.querySelector("h1");
  const landing = deferredPage("Интерактивная страница");
  const about = deferredPage("О проекте");
  router = createMemoryRouter([{
    element: <AppShell />,
    children: [{ path: "/", element: landing.element }, { path: "/about", element: about.element }],
  }]);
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

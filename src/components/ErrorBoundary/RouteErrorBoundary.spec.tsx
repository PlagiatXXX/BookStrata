import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockSentry = vi.hoisted(() => {
  const scope = { setTag: vi.fn(), setExtra: vi.fn() };
  return {
    scope,
    withScope: vi.fn((cb: (s: typeof scope) => void) => cb(scope)),
    captureException: vi.fn(() => "event-1"),
    lastEventId: vi.fn(() => "event-1"),
    showReportDialog: vi.fn(),
  };
});

vi.mock("@/lib/sentry", () => ({
  whenSentryReady: (action: (sdk: typeof mockSentry) => void) => action(mockSentry),
}));

import { RouteErrorBoundary } from "./RouteErrorBoundary";

function renderBoundary(element: ReactNode) {
  const router = createMemoryRouter([
    {
      errorElement: <RouteErrorBoundary />,
      children: [{ path: "/", element }],
    },
  ]);
  return render(<RouterProvider router={router} />);
}

function BrokenPage(): ReactNode {
  throw new Error("Тестовая ошибка рендера");
}

describe("RouteErrorBoundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("показывает понятную страницу-заглушку вместо сырого стека", () => {
    renderBoundary(<BrokenPage />);

    expect(
      screen.getByRole("heading", { name: "Что-то пошло не так" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "На главную" })).toBeInTheDocument();
    expect(screen.queryByText("Unexpected Application Error!")).not.toBeInTheDocument();
  });

  it("отправляет ошибку рендера маршрута в Sentry с контекстом", () => {
    renderBoundary(<BrokenPage />);

    expect(mockSentry.withScope).toHaveBeenCalledTimes(1);
    expect(mockSentry.scope.setTag).toHaveBeenCalledWith("boundary", "route");
    expect(mockSentry.captureException).toHaveBeenCalledTimes(1);
    expect(mockSentry.captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Тестовая ошибка рендера" }),
    );
  });

  it("обрабатывает не-Error значение ошибки", () => {
    function BrokenString(): ReactNode {
      throw "строковая ошибка";
    }

    renderBoundary(<BrokenString />);

    expect(
      screen.getByRole("heading", { name: "Что-то пошло не так" }),
    ).toBeInTheDocument();
    expect(mockSentry.captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: "строковая ошибка" }),
    );
  });
});

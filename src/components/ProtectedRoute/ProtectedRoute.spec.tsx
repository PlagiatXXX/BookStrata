import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { vi, describe, it, expect } from "vitest";
import { ProtectedRoute } from "./ProtectedRoute";

const mockUseAuth = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: mockUseAuth,
}));

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{location.pathname + location.search}</p>;
}

describe("ProtectedRoute", () => {
  it("перенаправляет гостя с личного кабинета на авторизацию с redirect", () => {
    mockUseAuth.mockReturnValue({ isAuthenticated: false, isLoading: false });

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<p>Личный кабинет</p>} />
          </Route>
          <Route path="/auth" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByText("Личный кабинет")).not.toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent(
      "/auth?redirect=%2Fdashboard",
    );
  });

  it("показывает личную страницу авторизованному пользователю", () => {
    mockUseAuth.mockReturnValue({ isAuthenticated: true, isLoading: false });

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<p>Личный кабинет</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Личный кабинет")).toBeInTheDocument();
  });
});

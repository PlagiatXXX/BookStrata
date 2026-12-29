import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import AdminDashboard from "./AdminDashboard";
import { getRegistrySummary } from '@/lib/minjustApi';

vi.mock('@/lib/minjustApi', () => ({ getRegistrySummary: vi.fn() }));

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/lib/adminStatsApi", () => ({
  getAdminDashboardStats: vi.fn(),
}));

import { useAuth } from "@/hooks/useAuthContext";
import { getAdminDashboardStats } from "@/lib/adminStatsApi";

const mockStats = {
  totalUsers: 150,
  proUsers: 18,
  tierLists: 45,
  activeNews: 12,
  violators: 2,
  feedbackCount: 5,
  onlineCount: 7,
  onlineUsersCount: 3,
  onlineGuestsCount: 4,
  newUsersToday: 6,
};

function renderComponent() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AdminDashboard />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("AdminDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({
      user: {
        userId: 1,
        username: "admin",
        role: "admin",
      },
      isLoading: false,
      isAuthenticated: true,
      logout: vi.fn(),
      refreshUser: vi.fn(),
      loginWithData: vi.fn(),
    });
    vi.mocked(getAdminDashboardStats).mockResolvedValue(mockStats as any);
    vi.mocked(getRegistrySummary).mockResolvedValue({history:[],pendingHigh:0,flaggedBookIds:[]});
  });

  it('показывает администратору ссылку на ещё не загруженный реестр', async () => {
    renderComponent();
    expect(await screen.findByText('Реестр не загружен')).toBeVisible();
    expect(screen.getByRole('link',{name:/Реестр Минюста/})).toHaveAttribute('href','/admin/minjust');
  });

  it('не запрашивает реестр для модератора', () => {
    const auth = useAuth();
    vi.mocked(useAuth).mockReturnValue({...auth,user:{...auth.user!,role:'moderator'}});
    renderComponent();
    expect(screen.queryByText('Реестр Минюста')).toBeNull();
    expect(getRegistrySummary).not.toHaveBeenCalled();
  });

  it.each([[-1,false],[0,true]] as const)('напоминает через семь суток (смещение %i мс), считает только сильные сигналы', async (delta, due) => {
    const date = new Date('2026-11-01T09:00:00Z');
    vi.spyOn(Date,'now').mockReturnValue(date.getTime() + 7 * 86400000 + delta);
    try {
      vi.mocked(getRegistrySummary).mockResolvedValue({
        history:[{id:2,importedAt:date.toISOString(),active:5230,added:0,removed:1,changed:2,checked:520,newMatches:12}],
        pendingHigh:3,flaggedBookIds:[2,3,4,5],
      });
      renderComponent();
      expect(await screen.findByText('Высокая уверенность: 3')).toBeVisible();
      expect(!!screen.queryByText('Пора обновить реестр')).toBe(due);
    } finally { vi.restoreAllMocks(); }
  });

  it("рендерит заголовок админ-панели и карточку «Подписки» в активном состоянии", async () => {
    renderComponent();

    expect(screen.getByText("Админ-панель")).toBeInTheDocument();
    expect(screen.getByText("Подписки")).toBeInTheDocument();

    const subscriptionsBtn = screen.getByRole("button", { name: /подписки/i });
    expect(subscriptionsBtn).not.toHaveClass("opacity-50");
  });

  it("клик по карточке «Подписки» выполняет навигацию на /admin/subscriptions", async () => {
    renderComponent();
    const user = userEvent.setup();

    const subscriptionsBtn = screen.getByRole("button", { name: /подписки/i });
    await user.click(subscriptionsBtn);

    expect(mockNavigate).toHaveBeenCalledWith("/admin/subscriptions");
  });

  it("отображает быструю статистику админа", async () => {
    renderComponent();

    await waitFor(() => {
      expect(screen.getByText("150")).toBeInTheDocument();
      expect(screen.getByText("45")).toBeInTheDocument();
      expect(screen.getByText("12")).toBeInTheDocument();
      expect(screen.getByText("18")).toBeInTheDocument();
      expect(screen.getByText("7")).toBeInTheDocument();
      expect(screen.getByText("+6 сегодня")).toBeInTheDocument();
    });
  });

  it("клик по кнопке «Назад» возвращает назад", async () => {
    renderComponent();
    const user = userEvent.setup();

    const backBtn = screen.getByRole("button", { name: "Назад" });
    await user.click(backBtn);

    expect(mockNavigate).toHaveBeenCalled();
  });
});

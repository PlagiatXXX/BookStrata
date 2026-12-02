import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import LandingPage from "./LandingPage";

const mockNavigate = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: () => ({ isAuthenticated: false, isLoading: false }),
}));

vi.mock("@/lib/authApi", () => ({
  hasSession: () => false,
}));

vi.mock("@/lib/tierListApi", () => ({
  getPublicTierLists: vi.fn().mockResolvedValue({ data: [] }),
}));

vi.mock("@/lib/battlesApi", () => ({
  getForumStats: vi.fn().mockResolvedValue({ totalUsers: 10, tierLists: 5, totalBooks: 100 }),
}));

vi.mock("@/lib/collectionsApi", () => ({
  getFeaturedCollections: vi.fn().mockResolvedValue([]),
  getCollections: vi.fn().mockResolvedValue([]),
}));

function renderLanding() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>,
  );
}

describe("LandingPage Hero", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("показывает две главные кнопки входа: 'Создать свой тир-лист' и 'Узнать свой Книжный ДНК'", () => {
    renderLanding();

    const createBtn = screen.getByRole("button", { name: /создать свой тир-лист/i });
    const dnaBtn = screen.getByRole("button", { name: /узнать свой книжный днк/i });

    expect(createBtn).toBeInTheDocument();
    expect(dnaBtn).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /как это выглядит/i })).toBeNull();

    fireEvent.click(createBtn);
    expect(mockNavigate).toHaveBeenCalledWith("/tier-lists/new");

    fireEvent.click(dnaBtn);
    expect(mockNavigate).toHaveBeenCalledWith("/reading-dna");
  });

  it("рендерит живой превью-тир-лист с обложками книг без псевдо-хрома (светофора)", () => {
    const { container } = renderLanding();

    expect(container.querySelector(".landing-hero__mockup-bar")).toBeNull();
    const covers = container.querySelectorAll(".landing-hero__mockup-cover");
    expect(covers.length).toBeGreaterThanOrEqual(6);
  });

  it("не упоминает отключённые баттлы и показывает Книжный ДНК в сценариях и скриншотах", async () => {
    renderLanding();

    expect(await screen.findByText("Узнайте свой Книжный ДНК")).toBeInTheDocument();
    expect(screen.queryByText(/участвуйте в баттлах/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/баттлы и обсуждения/i)).not.toBeInTheDocument();

    // В «Попробуйте прямо сейчас» оставлена одна кнопка «Смотреть все шаблоны»
    expect(screen.getByRole("button", { name: /смотреть все шаблоны/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /зарегистрироваться бесплатно/i })).not.toBeInTheDocument();
  });
});

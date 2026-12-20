import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ReadingDnaPage from "./ReadingDnaPage";
import { AuthContext, type AuthContextType, type AuthUser } from "@/contexts/auth.context";
import { BookshelfContext, type BookshelfContextType } from "@/contexts/bookshelf.context";
import * as readingDnaApi from "@/lib/readingDnaApi";
import { decodeDnaStorage } from "./utils/dnaStorage";
import { sileo } from "sileo";

vi.mock("sileo", () => ({
  sileo: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock("@/components/SEO/SEOHead", () => ({
  SEOHead: () => null,
}));

vi.mock("@/lib/analyticsApi", () => ({
  apiTrackEvent: vi.fn(),
}));

vi.mock("@/lib/gtm", () => ({
  pushDataLayerEvent: vi.fn(),
}));

vi.mock("@/lib/matchApi", () => ({
  getMatchedBooks: vi.fn().mockResolvedValue([]),
  matchedBooksKey: vi.fn().mockReturnValue(["matchedBooks"]),
}));

vi.mock("@/lib/readingDnaApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/readingDnaApi")>();
  return {
    ...actual,
    getReadingArchetypes: vi.fn().mockResolvedValue([]),
    getMyReadingDna: vi.fn().mockResolvedValue(null),
    getReadingTicket: vi.fn().mockResolvedValue(null),
    getTicketDuels: vi.fn().mockResolvedValue({
      totalDuels: 0,
      bestMatch: null,
      mainAntagonist: null,
      recentDuels: [],
    }),
    getReadingArchetypeStats: vi.fn().mockResolvedValue({
      totalTickets: 100,
      distribution: {},
    }),
    getReadingCelebrities: vi.fn().mockResolvedValue([]),
    getReadingTwins: vi.fn().mockResolvedValue({ twins: [] }),
    saveReadingDna: vi.fn(),
    conductReadingDuel: vi.fn(),
    shareReadingTicket: vi.fn().mockResolvedValue(undefined),
    getDailyDna: vi.fn().mockResolvedValue({ status: "unavailable" }),
    answerDaily: vi.fn().mockResolvedValue({ status: "unavailable" }),
    replaceDaily: vi.fn().mockResolvedValue({ status: "unavailable" }),
  };
});

function renderPage(
  initialRoute = "/reading-dna",
  authUser: AuthUser | null = { userId: 1, username: "admin", role: "ADMIN" }
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const shelfValue = {
    shelf: {},
    slugShelf: {},
    guestBookMeta: {},
    guestReadingSessions: {},
    guestPlannedStartDates: {},
    guestShelfReasons: {},
    isLoading: false,
    totalCount: 0,
    readCount: 0,
    wantToReadCount: 0,
    readingCount: 0,
    anholCount: 0,
    toggleStatus: vi.fn(),
    setStatus: vi.fn(),
    updateGuestReadingSession: vi.fn(),
    createGuestReadingSession: vi.fn(),
    updateGuestPlannedStartDate: vi.fn(),
    removeStatus: vi.fn(),
    removeBooks: vi.fn(),
    clearShelf: vi.fn(),
    importLocalShelf: vi.fn().mockResolvedValue(undefined),
    shelfAdditionPulse: null,
  } as unknown as BookshelfContextType;

  const renderWithUser = (user: AuthUser | null) => {
    const authValue: AuthContextType = {
      user,
      isLoading: false,
      isAuthenticated: Boolean(user),
      logout: vi.fn(),
      refreshUser: vi.fn(),
      loginWithData: vi.fn(),
    };
    return (
      <AuthContext.Provider value={authValue}>
        <BookshelfContext.Provider value={shelfValue}>
          <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={[initialRoute]}>
              <ReadingDnaPage />
            </MemoryRouter>
          </QueryClientProvider>
        </BookshelfContext.Provider>
      </AuthContext.Provider>
    );
  };
  const view = render(renderWithUser(authUser));
  return {
    ...view,
    rerenderWithUser: (user: AuthUser | null) => view.rerender(renderWithUser(user)),
  };
}

describe("ReadingDnaPage", () => {
  const originalClipboardDescriptor = Object.getOwnPropertyDescriptor(
    navigator,
    "clipboard"
  );

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    if (originalClipboardDescriptor) {
      Object.defineProperty(navigator, "clipboard", originalClipboardDescriptor);
    } else {
      delete (navigator as unknown as { clipboard?: Clipboard }).clipboard;
    }
  });

  describe("Публичный доступ к Книжному ДНК", () => {
    it("отображает полноценный интерфейс для неавторизованного пользователя (гостя)", () => {
      renderPage("/reading-dna", null);

      expect(screen.getByRole("button", { name: /^Тест$/i })).toBeInTheDocument();
      expect(screen.queryByText(/Спецпроект BookStrata · Скоро открытие/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Режим администратора/i)).not.toBeInTheDocument();
    });

    it("отображает полноценный интерфейс для авторизованного обычного пользователя", () => {
      const normalUser: AuthUser = { userId: 42, username: "reader", role: "USER" };
      renderPage("/reading-dna", normalUser);

      expect(screen.getByRole("button", { name: /^Тест$/i })).toBeInTheDocument();
      expect(screen.queryByText(/Спецпроект BookStrata · Скоро открытие/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Режим администратора/i)).not.toBeInTheDocument();
    });

    it("отображает полноценный интерфейс без админ-плашки для роли ADMIN/admin", () => {
      const adminUser: AuthUser = { userId: 1, username: "admin", role: "admin" };
      renderPage("/reading-dna", adminUser);

      expect(screen.getByRole("button", { name: /^Тест$/i })).toBeInTheDocument();
      expect(screen.queryByText(/Режим администратора/i)).not.toBeInTheDocument();
    });
  });

  describe("Изоляция хранилища и защита от показа чужого билета", () => {
    it("не переносит черновик предыдущего пользователя при смене аккаунта без перезагрузки", async () => {
      const firstDraft = {
        step: 2,
        axes: { storyFocus: 91 },
        favoriteBooks: [{ title: "Черновик первого пользователя" }],
      };
      const secondDraft = {
        step: 1,
        axes: { storyFocus: 24 },
        favoriteBooks: [{ title: "Черновик второго пользователя" }],
      };
      localStorage.setItem("bs_reading_dna_draft_user_1", JSON.stringify(firstDraft));
      localStorage.setItem("bs_reading_dna_draft_user_2", JSON.stringify(secondDraft));

      const view = renderPage("/reading-dna", { userId: 1, username: "first", role: "USER" });
      view.rerenderWithUser({ userId: 2, username: "second", role: "USER" });

      await waitFor(() => {
        const savedSecondDraft = decodeDnaStorage(JSON.parse(localStorage.getItem("bs_reading_dna_draft_user_2")!)) as typeof secondDraft;
        expect(savedSecondDraft.axes.storyFocus).toBe(24);
        expect(savedSecondDraft.favoriteBooks[0].title).toBe("Черновик второго пользователя");
      });
    });
    it("авторизованный пользователь без ДНК в базе не видит чужой билет из устаревшего ключа localStorage", () => {
      // Имитируем старый ключ чужого админского билета
      localStorage.setItem(
        "bs_reading_dna_ticket",
        JSON.stringify({
          id: 99,
          ticketNumber: "BS-ADMIN-TICKET",
          customName: "Админский билет",
          archetype: "meaning-architect",
          archetypeName: "Архитектор смыслов",
          theme: "craft",
          axes: { storyFocus: 80, emotionalWeight: 50, pace: 50, darkness: 50, scope: 50, complexity: 50 },
          favoriteBooks: [],
          likedGenres: [],
          dislikedGenres: [],
          favoriteAuthors: [],
          viewsCount: 1,
        })
      );

      const adminWithoutDna: AuthUser = { userId: 2, username: "admin2", role: "ADMIN" };
      renderPage("/reading-dna", adminWithoutDna);

      // Старый неизолированный ключ должен быть очищен
      expect(localStorage.getItem("bs_reading_dna_ticket")).toBeNull();
      // Чужой билет не должен отображаться
      expect(screen.queryByText("BS-ADMIN-TICKET")).not.toBeInTheDocument();
      // По умолчанию открыта вкладка «О проекте»
      expect(screen.getByRole("button", { name: /^О проекте$/i })).toBeInTheDocument();
    });
  });

  describe("Основная функциональность", () => {
    it("показывает кнопку «Полка» в шапке с целью для flyToShelf", () => {
      renderPage("/reading-dna", null);
      const shelfBtn = screen.getByRole("button", { name: /^Полка$/i });
      expect(shelfBtn).toHaveAttribute("data-analytics", "nav.main.shelf");
    });

    it("показывает ошибку, если браузер не разрешил скопировать ссылку на билет", async () => {
      const user = userEvent.setup();
      const ticket = {
        id: 1,
        ticketNumber: "BS-1111-A",
        customName: "Тестер",
        archetype: "truth-seeker",
        archetypeName: "Искатель",
        axes: { storyFocus: 50, emotionalWeight: 50, pace: 50, darkness: 50, scope: 50, complexity: 50 },
        favoriteBooks: [],
      };
      localStorage.setItem("bs_reading_dna_ticket_user_1", JSON.stringify(ticket));
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: vi.fn().mockRejectedValue(new Error("clipboard denied")) },
      });

      renderPage("/reading-dna?tab=ticket");
      await user.click(await screen.findByRole("button", { name: "Скопировать ссылку" }));

      expect(sileo.error).toHaveBeenCalled();
    });

    it("отображает заголовок, навигационные вкладки и переключает архивные документы по клику на вкладку", async () => {
      const user = userEvent.setup();
      renderPage();

      // Заголовок и навигация
      expect(screen.getByRole("heading", { name: /Книжный ДНК: узнайте, какой вы читатель/i })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /Главная/i })).toBeInTheDocument();
      expect(screen.getAllByRole("button", { name: /Назад/i }).length).toBeGreaterThan(0);
      const aboutTab = screen.getByRole("button", { name: /^О проекте$/i });
      const testTab = screen.getByRole("button", { name: /^Тест$/i });
      const ticketTab = screen.getByRole("button", { name: /^Билет$/i });
      const duelTab = screen.getByRole("button", { name: /^Сравнение$/i });
      const hubTab = screen.getByRole("button", { name: /^Витрина$/i });

      expect(aboutTab).toBeInTheDocument();
      expect(testTab).toBeInTheDocument();
      expect(ticketTab).toBeInTheDocument();
      expect(duelTab).toBeInTheDocument();
      expect(hubTab).toBeInTheDocument();

      // По умолчанию открыт промо-лендинг «О проекте»
      expect(screen.getByText(/Расшифруйте свой литературный вкус по 6 осям/i)).toBeInTheDocument();
      expect(screen.queryByText(/Документ I — Анкета читателя/i)).not.toBeInTheDocument();

      // Переключаемся на Тест
      await user.click(testTab);
      expect(await screen.findByText(/Документ I — Анкета читателя/i)).toBeInTheDocument();
      expect(screen.getByText(/Что вам нравится в книге\?/i)).toBeInTheDocument();

      // Переключаемся на Билет
      await user.click(ticketTab);
      expect(await screen.findByText(/Коллекционный экспонат · Документ II/i)).toBeInTheDocument();
      await waitFor(() => {
        expect(screen.queryByText(/Документ I — Анкета читателя/i)).not.toBeInTheDocument();
      });
      expect(screen.getByText(/Бланк пуст/i)).toBeInTheDocument();

      // Переключаемся на Сравнение
      await user.click(duelTab);
      expect(await screen.findByText(/Документ III — Сравнение вкусов/i)).toBeInTheDocument();
      await waitFor(() => {
        expect(screen.queryByText(/Коллекционный экспонат · Документ II/i)).not.toBeInTheDocument();
      });

      // Переключаемся на Витрину
      await user.click(hubTab);
      expect(await screen.findByText(/Документ IV — Витрина/i)).toBeInTheDocument();
      await waitFor(() => {
        expect(screen.queryByText(/Документ III — Сравнение вкусов/i)).not.toBeInTheDocument();
      });

      // Возвращаемся обратно на Тест
      await user.click(testTab);
      expect(await screen.findByText(/Документ I — Анкета читателя/i)).toBeInTheDocument();
      await waitFor(() => {
        expect(screen.queryByText(/Документ IV — Витрина/i)).not.toBeInTheDocument();
      });
    });

    it("по умолчанию загружается светлая крафтовая тема и позволяет переключать тему по кнопке", async () => {
      const user = userEvent.setup();
      renderPage();

      const moonBtn = screen.getByRole("button", { name: /Переключить на ночной архив/i });
      expect(moonBtn).toBeInTheDocument();
      expect(moonBtn).toHaveTextContent("🌙");

      await user.click(moonBtn);
      const sunBtn = screen.getByRole("button", { name: /Переключить на крафтовую анкету/i });
      expect(sunBtn).toBeInTheDocument();
      expect(sunBtn).toHaveTextContent("☀️");

      await user.click(sunBtn);
      expect(screen.getByRole("button", { name: /Переключить на ночной архив/i })).toHaveTextContent("🌙");
    });

    it("сохраняет тему в localStorage и считывает её при входе", async () => {
      const user = userEvent.setup();
      const { unmount } = renderPage();
      const moonBtn = screen.getByRole("button", { name: /Переключить на ночной архив/i });
      await user.click(moonBtn);

      expect(localStorage.getItem("bs_reading_dna_theme")).toBe("dark");
      unmount();

      renderPage();
      expect(screen.getByRole("button", { name: /Переключить на крафтовую анкету/i })).toBeInTheDocument();
    });

    it("восстанавливает сохранённый черновик теста из изолированного localStorage при входе", () => {
      localStorage.setItem(
        "bs_reading_dna_draft_user_1",
        JSON.stringify({
          step: 6,
          axes: { storyFocus: 85, emotionalWeight: 70, pace: 40, darkness: 90, scope: 60, complexity: 75 },
          favoriteBooks: [{ title: "Имя розы", author: "Умберто Эко" }],
          kryptonite: null,
        })
      );

      renderPage();

      expect(screen.getByText(/Печать: ваши книги/i)).toBeInTheDocument();
      expect(screen.getAllByText("Имя розы").length).toBeGreaterThan(0);
      expect(screen.getByText(/Начать заново/i)).toBeInTheDocument();
    });

    it("по умолчанию оси стоят на 0 и кнопка «Дальше» заблокирована, пока пользователь не взаимодействует", async () => {
      const user = userEvent.setup();
      renderPage();

      const testTab = screen.getByRole("button", { name: /^Тест$/i });
      await user.click(testTab);

      const nextBtn = await screen.findByRole("button", { name: /Дальше/i });
      expect(nextBtn).toBeDisabled();

      const slider = screen.getByRole("slider");
      expect(slider).toHaveAttribute("aria-valuenow", "0");
    });

    it("отображает рукописный текст в светлой теме и логотип DNA.webp в тёмной теме", async () => {
      const user = userEvent.setup();
      renderPage();

      expect(screen.getAllByText("Книжный ДНК").length).toBeGreaterThan(0);
      expect(screen.queryByAltText("Книжный ДНК")).not.toBeInTheDocument();

      const themeBtn = screen.getByTitle(/Темный ночной архив/i);
      await user.click(themeBtn);

      const logoImg = await screen.findByAltText("Книжный ДНК");
      expect(logoImg).toHaveAttribute("src", "/images/reading-dna/DNA.webp");
    });

    it("по ссылке ?ticket=X&tab=compare открывает вкладку «Сравнение вкусов»", async () => {
      renderPage("/reading-dna?ticket=BS-1234-X&tab=compare");

      expect(await screen.findByText(/Документ III — Сравнение вкусов/i)).toBeInTheDocument();
      expect(screen.queryByText(/Коллекционный экспонат · Документ II/i)).not.toBeInTheDocument();
    });

    it("по ссылке ?ticket=X без tab открывает вкладку «Билет»", async () => {
      renderPage("/reading-dna?ticket=BS-1234-X");

      expect(await screen.findByText(/Коллекционный экспонат · Документ II/i)).toBeInTheDocument();
      expect(screen.queryByText(/Документ III — Сравнение вкусов/i)).not.toBeInTheDocument();
    });

    it("по ссылке ?tab=test открывает вкладку «Тест» даже с нулевого шага", async () => {
      renderPage("/reading-dna?tab=test", null);

      expect(await screen.findByText(/Документ I — Анкета читателя/i)).toBeInTheDocument();
      expect(screen.getByText(/Что вам нравится в книге\?/i)).toBeInTheDocument();
    });

    it("при переключении с вкладки сравнения с оппонентом на вкладку «Билет» переключает документ", async () => {
      const user = userEvent.setup();
      renderPage("/reading-dna?tab=compare&with=BS-4530-V", null);

      expect(await screen.findByText(/Документ III — Сравнение вкусов/i)).toBeInTheDocument();

      const ticketTab = screen.getByRole("button", { name: /^Билет$/i });
      await user.click(ticketTab);

      expect(await screen.findByText(/Коллекционный экспонат · Документ II/i)).toBeInTheDocument();
      expect(screen.queryByText(/Документ III — Сравнение вкусов/i)).not.toBeInTheDocument();
    });

    it("клик по кнопке «Все сравнения и знаменитости» с одного нажатия возвращает в хаб сравнений", async () => {
      const user = userEvent.setup();
      const mockTicket = {
        id: 1,
        ticketNumber: "BS-1111-A",
        customName: "Тестер",
        archetype: "truth-seeker",
        archetypeName: "Искатель",
        axes: { storyFocus: 50, emotionalWeight: 50, pace: 50, darkness: 50, scope: 50, complexity: 50 },
        favoriteBooks: [],
      };
      localStorage.setItem("bs_reading_dna_ticket_user_1", JSON.stringify(mockTicket));

      vi.mocked(readingDnaApi.getReadingTicket).mockResolvedValue({
        id: 2,
        ticketNumber: "BS-4530-V",
        customName: "Оппонент",
        axes: { storyFocus: 50, emotionalWeight: 50, pace: 50, darkness: 50, scope: 50, complexity: 50 },
        favoriteBooks: [],
      } as any);

      vi.mocked(readingDnaApi.conductReadingDuel).mockResolvedValue({
        compatibility: 70,
        verdict: "Резонанс",
        breakdown: {},
      } as any);

      renderPage("/reading-dna?tab=compare&with=BS-4530-V");

      // Дожидаемся экрана дуэли
      const backBtn = await screen.findByRole("button", { name: /Все сравнения и знаменитости/i });
      expect(backBtn).toBeInTheDocument();

      // Нажимаем ровно один раз
      await user.click(backBtn);

      // С одного нажатия сразу отображается хаб сравнений
      expect(await screen.findByText(/СРАВНЕНИЕ ВКУСОВ С ДРУЗЬЯМИ/i)).toBeInTheDocument();
      expect(screen.queryByText(/ИТОГ СРАВНЕНИЯ ВКУСОВ/i)).not.toBeInTheDocument();
    });

    it("при просмотре чужого билета кнопка «Сравнить вкусы» в плашке открывает сравнение с этим оппонентом", async () => {
      const user = userEvent.setup();
      vi.mocked(readingDnaApi.getReadingTicket).mockResolvedValue({
        id: 42,
        ticketNumber: "BS-9999-Z",
        customName: "Другой Читатель",
        archetype: "truth-seeker",
        archetypeName: "Искатель",
        axes: { storyFocus: 60, emotionalWeight: 40, pace: 50, darkness: 30, scope: 70, complexity: 50 },
        favoriteBooks: [],
      } as any);

      renderPage("/reading-dna?ticket=BS-9999-Z");

      // Дожидаемся загрузки чужого билета по query
      expect(await screen.findByText(/Билет читателя:/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Другой Читатель/i).length).toBeGreaterThan(0);

      const compareBtn = screen.getByRole("button", { name: /Сравнить вкусы/i });
      await user.click(compareBtn);

      // Должен открыться экран сравнения вкусов
      expect(await screen.findByText(/Документ III — Сравнение вкусов/i)).toBeInTheDocument();
    });

    it("если билет уже запечатан, на вкладке «Тест» показывается шлюз перекалибровки с попытками", async () => {
      const user = userEvent.setup();
      const mockTicket = {
        id: 1,
        ticketNumber: "BS-7777-K",
        customName: "Тестер",
        archetype: "meaning-architect",
        archetypeName: "Архитектор смыслов",
        motto: "Книга — архитектура мысли",
        axes: { storyFocus: 80, emotionalWeight: 70, pace: 60, darkness: 50, scope: 70, complexity: 85 },
        favoriteBooks: [
          { title: "Книга 1", author: "Автор 1" },
          { title: "Книга 2", author: "Автор 2" },
          { title: "Книга 3", author: "Автор 3" },
        ],
        kryptoniteBook: null,
        retestCount: 1,
        retestsLeft: 2,
      };

      vi.mocked(readingDnaApi.getMyReadingDna).mockResolvedValue(mockTicket as any);

      renderPage("/reading-dna?tab=test");

      // Должен отобразиться шлюз перекалибровки, а не сырая анкета
      expect(await screen.findByText(/Читательский ДНК зафиксирован/i)).toBeInTheDocument();
      expect(screen.getByText(/#BS-7777-K/i)).toBeInTheDocument();
      expect(screen.getByText(/Архивная перекалибровка/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Начать перекалибровку \(2 из 3\)/i })).toBeInTheDocument();

      // Нажимаем «Начать перекалибровку»
      const startRetestBtn = screen.getByRole("button", { name: /Начать перекалибровку/i });
      await user.click(startRetestBtn);

      // Должен открыться режим перекалибровки
      expect(await screen.findByText(/Режим архивной перекалибровки/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /✕ Отменить перекалибровку/i })).toBeInTheDocument();
    });

    it("сообщает об ошибке создания билета, а не перекалибровки при первом сохранении", async () => {
      const user = userEvent.setup();
      vi.mocked(readingDnaApi.getMyReadingDna).mockResolvedValue(null);
      vi.mocked(readingDnaApi.saveReadingDna).mockRejectedValue(new Error("offline"));
      localStorage.setItem("bs_reading_dna_draft_user_1", JSON.stringify({
        step: 6,
        axes: { storyFocus: 0, emotionalWeight: 0, pace: 0, darkness: 0, scope: 0, complexity: 0 },
        favoriteBooks: [{ title: "Книга 1" }, { title: "Книга 2" }, { title: "Книга 3" }],
        kryptonite: { title: "Криптонит" },
      }));

      renderPage("/reading-dna?tab=test");
      await user.click(await screen.findByRole("button", { name: /Запечатать билет/i }));

      await waitFor(() => {
        expect(sileo.error).toHaveBeenCalledWith(expect.objectContaining({
          title: "Не удалось сохранить читательский билет",
          description: "offline",
        }));
      });
    });

    it("успешное сохранение теста дёргает цель Метрики dna_complete", async () => {
      const user = userEvent.setup();
      const ymSpy = vi.fn();
      window.ym = ymSpy;

      const mockTicket = {
        id: 1,
        ticketNumber: "BS-7777-K",
        customName: "Тестер",
        archetype: "meaning-architect",
        archetypeName: "Архитектор смыслов",
        motto: "Книга — архитектура мысли",
        axes: { storyFocus: 80, emotionalWeight: 70, pace: 60, darkness: 50, scope: 70, complexity: 85 },
        favoriteBooks: [
          { title: "Книга 1", author: "Автор 1" },
          { title: "Книга 2", author: "Автор 2" },
          { title: "Книга 3", author: "Автор 3" },
        ],
        kryptoniteBook: null,
        retestCount: 1,
        retestsLeft: 2,
      };
      vi.mocked(readingDnaApi.getMyReadingDna).mockResolvedValue(mockTicket as any);
      vi.mocked(readingDnaApi.saveReadingDna).mockResolvedValue({
        ...mockTicket,
        ticketNumber: "BS-8888-N",
        retestCount: 2,
        retestsLeft: 1,
      } as any);

      try {
        renderPage("/reading-dna?tab=test");

        const startRetestBtn = await screen.findByRole("button", { name: /Начать перекалибровку/i });
        await user.click(startRetestBtn);

        // Проходим 6 вопросов шкал до шага книг
        for (let step = 0; step < 6; step++) {
          const nextBtn = await screen.findByRole("button", { name: /Дальше/i });
          if ((nextBtn as HTMLButtonElement).disabled) {
            fireEvent.keyDown(screen.getByRole("slider"), { key: "ArrowRight" });
          }
          await user.click(nextBtn);
        }

        const sealBtn = await screen.findByRole("button", { name: /Запечатать билет/i });
        await waitFor(() => expect(sealBtn).toBeEnabled());
        await user.click(sealBtn);

        await waitFor(() => {
          expect(ymSpy).toHaveBeenCalledWith(109755750, "reachGoal", "dna_complete");
        });
      } finally {
        delete window.ym;
      }
    });

    it("при переходе с challenge-приглашения к тесту сохраняет баннер дуэли против оппонента", async () => {
      const user = userEvent.setup();
      vi.mocked(readingDnaApi.getReadingTicket).mockResolvedValue({
        id: 15,
        ticketNumber: "BS-4530-V",
        customName: "Алиса",
        archetype: "meaning-architect",
        archetypeName: "Архитектор смыслов",
        axes: { storyFocus: 70, emotionalWeight: 60, pace: 50, darkness: 40, scope: 65, complexity: 80 },
        favoriteBooks: [],
      } as any);

      renderPage("/reading-dna?challenge=BS-4530-V", null);

      const startBtn = await screen.findByRole("button", { name: /Сравнить вкусы \(пройти тест за 2 минуты\)/i });
      await user.click(startBtn);

      expect(await screen.findByText(/Документ I — Анкета читателя/i)).toBeInTheDocument();
      expect(await screen.findByText(/Дуэль против Алиса \(#BS-4530-V\)/i)).toBeInTheDocument();
    });

    it("маршрут QR-кода /reading-dna/duel?ticket=X открывает вкладку «Сравнение вкусов»", async () => {
      vi.mocked(readingDnaApi.getReadingTicket).mockResolvedValue({
        id: 15,
        ticketNumber: "BS-4530-V",
        customName: "Алиса",
        archetype: "meaning-architect",
        archetypeName: "Архитектор смыслов",
        axes: { storyFocus: 70, emotionalWeight: 60, pace: 50, darkness: 40, scope: 65, complexity: 80 },
        favoriteBooks: [],
      } as any);

      renderPage("/reading-dna/duel?ticket=BS-4530-V", null);

      expect(await screen.findByText(/Документ III — Сравнение вкусов/i)).toBeInTheDocument();
      expect(await screen.findByText(/Алиса предлагает сравнить вкусы!/i)).toBeInTheDocument();
    });

    it("при ошибке загрузки ?ticket=BS-4040-X отображает экран «Билет не найден» вместо пустого бланка", async () => {
      vi.mocked(readingDnaApi.getReadingTicket).mockRejectedValueOnce(new Error("Not found"));

      renderPage("/reading-dna?ticket=BS-4040-X", null);

      expect(await screen.findByText(/Билет #BS-4040-X не найден/i)).toBeInTheDocument();
    });

    it("при просмотре чужого билета клик по «К моему билету» возвращает к собственному билету и скрывает плашку", async () => {
      const user = userEvent.setup();
      vi.mocked(readingDnaApi.getMyReadingDna).mockResolvedValue({
        id: 1,
        ticketNumber: "BS-7777-K",
        customName: "Мой Профиль",
        archetype: "meaning-architect",
        archetypeName: "Архитектор смыслов",
        axes: { storyFocus: 80, emotionalWeight: 70, pace: 60, darkness: 50, scope: 70, complexity: 85 },
        favoriteBooks: [],
      } as any);

      vi.mocked(readingDnaApi.getReadingTicket).mockResolvedValue({
        id: 42,
        ticketNumber: "BS-9999-Z",
        customName: "Другой Читатель",
        archetype: "truth-seeker",
        archetypeName: "Искатель",
        axes: { storyFocus: 60, emotionalWeight: 40, pace: 50, darkness: 30, scope: 70, complexity: 50 },
        favoriteBooks: [],
      } as any);

      renderPage("/reading-dna?ticket=BS-9999-Z");

      expect(await screen.findByText(/Билет читателя:/i)).toBeInTheDocument();
      expect((await screen.findAllByText(/BS-9999-Z/)).length).toBeGreaterThan(0);
      expect(
        screen.getByRole("heading", { name: "Читательский паспорт" })
      ).toBeInTheDocument();
      expect(screen.queryByText("Ваш читательский паспорт")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Бросить вызов/i })).not.toBeInTheDocument();

      const myTicketBtn = await screen.findByRole("button", { name: /^К моему билету$/i });
      await user.click(myTicketBtn);

      expect((await screen.findAllByText(/BS-7777-K/)).length).toBeGreaterThan(0);
      expect(screen.queryByText(/Билет читателя:/i)).not.toBeInTheDocument();
    });
  });

  describe("Вкладка «Билет» — редизайн читательского паспорта", () => {
    const storedTicket = {
      id: 1,
      ticketNumber: "BS-7777-K",
      customName: "Тестер",
      archetype: "meaning-architect",
      archetypeName: "Архитектор смыслов",
      motto: "Книга — архитектура мысли",
      axes: { storyFocus: 80, emotionalWeight: 70, pace: 60, darkness: 50, scope: 70, complexity: 85 },
      favoriteBooks: [],
      kryptoniteBook: null,
    };

    it("при сохранённом билете показывает заголовок «Ваш читательский паспорт» и кнопку «Бросить вызов»", async () => {
      localStorage.setItem("bs_reading_dna_ticket_user_1", JSON.stringify(storedTicket));
      renderPage("/reading-dna");

      expect(await screen.findByText(/Ваш читательский паспорт/i)).toBeInTheDocument();
      expect(screen.getByText(/Коллекционный экспонат · Документ II/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Бросить вызов/i })).toBeInTheDocument();
      expect(screen.getAllByText("BS-7777-K").length).toBeGreaterThan(0);
    });

    it("во вкладке «Билет» без билета показывает «Бланк пуст» и не показывает «Бросить вызов»", async () => {
      renderPage("/reading-dna?tab=ticket");

      expect(await screen.findByText(/Бланк пуст/i)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Бросить вызов/i })).not.toBeInTheDocument();
    });

    it("клик по «Бросить вызов» копирует ссылку с /reading-dna?challenge=", async () => {
      const user = userEvent.setup();
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText },
        configurable: true,
      });
      vi.mocked(readingDnaApi.shareReadingTicket).mockResolvedValue(undefined as never);
      localStorage.setItem("bs_reading_dna_ticket_user_1", JSON.stringify(storedTicket));

      renderPage("/reading-dna");

      const challengeBtn = await screen.findByRole("button", { name: /Бросить вызов/i });
      await user.click(challengeBtn);

      await waitFor(() => {
        expect(writeText).toHaveBeenCalledWith(
          expect.stringContaining("/reading-dna?challenge=BS-7777-K")
        );
      });
    });

    it("по умолчанию открыта вкладка «Пульс и подбор», переключение на «Дуэли и близнецы» работает", async () => {
      const user = userEvent.setup();
      localStorage.setItem("bs_reading_dna_ticket_user_1", JSON.stringify(storedTicket));
      renderPage("/reading-dna");

      const pulseTab = await screen.findByRole("tab", { name: /Пульс и подбор/i });
      expect(pulseTab).toHaveAttribute("aria-selected", "true");
      expect(screen.getByText(/3 книги под ваше настроение/i)).toBeInTheDocument();

      const socialTab = screen.getByRole("tab", { name: /Дуэли и близнецы/i });
      await user.click(socialTab);

      await waitFor(() => {
        expect(socialTab).toHaveAttribute("aria-selected", "true");
      });
      expect(await screen.findByRole("heading", { name: "Дуэли" })).toBeInTheDocument();
    });
  });
});

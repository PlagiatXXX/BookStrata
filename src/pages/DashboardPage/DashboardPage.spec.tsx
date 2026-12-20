/// <reference types="vitest/globals" />

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import DashboardPage from "./DashboardPage";
import * as userApiModule from "@/lib/userApi";
import * as authContextModule from "@/hooks/useAuthContext";
import * as tierListApiModule from "@/lib/tierListApi";
import type { Mock } from "vitest";

const { mockNavigate } = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
}));

// Моки для хуков
vi.mock("@/lib/userApi", () => ({
  apiGetUserStats: vi.fn(),
  apiGetMyTierLists: vi.fn(),
  apiGetMyBooks: vi.fn(),
  apiGetActivityTimeline: vi.fn(),
}));

vi.mock("@/lib/tierListApi", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/tierListApi")>(
      "@/lib/tierListApi",
    );
  return {
    ...actual,
    createTierList: vi.fn(),
    updateTierListTitle: vi.fn(),
    deleteTierList: vi.fn(),
    getPublicTierLists: vi.fn().mockResolvedValue({ data: [] }),
  };
});

vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/hooks/useBookshelf", () => ({
  useBookshelf: vi.fn(() => ({
    shelf: {},
    slugShelf: {},
    guestBookMeta: {},
    isLoading: false,
    totalCount: 0,
    readCount: 0,
    wantToReadCount: 0,
    toggleStatus: vi.fn(),
    setStatus: vi.fn(),
    removeStatus: vi.fn(),
    removeBooks: vi.fn(),
    clearShelf: vi.fn(),
    importLocalShelf: vi.fn(),
  })),
}));

vi.mock("@/hooks/useAiLibrarian", () => ({
  useAiLibrarian: vi.fn(() => ({
    messages: [],
    isStreaming: false,
    streamingContent: "",
    error: null,
    status: "online",
    sendMessage: vi.fn(),
    clearMessages: vi.fn(),
    refreshStatus: vi.fn(),
    switchSession: vi.fn(),
    activeSessionKey: "__global",
  })),
}));

vi.mock("@/hooks/useBodyScrollLock", () => ({
  useBodyScrollLock: vi.fn(),
}));

vi.mock("@/lib/logger", () => {
  const m = { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() };
  return { default: m, createLogger: vi.fn(() => m) };
});

vi.mock("react-router-dom", async () => {
  const actual =
    await vi.importActual<typeof import("react-router-dom")>(
      "react-router-dom",
    );
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return ({ children }: { children: React.ReactNode }) => (
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </BrowserRouter>
  );
};

describe("DashboardPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Мокаем useAuth
    vi.mocked(authContextModule.useAuth).mockReturnValue({
      user: {
        userId: 1,
        username: "testuser",
        avatarUrl: null,
      },
      isLoading: false,
      isAuthenticated: true,
      logout: vi.fn(),
      refreshUser: vi.fn(),
      loginWithData: vi.fn(),
    });

    // Мокаем статистику
    vi.mocked(userApiModule.apiGetUserStats as Mock).mockResolvedValue({
      tierListsCount: 2,
      publishedCount: 1,
      likesCount: 15,
      templatesCount: 0,
      likesTodayCount: 0,
      totalBooks: 10,
      lastActivity: new Date().toISOString(),
      totalActiveMinutes: 0,
    });

    // Мокаем таймлайн активности (пустой — ActivityChart покажет empty state)
    vi.mocked(userApiModule.apiGetActivityTimeline as Mock).mockResolvedValue(
      [],
    );

    // Мокаем свои тир-листы
    vi.mocked(userApiModule.apiGetMyTierLists as Mock).mockResolvedValue({
      data: [
        {
          id: "1",
          title: "Мой публичный",
          isPublic: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          booksCount: 5,
        },
        {
          id: "2",
          title: "Мой черновик",
          isPublic: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          booksCount: 3,
        },
      ],
      meta: {
        totalItems: 2,
        itemCount: 2,
        itemsPerPage: 100,
        totalPages: 1,
        currentPage: 1,
      },
    });

    // Мокаем свои книги
    vi.mocked(userApiModule.apiGetMyBooks as Mock).mockResolvedValue([
      {
        id: 1,
        title: "Книга 1",
        author: "Автор 1",
        coverImageUrl: "",
        description: null,
        genre: null,
        tags: [],
        tierListId: "1",
        tierListTitle: "Мой публичный",
        createdAt: new Date().toISOString(),
      },
      {
        id: 2,
        title: "Книга 2",
        author: "Автор 2",
        coverImageUrl: "",
        description: null,
        genre: null,
        tags: [],
        tierListId: "2",
        tierListTitle: "Мой черновик",
        createdAt: new Date().toISOString(),
      },
    ]);
  });

  it("должен рендериться с приветствием пользователя", () => {
    render(<DashboardPage />, { wrapper: createWrapper() });

    // Чип
    expect(screen.getByText("Панель управления")).toBeInTheDocument();
    // Имя пользователя в приветствии (текст разбит на h1 + span)
    expect(screen.getByText("Привет,")).toBeInTheDocument();
    expect(screen.getByText("testuser")).toBeInTheDocument();
    // Кнопки
    expect(screen.getByText("Создать тир-лист")).toBeInTheDocument();
    expect(screen.getByText("Смотреть тренды")).toBeInTheDocument();
  });

  it("должен открывать модалку создания при клике 'Создать тир-лист' в шапке", () => {
    render(<DashboardPage />, { wrapper: createWrapper() });

    fireEvent.click(screen.getByText("Создать тир-лист"));

    expect(screen.getByText("Создать новый тир-лист")).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalledWith("/templates");
  });

  it("открывает модалку переименования выбранного тир-листа", async () => {
    render(<DashboardPage />, { wrapper: createWrapper() });
    fireEvent.click(await screen.findByRole("button", { name: 'Переименовать "Мой публичный"' }));

    expect(await screen.findByRole("heading", { name: "Переименовать тир-лист" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Новое название тир-листа" })).toHaveValue("Мой публичный");
  });

  it("оставляет модалку переименования открытой до успешного ответа сервера", async () => {
    let resolveRename!: (value: Awaited<ReturnType<typeof tierListApiModule.updateTierListTitle>>) => void;
    vi.mocked(tierListApiModule.updateTierListTitle).mockReturnValue(
      new Promise((resolve) => { resolveRename = resolve; }),
    );

    render(<DashboardPage />, { wrapper: createWrapper() });
    fireEvent.click(await screen.findByRole("button", { name: 'Переименовать "Мой публичный"' }));
    fireEvent.change(screen.getByRole("textbox", { name: "Новое название тир-листа" }), {
      target: { value: "Новое имя" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    expect(await screen.findByRole("button", { name: "Сохранение..." })).toBeDisabled();
    expect(screen.getByRole("heading", { name: "Переименовать тир-лист" })).toBeInTheDocument();
    resolveRename({});
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Переименовать тир-лист" })).not.toBeInTheDocument());
    await waitFor(() => expect(userApiModule.apiGetMyTierLists).toHaveBeenCalledTimes(2));
  });

  it("сохраняет введённое название и оставляет модалку открытой при ошибке переименования", async () => {
    vi.mocked(tierListApiModule.updateTierListTitle).mockRejectedValueOnce(new Error("offline"));
    render(<DashboardPage />, { wrapper: createWrapper() });

    fireEvent.click(await screen.findByRole("button", { name: 'Переименовать "Мой публичный"' }));
    const titleInput = screen.getByRole("textbox", { name: "Новое название тир-листа" });
    fireEvent.change(titleInput, { target: { value: "Новое имя" } });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Сохранить" })).toBeEnabled());
    expect(screen.getByRole("heading", { name: "Переименовать тир-лист" })).toBeInTheDocument();
    expect(titleInput).toHaveValue("Новое имя");
  });

  it("оставляет модалку удаления открытой с индикатором до успешного ответа сервера", async () => {
    let resolveDelete!: (value: Awaited<ReturnType<typeof tierListApiModule.deleteTierList>>) => void;
    vi.mocked(tierListApiModule.deleteTierList).mockReturnValue(
      new Promise((resolve) => { resolveDelete = resolve; }),
    );

    render(<DashboardPage />, { wrapper: createWrapper() });
    fireEvent.click(await screen.findByRole("button", { name: 'Удалить "Мой публичный"' }));
    fireEvent.click(screen.getByRole("button", { name: "Удалить" }));

    expect(await screen.findByRole("button", { name: "Удаление..." })).toBeDisabled();
    expect(screen.getByRole("heading", { name: "Удалить тир-лист" })).toBeInTheDocument();
    resolveDelete({ message: "Tier list deleted successfully" });
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Удалить тир-лист" })).not.toBeInTheDocument());
    await waitFor(() => expect(userApiModule.apiGetMyTierLists).toHaveBeenCalledTimes(2));
  });

  it("открывает подтверждение удаления выбранного тир-листа", async () => {
    render(<DashboardPage />, { wrapper: createWrapper() });
    fireEvent.click(await screen.findByRole("button", { name: 'Удалить "Мой публичный"' }));

    expect(await screen.findByRole("heading", { name: "Удалить тир-лист" })).toBeInTheDocument();
    expect(screen.getAllByText("Мой публичный")).toHaveLength(2);
  });

  it("должен показывать CTA и открывать модалку при пустом списке тир-листов", async () => {
    vi.mocked(userApiModule.apiGetMyTierLists as Mock).mockResolvedValue({
      data: [],
      meta: {
        totalItems: 0,
        itemCount: 0,
        itemsPerPage: 100,
        totalPages: 0,
        currentPage: 1,
      },
    });

    render(<DashboardPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText("У вас ещё нет тир-листов")).toBeInTheDocument();
      expect(screen.getByText("Создать первый тир-лист")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Создать первый тир-лист"));

    expect(screen.getByText("Создать новый тир-лист")).toBeInTheDocument();
  });

  it("показывает ошибки загрузки списков, статистики и активности отдельно от пустых состояний", async () => {
    vi.mocked(userApiModule.apiGetMyTierLists as Mock).mockRejectedValue(new Error("lists offline"));
    vi.mocked(userApiModule.apiGetUserStats as Mock).mockRejectedValue(new Error("stats offline"));
    vi.mocked(userApiModule.apiGetActivityTimeline as Mock).mockRejectedValue(new Error("timeline offline"));

    render(<DashboardPage />, { wrapper: createWrapper() });

    expect(await screen.findByText("Ошибка загрузки тир-листов")).toBeInTheDocument();
    expect(userApiModule.apiGetUserStats).toHaveBeenCalled();
    expect(screen.queryByText("У вас ещё нет тир-листов")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/Не удалось загрузить статистику/)).toBeInTheDocument();
    }, { timeout: 4000 });
    expect(await screen.findByText(/Не удалось загрузить график активности/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /повторить|попробовать снова/i }).length).toBeGreaterThanOrEqual(3);
  });

  it("не выдаёт ошибку загрузки книг за пустой список и позволяет повторить", async () => {
    vi.mocked(userApiModule.apiGetMyBooks as Mock).mockRejectedValueOnce(new Error("books offline"));

    render(<DashboardPage />, { wrapper: createWrapper() });
    fireEvent.click(await screen.findByRole("button", { name: /книг в подборках/i }));

    expect(await screen.findByText("Не удалось загрузить книги из тир-листов.")).toBeInTheDocument();
    expect(screen.queryByText("Книги не найдены")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Попробовать снова" }));
    await waitFor(() => expect(userApiModule.apiGetMyBooks).toHaveBeenCalledTimes(2));
  });

  it("должен создавать тир-лист по названию и переходить в его редактор", async () => {
    vi.mocked(userApiModule.apiGetMyTierLists as Mock).mockResolvedValue({
      data: [],
      meta: {
        totalItems: 0,
        itemCount: 0,
        itemsPerPage: 100,
        totalPages: 0,
        currentPage: 1,
      },
    });
    vi.mocked(tierListApiModule.createTierList as Mock).mockResolvedValue({
      id: "1",
      title: "Мой рейтинг",
      year: null,
      isPublic: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      user: { id: 1, username: "testuser" },
      likesCount: 0,
      tiers: [],
      unrankedBooks: [],
    });

    render(<DashboardPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText("У вас ещё нет тир-листов")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Создать первый тир-лист"));

    fireEvent.change(screen.getByLabelText("Название тир-листа"), {
      target: { value: "Мой рейтинг" },
    });
    fireEvent.click(screen.getByText("Создать"));

    await waitFor(() => {
      expect(tierListApiModule.createTierList).toHaveBeenCalledWith(
        "Мой рейтинг",
      );
      expect(mockNavigate).toHaveBeenCalledWith("/tier-lists/1", { state: { justCreated: true } });
    });
  });

  it("должен переходить на страницу сообщества при клике 'Смотреть тренды'", () => {
    render(<DashboardPage />, { wrapper: createWrapper() });

    fireEvent.click(screen.getByText("Смотреть тренды"));

    expect(mockNavigate).toHaveBeenCalledWith("/community");
  });

  it("должен показывать 'Мои тир-листы' сразу при открытии дашборда выше секции 'Моя активность' без автоскролла", async () => {
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    });

    render(<DashboardPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText("Мои тир-листы")).toBeInTheDocument();
      expect(screen.getByText("Мой публичный")).toBeInTheDocument();
      expect(screen.getByText("Мой черновик")).toBeInTheDocument();
    });

    expect(scrollIntoView).not.toHaveBeenCalled();

    const tierListsHeading = screen.getByText("Мои тир-листы");
    const activityHeading = screen.getByText("Моя активность");
    expect(
      tierListsHeading.compareDocumentPosition(activityHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("должен прокручивать к раскрытой секции тир-листов и книг только после явного клика по плитке статистики", async () => {
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    });

    render(<DashboardPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText("Мои тир-листы")).toBeInTheDocument();
      expect(screen.getByText("Мой публичный")).toBeInTheDocument();
    });
    expect(scrollIntoView).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("Опубликовано"));
    await waitFor(() => {
      expect(screen.getByText("Опубликованные тир-листы")).toBeInTheDocument();
    });
    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "start",
    });

    fireEvent.click(screen.getByText("Книг в подборках"));
    await waitFor(() => {
      expect(screen.getByText("Все книги в подборках")).toBeInTheDocument();
    });
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
  });

  it("должен показывать только публичные при клике на 'Опубликовано'", async () => {
    render(<DashboardPage />, { wrapper: createWrapper() });

    fireEvent.click(screen.getByText("Опубликовано"));

    await waitFor(() => {
      expect(screen.getByText("Опубликованные тир-листы")).toBeInTheDocument();
      expect(screen.getByText("Мой публичный")).toBeInTheDocument();
      expect(screen.queryByText("Мой черновик")).not.toBeInTheDocument();
    });
  });

  it("должен показывать только черновики при клике на 'Черновики'", async () => {
    render(<DashboardPage />, { wrapper: createWrapper() });

    fireEvent.click(screen.getAllByText("Черновики")[0]);

    await waitFor(() => {
      expect(screen.getAllByText("Черновики").length).toBe(2); // label + section title
      expect(screen.queryByText("Мой публичный")).not.toBeInTheDocument();
      expect(screen.getByText("Мой черновик")).toBeInTheDocument();
    });
  });

  it("карточка 'Создано тир-листов' информационная и не скрывает список тир-листов при клике", async () => {
    render(<DashboardPage />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText("Мои тир-листы")).toBeInTheDocument();
      expect(screen.getByText("Мой публичный")).toBeInTheDocument();
    });

    const statButton = screen.getByText("Создано тир-листов").closest("button");
    expect(statButton).toBeDisabled();
    fireEvent.click(statButton!);

    expect(screen.getByText("Мои тир-листы")).toBeInTheDocument();
    expect(screen.getByText("Мой публичный")).toBeInTheDocument();
  });

  it("повторный клик по фильтру 'Опубликовано' или 'Книг в подборках' возвращает к полному списку тир-листов", async () => {
    render(<DashboardPage />, { wrapper: createWrapper() });

    fireEvent.click(screen.getByText("Опубликовано"));
    await waitFor(() => {
      expect(screen.getByText("Опубликованные тир-листы")).toBeInTheDocument();
      expect(screen.queryByText("Мой черновик")).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Опубликовано"));
    await waitFor(() => {
      expect(screen.getByText("Мои тир-листы")).toBeInTheDocument();
      expect(screen.getByText("Мой публичный")).toBeInTheDocument();
      expect(screen.getByText("Мой черновик")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Книг в подборках"));
    await waitFor(() => {
      expect(screen.getByText("Все книги в подборках")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Книг в подборках"));
    await waitFor(() => {
      expect(screen.getByText("Мои тир-листы")).toBeInTheDocument();
      expect(screen.getByText("Мой публичный")).toBeInTheDocument();
    });
  });

  it("должен показывать книги при клике на 'Книг в подборках'", async () => {
    render(<DashboardPage />, { wrapper: createWrapper() });

    fireEvent.click(screen.getByText("Книг в подборках"));

    await waitFor(() => {
      expect(screen.getByText("Все книги в подборках")).toBeInTheDocument();
      expect(screen.getByText("Книга 1")).toBeInTheDocument();
      expect(screen.getByText("Книга 2")).toBeInTheDocument();
    });
  });

  it("должен показывать сообщение при пустом списке книг", async () => {
    vi.mocked(userApiModule.apiGetMyBooks as Mock).mockResolvedValue([]);

    render(<DashboardPage />, { wrapper: createWrapper() });

    fireEvent.click(screen.getByText("Книг в подборках"));

    await waitFor(() => {
      expect(screen.getByText("Книги не найдены")).toBeInTheDocument();
    });
  });

  it("должен скрывать книги при клике 'Скрыть все' в секции книг", async () => {
    render(<DashboardPage />, { wrapper: createWrapper() });

    fireEvent.click(screen.getByText("Книг в подборках"));
    await waitFor(() => {
      expect(screen.getByText("Книга 1")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Скрыть все"));
    expect(screen.queryByText("Книга 1")).not.toBeInTheDocument();
    expect(screen.getByText("Развернуть")).toBeInTheDocument();
  });

  it("должен показывать книги обратно при клике 'Развернуть'", async () => {
    render(<DashboardPage />, { wrapper: createWrapper() });

    fireEvent.click(screen.getByText("Книг в подборках"));
    await waitFor(() => {
      expect(screen.getByText("Книга 1")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Скрыть все"));
    expect(screen.queryByText("Книга 1")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Развернуть"));
    expect(screen.getByText("Книга 1")).toBeInTheDocument();
  });

  it("должен сбрасывать showBooks при закрытии и открытии секции книг", async () => {
    render(<DashboardPage />, { wrapper: createWrapper() });

    // Открываем книги, скрываем
    fireEvent.click(screen.getByText("Книг в подборках"));
    await waitFor(() => {
      expect(screen.getByText("Книга 1")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText("Скрыть все"));
    expect(screen.queryByText("Книга 1")).not.toBeInTheDocument();

    // Закрываем секцию книг (повторный клик возвращает к списку тир-листов)
    fireEvent.click(screen.getByText("Книг в подборках"));
    await waitFor(() => {
      expect(
        screen.queryByText("Все книги в подборках"),
      ).not.toBeInTheDocument();
    });

    // Открываем снова — книги должны быть развёрнуты
    fireEvent.click(screen.getByText("Книг в подборках"));
    await waitFor(() => {
      expect(screen.getByText("Книга 1")).toBeInTheDocument();
      expect(screen.getByText("Скрыть все")).toBeInTheDocument();
    });
  });
});

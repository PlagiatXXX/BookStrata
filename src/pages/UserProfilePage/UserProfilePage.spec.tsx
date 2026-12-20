/// <reference types="vitest/globals" />

import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import UserProfilePage from "./UserProfilePage"
import { ApiRequestError } from "@/lib/api-client"

const m = vi.hoisted(() => ({
  seoHead: vi.fn(),
  apiGetPublicUser: vi.fn(),
  apiGetUserTierLists: vi.fn(),
  apiGetTasteMatch: vi.fn(),
  useAuth: vi.fn(),
  useUser: vi.fn(),
  useAchievements: vi.fn(),
  useUserAchievements: vi.fn(),
  useMyReadingDna: vi.fn(),
  useGenrePreferences: vi.fn(),
  fetchTierList: vi.fn(),
}))

vi.mock("@/lib/userApi", () => ({
  apiGetPublicUser: m.apiGetPublicUser,
  apiGetUserTierLists: m.apiGetUserTierLists,
  apiGetTasteMatch: m.apiGetTasteMatch,
}))

vi.mock("@/lib/tierListApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/tierListApi")>()),
  fetchTierList: m.fetchTierList,
}))

vi.mock("@/hooks/useAuthContext", () => ({ useAuth: m.useAuth }))
vi.mock("@/hooks/useUser", () => ({ useUser: m.useUser }))
vi.mock("@/hooks/useAchievements", () => ({ useAchievements: m.useAchievements }))
vi.mock("@/hooks/useUserAchievements", () => ({ useUserAchievements: m.useUserAchievements }))
vi.mock("@/hooks/useMyReadingDna", () => ({ useMyReadingDna: m.useMyReadingDna }))
vi.mock("@/hooks/useGenrePreferences", () => ({
  useGenrePreferences: m.useGenrePreferences,
  MAX_GENRE_PREFERENCES: 9,
}))

vi.mock("@/components/SEO/SEOHead", () => ({
  SEOHead: (props: Record<string, unknown>) => {
    m.seoHead(props)
    return null
  },
}))

vi.mock("@/layouts/DashboardLayout/DashboardLayout", () => ({
  DashboardLayout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dashboard-layout">{children}</div>
  ),
}))

// Тяжёлые листовые компоненты проверены отдельными спеками — здесь заглушки.
vi.mock("@/pages/UserProfilePage/components/ProfileSettings", () => ({
  ProfileSettings: () => <div data-testid="profile-settings">Настройки профиля</div>,
}))
vi.mock("@/pages/UserProfilePage/components/ProfileModeration", () => ({
  ProfileModeration: () => (
    <div data-testid="profile-moderation">Панель модерации</div>
  ),
}))

const OWNER_ID = 2

const mockPublicUser = {
  id: OWNER_ID,
  username: "fedor",
  avatarUrl: "https://example.com/avatar.jpg",
  bio: "Люблю книги про робототехнику",
  socialLinks: [{ platform: "telegram", url: "https://t.me/fedor_books" }],
  isDonor: true,
  xp: 290,
  title: "Страничный глотатель",
  icon: "📄",
  role: "admin",
  createdAt: "2024-01-01T00:00:00.000Z",
  badges: [],
  genrePreferences: [],
  dna: null,
  stats: {
    tierListsCount: 9,
    publishedCount: 2,
    likesCount: 3,
    totalBooks: 18,
    lastActivity: "2024-06-01T00:00:00.000Z",
  },
}

const mockOwnerUser = {
  id: OWNER_ID,
  email: "fedor@example.com",
  username: "fedor",
  avatarUrl: "https://example.com/avatar.jpg",
  bio: "Люблю книги про робототехнику",
  socialLinks: [{ platform: "telegram", url: "https://t.me/fedor_books" }],
  role: "user",
  isDonor: false,
  createdAt: "2024-01-01T00:00:00.000Z",
  badges: [],
}

const mockOwnerStats = {
  tierListsCount: 9,
  publishedCount: 2,
  templatesCount: 4,
  likesCount: 3,
  likesTodayCount: 0,
  totalBooks: 18,
  lastActivity: null,
  totalActiveMinutes: 0,
}

// Публичные по умолчанию: приватный бейдж проверяется отдельным тестом
const mockTierLists = [
  {
    id: "tl-1",
    title: "Top Sci-Fi Books",
    isPublic: true,
    likesCount: 3,
    booksCount: 2,
    updatedAt: "2024-06-01T00:00:00.000Z",
    user: { username: "fedor", avatarUrl: null },
  },
]

const mockTasteMatch = {
  matchPercent: 25,
  commonBooks: 1,
  totalBooks: 3,
}

function setViewer(userId: number | null, role = "user") {
  m.useAuth.mockReturnValue({
    user: userId === null ? null : { userId, username: "currentuser", role },
    isAuthenticated: userId !== null,
  })
}

function renderWithRoute(routeId: string, search = "") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/users/${routeId}${search}`]}>
        <Routes>
          <Route path="/users/:id" element={<UserProfilePage />} />
          <Route path="/templates" element={<div>СТРАНИЦА ШАБЛОНОВ</div>} />
          <Route path="/tier-lists/:id" element={<div>СТРАНИЦА ТИР-ЛИСТА</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe("UserProfilePage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setViewer(OWNER_ID)
    m.useUser.mockReturnValue({
      user: mockOwnerUser,
      stats: mockOwnerStats,
      isLoading: false,
      updateProfile: vi.fn(),
      uploadAvatar: vi.fn(),
      refreshUser: vi.fn(),
    })
    m.useAchievements.mockReturnValue({
      achievements: [],
      status: { xp: 290, title: "Страничный глотатель", icon: "📄" },
      isLoading: false,
    })
    m.useUserAchievements.mockReturnValue({ data: [], isLoading: false })
    m.useMyReadingDna.mockReturnValue({ dna: null, isLoading: false })
    m.useGenrePreferences.mockReturnValue({ data: [] })
    m.apiGetPublicUser.mockResolvedValue(mockPublicUser)
    m.apiGetUserTierLists.mockResolvedValue({
      data: mockTierLists,
      meta: { totalItems: 1, itemCount: 1, itemsPerPage: 10, totalPages: 1, currentPage: 1 },
    })
    m.apiGetTasteMatch.mockResolvedValue(mockTasteMatch)
    m.fetchTierList.mockResolvedValue({ tiers: [], unrankedBooks: [] })
  })

  /* ── Режим владельца ── */

  it("владелец видит табы с «Настройками», камеру и «Как видят другие»", async () => {
    renderWithRoute(String(OWNER_ID))

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Сменить аватар" })).toBeDefined()
    })
    expect(screen.getByRole("tab", { name: "Обзор" })).toBeDefined()
    expect(screen.getByRole("tab", { name: "Тир-листы" })).toBeDefined()
    expect(screen.getByRole("tab", { name: "Достижения" })).toBeDefined()
    expect(screen.getByRole("tab", { name: "Настройки" })).toBeDefined()
    expect(screen.getByRole("button", { name: /Как видят другие/ })).toBeDefined()
    expect(screen.getByRole("button", { name: /Редактировать профиль/ })).toBeDefined()
    // Публичный профиль грузится и владельцу — ради карточки полки
    expect(m.apiGetPublicUser).toHaveBeenCalledWith("2")
    expect(m.apiGetTasteMatch).not.toHaveBeenCalled()
  })

  it("«Редактировать профиль» открывает настройки и прокручивает к ним", async () => {
    const scrollIntoView = vi.fn()
    const originalScroll = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = scrollIntoView
    try {
      renderWithRoute(String(OWNER_ID))

      await waitFor(() => {
        expect(
          screen.getByRole("button", { name: /Редактировать профиль/ }),
        ).toBeDefined()
      })
      fireEvent.click(screen.getByRole("button", { name: /Редактировать профиль/ }))

      await waitFor(() => {
        expect(screen.getByRole("tab", { name: "Настройки" }).getAttribute("aria-selected")).toBe("true")
        expect(screen.getByTestId("profile-settings")).toBeDefined()
      })
      await waitFor(() => {
        expect(scrollIntoView).toHaveBeenCalledTimes(1)
      })
    } finally {
      Element.prototype.scrollIntoView = originalScroll
    }
  })

  it("переключает таб на «Настройки» по кнопке «+ Соцсеть»", async () => {
    renderWithRoute(String(OWNER_ID))

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /\+ Соцсеть/ })).toBeDefined()
    })
    fireEvent.click(screen.getByRole("button", { name: /\+ Соцсеть/ }))

    await waitFor(() => {
      expect(screen.getByTestId("profile-settings")).toBeDefined()
      expect(screen.getByRole("tab", { name: "Настройки" }).getAttribute("aria-selected")).toBe("true")
    })
  })

  /* ── Режим посетителя ── */

  it("посетитель не видит настройки и управление, но сохраняет Header, хлебные крошки и «Назад»", async () => {
    setViewer(99)
    renderWithRoute(String(OWNER_ID))

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "fedor" })).toBeDefined()
    })
    expect(screen.queryByRole("tab", { name: "Настройки" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Сменить аватар" })).toBeNull()
    expect(screen.queryByRole("button", { name: /Как видят другие/ })).toBeNull()
    expect(screen.queryByRole("button", { name: /Редактировать профиль/ })).toBeNull()
    expect(screen.queryByRole("button", { name: /Управление/ })).toBeNull()
    expect(screen.queryByTestId("profile-moderation")).toBeNull()
    // Навигация сохранена как есть.
    expect(screen.getByTestId("dashboard-layout")).toBeDefined() // Header внутри layout
    expect(screen.getByRole("navigation", { name: "Хлебные крошки" })).toBeDefined()
    expect(screen.getByRole("button", { name: /Назад/ })).toBeDefined()
  })

  it("staff-посетитель видит «Управление» и раскрывает панель модерации", async () => {
    setViewer(99, "admin")
    renderWithRoute(String(OWNER_ID))

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Управление/ })).toBeDefined()
    })
    expect(screen.queryByTestId("profile-moderation")).toBeNull()

    fireEvent.click(screen.getByRole("button", { name: /Управление/ }))

    await waitFor(() => {
      expect(screen.getByTestId("profile-moderation")).toBeDefined()
    })

    fireEvent.click(screen.getByRole("button", { name: /Управление/ }))
    await waitFor(() => {
      expect(screen.queryByTestId("profile-moderation")).toBeNull()
    })
  })

  /* ── Предпросмотр ── */

  it("?preview=1 у владельца скрывает настройки и управление, навигация остаётся", async () => {
    renderWithRoute(String(OWNER_ID), "?preview=1")

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "fedor" })).toBeDefined()
    })
    expect(screen.queryByRole("tab", { name: "Настройки" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Сменить аватар" })).toBeNull()
    expect(screen.queryByRole("button", { name: /Как видят другие/ })).toBeNull()
    expect(screen.queryByRole("button", { name: /Редактировать профиль/ })).toBeNull()
    expect(screen.queryByRole("button", { name: /\+ Соцсеть/ })).toBeNull()
    expect(screen.getByTestId("dashboard-layout")).toBeDefined()
    expect(screen.getByRole("navigation", { name: "Хлебные крошки" })).toBeDefined()
    expect(screen.getByRole("button", { name: /Назад/ })).toBeDefined()
    expect(m.apiGetTasteMatch).not.toHaveBeenCalled()
  })

  /* ── SEO ── */

  it("SEOHead получает noindex", async () => {
    renderWithRoute(String(OWNER_ID))

    await waitFor(() => {
      expect(m.seoHead).toHaveBeenCalled()
    })
    expect(m.seoHead).toHaveBeenCalledWith(
      expect.objectContaining({ noindex: true, type: "profile" }),
    )
  })

  /* ── Совпадение вкусов ── */

  it("показывает недавние S-ранги: настоящее название тир-листа и книгу", async () => {
    m.fetchTierList.mockResolvedValue({
      id: "tl-1",
      title: "Top Sci-Fi Books",
      tiers: [
        {
          id: 1,
          title: "A",
          color: "#f59e0b",
          rank: 1,
          items: [],
        },
        {
          id: 2,
          title: "S",
          color: "#ef4444",
          rank: 0,
          items: [
            {
              rank: 0,
              book: { title: "Дюна", author: "Фрэнк Герберт", coverImageUrl: "" },
            },
          ],
        },
      ],
      unrankedBooks: [],
    })
    setViewer(99)
    renderWithRoute(String(OWNER_ID))

    await waitFor(() => {
      expect(screen.getByText(/Дюна/)).toBeDefined()
    })
    const picksRegion = screen.getByRole("region", {
      name: "Недавние оценки S-ранга",
    })
    expect(within(picksRegion).getByText("Top Sci-Fi Books")).toBeDefined()
    expect(within(picksRegion).getByText("ЛУЧШИЕ ОЦЕНКИ")).toBeDefined()
  })

  it("посетитель видит заглушку «Подписаться» с бейджем «Скоро»", async () => {
    setViewer(99)
    renderWithRoute(String(OWNER_ID))

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "fedor" })).toBeDefined()
    })
    const subscribe = screen.getByRole("button", { name: /Подписаться/ })
    expect(subscribe).toBeDisabled()
    expect(subscribe).toHaveTextContent("Скоро")
  })

  it("«Показать все» в достижениях чужого профиля открывает вкладку и прокручивает к ней", async () => {
    const scrollIntoView = vi.fn()
    const originalScroll = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = scrollIntoView
    try {
      m.useUserAchievements.mockReturnValue({
        data: Array.from({ length: 4 }, (_, i) => ({
          id: `a${i}`,
          title: `Достижение ${i}`,
          description: "Описание",
          iconUrl: null,
          xpValue: 10,
          earnedAt: "2025-01-01T00:00:00.000Z",
        })),
        isLoading: false,
      })
      setViewer(99)
      renderWithRoute(String(OWNER_ID))

      await waitFor(() => {
        expect(screen.getByRole("button", { name: "Показать все" })).toBeDefined()
      })
      fireEvent.click(screen.getByRole("button", { name: "Показать все" }))

      await waitFor(() => {
        expect(
          screen.getByRole("tab", { name: "Достижения" }).getAttribute("aria-selected"),
        ).toBe("true")
      })
      await waitFor(() => {
        expect(scrollIntoView).toHaveBeenCalled()
      })
    } finally {
      Element.prototype.scrollIntoView = originalScroll
    }
  })

  it("показывает совпадение вкусов авторизованному посетителю", async () => {
    setViewer(99)
    renderWithRoute(String(OWNER_ID))

    await waitFor(() => {
      expect(screen.getByText(/Совпадение вкусов/)).toBeDefined()
    })
    expect(m.apiGetTasteMatch).toHaveBeenCalledWith(String(OWNER_ID))
    expect(screen.getByText("25%")).toBeDefined()
  })

  it("раскрывает список совпавших книг по клику на баннер", async () => {
    setViewer(99)
    m.apiGetTasteMatch.mockResolvedValue({
      matchPercent: 50,
      commonBooks: 2,
      totalBooks: 4,
      matches: [
        {
          book: { title: "Дюна", author: "Фрэнк Герберт", coverImageUrl: "https://example.com/dune.jpg" },
          tierInProfile: "S",
          tierInProfileRank: 0,
          tierInMine: "A",
          tierInMineRank: 1,
        },
      ],
    })
    renderWithRoute(String(OWNER_ID))

    await waitFor(() => {
      expect(screen.getByText(/Совпадение вкусов/)).toBeDefined()
    })

    const toggleButton = screen.getByRole("button", { name: /Совпадение вкусов/ })
    expect(toggleButton.getAttribute("aria-expanded")).toBe("false")
    fireEvent.click(toggleButton)

    await waitFor(() => {
      expect(toggleButton.getAttribute("aria-expanded")).toBe("true")
      expect(screen.getByText(/А где поставили/)).toBeDefined()
      expect(screen.getByText(/Дюна \(Фрэнк Герберт\)/)).toBeDefined()
    })
  })

  it("гость не запрашивает tasteMatch", async () => {
    setViewer(null)
    renderWithRoute(String(OWNER_ID))

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "fedor" })).toBeDefined()
    })
    expect(m.apiGetTasteMatch).not.toHaveBeenCalled()
    expect(screen.queryByText(/Совпадение вкусов/)).toBeNull()
  })

  /* ── Ошибки и пустые состояния ── */

  it("ответ 404 отображается как отсутствие пользователя", async () => {
    setViewer(99)
    m.apiGetPublicUser.mockRejectedValue(new ApiRequestError("NOT_FOUND", "Пользователь не найден", 404))
    renderWithRoute(String(OWNER_ID))

    await waitFor(() => {
      expect(screen.getByText("Пользователь не найден")).toBeDefined()
    })
    expect(screen.getByRole("button", { name: /Назад/ })).toBeDefined()
  })

  it("не маскирует временный сбой сети под 404 и позволяет повторить загрузку", async () => {
    setViewer(99)
    m.apiGetPublicUser
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(mockPublicUser)
    renderWithRoute(String(OWNER_ID))

    const retryButton = await screen.findByRole("button", { name: /Попробовать снова/ })
    expect(screen.getByText("Не удалось загрузить профиль")).toBeDefined()
    fireEvent.click(retryButton)
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "fedor" })).toBeDefined()
    })
  })

  it("показывается сообщение, если нет публичных тир-листов", async () => {
    m.apiGetUserTierLists.mockResolvedValue({
      data: [],
      meta: { totalItems: 0, itemCount: 0, itemsPerPage: 10, totalPages: 0, currentPage: 1 },
    })
    renderWithRoute(String(OWNER_ID))

    await waitFor(() => {
      expect(screen.getByText("Пока нет публичных тир-листов")).toBeDefined()
    })
  })

  it("показывает пометку «Приватный» для приватного тир-листа", async () => {
    m.apiGetUserTierLists.mockResolvedValue({
      data: [
        {
          id: "tl-private",
          title: "Секретный список",
          createdAt: "2024-06-01T00:00:00.000Z",
          updatedAt: "2024-06-01T00:00:00.000Z",
          isPublic: false,
          likesCount: 0,
          booksCount: 0,
          user: { username: "fedor", avatarUrl: null },
        },
      ],
      meta: { totalItems: 1, itemCount: 1, itemsPerPage: 10, totalPages: 1, currentPage: 1 },
    })
    renderWithRoute(String(OWNER_ID))

    await waitFor(() => {
      expect(screen.getByText("Приватный")).toBeDefined()
    })
  })

  /* ── Карточка полки ── */

  const privateShelf = {
    isPublic: false,
    total: 12,
    read: 7,
    reading: 2,
    wantToRead: 3,
  };

  it("гость видит приватную полку как неактивную карточку без счётчиков", async () => {
    setViewer(null)
    m.apiGetPublicUser.mockResolvedValue({ ...mockPublicUser, shelf: privateShelf })
    renderWithRoute(String(OWNER_ID))

    await waitFor(() => {
      expect(screen.getByText("Полка закрыта владельцем")).toBeDefined()
    })
    expect(screen.getByTestId("private-badge")).toBeDefined()
    expect(screen.queryByRole("link", { name: /Книжная полка/ })).toBeNull()
    expect(screen.queryByRole("link", { name: /Смотреть полку/ })).toBeNull()
    expect(screen.queryByText(/12 книг/)).toBeNull()
  })

  it("staff-посетитель открывает приватную полку по ссылке", async () => {
    setViewer(99, "admin")
    m.apiGetPublicUser.mockResolvedValue({ ...mockPublicUser, shelf: privateShelf })
    renderWithRoute(String(OWNER_ID))

    const link = await screen.findByRole("link", { name: /Книжная полка/ })
    expect(link.getAttribute("href")).toBe("/users/fedor/shelf")
    expect(screen.getByTestId("private-badge")).toBeDefined()
    expect(screen.queryByText(/12 книг/)).toBeNull()
  })

  it("владелец видит «Ваша полка закрыта» со ссылкой на настройки полки", async () => {
    m.apiGetPublicUser.mockResolvedValue({ ...mockPublicUser, shelf: privateShelf })
    renderWithRoute(String(OWNER_ID))

    const link = await screen.findByRole("link", { name: /Ваша полка закрыта/ })
    expect(link.getAttribute("href")).toBe("/shelf")
  })

  it("публичная полка доступна всем как ссылка со счётчиками", async () => {
    setViewer(null)
    m.apiGetPublicUser.mockResolvedValue({
      ...mockPublicUser,
      shelf: { ...privateShelf, isPublic: true },
    })
    renderWithRoute(String(OWNER_ID))

    const link = await screen.findByRole("link", { name: /Книжная полка/ })
    expect(link.getAttribute("href")).toBe("/users/fedor/shelf")
    expect(screen.getByText(/12 книг/)).toBeDefined()
  })

  /* ── Взаимодействие ── */

  it("переходит на вкладку «Тир-листы» по клику на карточку статистики", async () => {
    renderWithRoute(String(OWNER_ID))

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Тир-листов/ })).toBeDefined()
    })
    fireEvent.click(screen.getByRole("button", { name: /Тир-листов/ }))

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "Тир-листы" }).getAttribute("aria-selected")).toBe("true")
      expect(screen.getByText("Top Sci-Fi Books")).toBeDefined()
    })
  })

  it("ведёт на страницу тир-листа по клику на карточку", async () => {
    setViewer(99)
    renderWithRoute(String(OWNER_ID))

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Top Sci-Fi Books/ })).toBeDefined()
    })
    fireEvent.click(screen.getByRole("button", { name: /Top Sci-Fi Books/ }))

    await waitFor(() => {
      expect(screen.getByText("СТРАНИЦА ТИР-ЛИСТА")).toBeDefined()
    })
  })
})

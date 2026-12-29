// src/pages/AdminBooksPage/AdminBooksPage.test.tsx
// Админка каталога (Фаза 7): рендер таблицы с фильтрами, топ по
// просмотрам, открытие модалки редактирования, модалка комментариев,
// пагинация.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router-dom";
import { draftFixture } from "./editorial/fixtures.test-utils";
import AdminBooksPage from "./AdminBooksPage";
import * as adminBooksApi from "@/lib/adminBooksApi";
import type { AdminBookListItem } from "@/lib/adminBooksApi";

// «Тяжёлые» общие компоненты — не относятся к админке книг
vi.mock("@/ui/Header", () => ({ Header: () => null }));
vi.mock("@/ui/Footer", () => ({ Footer: () => null }));
vi.mock("@/ui/MobileBottomNav", () => ({ MobileBottomNav: () => null }));
vi.mock("@/hooks/useAuthContext", () => ({ useAuth: () => ({ user: { userId: 1, role: "admin" } }) }));
vi.mock('@/lib/minjustApi', () => ({
  getRegistrySummary: vi.fn().mockResolvedValue({ history: [], pendingHigh: 1, flaggedBookIds: [10] }),
}));

vi.mock("@/lib/adminBooksApi", () => ({
  listAdminBooks: vi.fn(),
  setBookEditorMode: vi.fn(),
  getAdminBook: vi.fn(),
  getEditorialDraft: vi.fn(),
  createAdminBook: vi.fn(),
  uploadBookCover: vi.fn(),
  updateAdminBook: vi.fn(),
  publishAdminBook: vi.fn(),
  unpublishAdminBook: vi.fn(),
  enrichAdminBook: vi.fn(),
  mergeAdminBooks: vi.fn(),
  listAdminComments: vi.fn(),
  updateAdminComment: vi.fn(),
  deleteAdminComment: vi.fn(),
  listAdminUniverseSlugs: vi.fn().mockResolvedValue({ items: [] }),
}));

const sileoMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sileo", () => ({ sileo: sileoMock }));

const bookRow: AdminBookListItem = {
  id: 10,
  title: "Анна Каренина",
  author: "Лев Толстой",
  slug: "anna-karenina-lev-tolstoj",
  status: "published",
  genre: "Роман",
  tags: ["классика"],
  coverImageUrl: "/cover.jpg",
  rating: 9.1,
  likesCount: 5,
  views: 42,
  publishedAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-02T00:00:00Z",
  mergedIntoId: null,
  source: "local",
  externalId: null,
  ownerUsername: null,
  tierListNames: [],
  _count: { comments: 2, placements: 0, statuses: 0 },
  isTrending: false,
};

const bookDetail = {
  ...bookRow,
  authorId: 1,
  description: "Роман о любви и обществе.",
  publishedYear: 1877,
  pageCount: null,
  isbn: null,
  contextChain: null,
  readingGuide: null,
  readingProfile: null,
  createdAt: "2025-01-01T00:00:00Z",
  authorRel: { name: "Лев Толстой" },
  slugHistory: [],
};

function renderWithEditor(url = '/') {
  const router = createMemoryRouter([{ path: '/', element: <AdminBooksPage /> }], {initialEntries:[url]});
  render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>);
  return router;
}

it.each(['Редактировать', 'Добавить книгу'])("при включении редактора сразу открывает рабочее место: %s", async action => {
  vi.clearAllMocks();
  vi.mocked(adminBooksApi.listAdminBooks).mockResolvedValue({ items: [bookRow], total: 1, editorialEnabled: true, editorialLocked: false });
  vi.mocked(adminBooksApi.createAdminBook).mockResolvedValue(bookDetail);
  vi.mocked(adminBooksApi.getEditorialDraft).mockResolvedValue(draftFixture());
  const router = renderWithEditor();
  const user = userEvent.setup();
  await screen.findByText(bookRow.title);
  expect(screen.getByRole('checkbox', { name: 'Новый редактор книг' })).toBeChecked();
  await user.click(await screen.findByRole("button", { name: action }));
  expect(await screen.findByRole("heading", { name: "Паспорт книги" })).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(adminBooksApi.getAdminBook).not.toHaveBeenCalled();
  expect(adminBooksApi.getEditorialDraft).toHaveBeenCalledWith(10);
  expect(router.state.location.search).toBe("?editorial=10");
  await user.click(screen.getByRole("button", { name: "К каталогу" }));
  expect(await screen.findByText("Каталог книг")).toBeInTheDocument();
  expect(await screen.findByRole('checkbox', { name: 'Новый редактор книг' })).toBeChecked();
});

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AdminBooksPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const mockedList = vi.mocked(adminBooksApi.listAdminBooks);
const mockedDetail = vi.mocked(adminBooksApi.getAdminBook);
const mockedComments = vi.mocked(adminBooksApi.listAdminComments);
const mockedPublish = vi.mocked(adminBooksApi.publishAdminBook);
const mockedMerge = vi.mocked(adminBooksApi.mergeAdminBooks);
const mockedEnrich = vi.mocked(adminBooksApi.enrichAdminBook);
const mockedUpdate = vi.mocked(adminBooksApi.updateAdminBook);

describe("AdminBooksPage (Фаза 7)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedList.mockResolvedValue({ items: [bookRow], total: 1 });
    mockedDetail.mockResolvedValue(bookDetail);
    mockedComments.mockResolvedValue({ items: [], total: 0 });
    mockedPublish.mockResolvedValue({ book: bookDetail, affectedTierListIds: [] } as never);
    mockedMerge.mockResolvedValue({ ...bookRow } as never);
    mockedEnrich.mockResolvedValue({ updated: ["title"] });
    mockedUpdate.mockResolvedValue(bookDetail);
  });

  it('показывает метку реестра только у отмеченных книг', async () => {
    mockedList.mockResolvedValue({items:[bookRow,{...bookRow,id:11,title:'Другая книга'}],total:2});
    renderPage();
    expect(await screen.findByText('Реестр Минюста')).toBeVisible();
    expect(screen.getByText('Реестр Минюста').closest('tr')).toHaveTextContent(bookRow.title);
  });

  it.each([true, false])('открывает книгу вне текущей страницы по ID, новый редактор: %s', async enabled => {
    mockedList.mockResolvedValue({items:[],total:0,editorialEnabled:enabled});
    vi.mocked(adminBooksApi.getEditorialDraft).mockResolvedValue(draftFixture());
    const router = renderWithEditor('/?bookId=10');
    if (enabled) {
      expect(await screen.findByRole('heading', { name:'Паспорт книги' })).toBeVisible();
      expect(router.state.location.search).toBe('?editorial=10');
      expect(mockedDetail).not.toHaveBeenCalled();
    } else {
      expect(await screen.findByDisplayValue('1877')).toBeVisible();
      expect(mockedDetail).toHaveBeenCalledWith(10);
      expect(router.state.location.search).toBe('');
    }
  });

  it('не предлагает прямую правку защищённой книги по ссылке', async () => {
    mockedDetail.mockResolvedValue({...bookDetail,editorialProtected:true});
    renderWithEditor('/?bookId=10');
    expect(await screen.findByRole('alert')).toHaveTextContent('Только чтение');
    expect(screen.queryByDisplayValue('1877')).toBeNull();
  });

  describe('общий режим редактора', () => {
    const label = { name: 'Новый редактор книг' };
    const mode = vi.mocked(adminBooksApi.setBookEditorMode);
    const catalog = { items: [{ ...bookRow, editorialProtected: true }], total: 1, editorialLocked: false };

    it('во время сохранения блокирует повторный клик, после подтверждения открывает новый редактор', async () => {
      const user = userEvent.setup();
      mockedList.mockResolvedValueOnce({ ...catalog, editorialEnabled: false })
        .mockResolvedValue({ ...catalog, editorialEnabled: true });
      let finish!: () => void;
      mode.mockImplementationOnce(() => new Promise(resolve => {
        finish = () => resolve({ editorialEnabled: true, editorialLocked: false });
      }));
      vi.mocked(adminBooksApi.getEditorialDraft).mockResolvedValue(draftFixture());
      renderWithEditor();
      const checkbox = await screen.findByRole('checkbox', label);
      expect(checkbox).not.toBeChecked();
      expect(checkbox).toHaveAccessibleDescription(/для всех администраторов/i);
      await user.click(checkbox);
      await waitFor(() => expect(checkbox).toBeDisabled());
      expect(checkbox).not.toBeChecked();
      expect(screen.getByRole('button', { name: 'Добавить книгу' })).toBeDisabled();
      expect(mode).toHaveBeenCalledWith(true);
      finish();
      await waitFor(() => expect(checkbox).toBeEnabled());
      expect(checkbox).toBeChecked();
      await user.click(screen.getByRole('button', { name: 'Редактировать' }));
      expect(await screen.findByRole('heading', { name: 'Паспорт книги' })).toBeInTheDocument();
    });

    it('даёт отменить отключение и после подтверждения защищает книги с редакциями', async () => {
      const user = userEvent.setup();
      mockedList.mockResolvedValueOnce({ ...catalog, editorialEnabled: true })
        .mockResolvedValue({ ...catalog, editorialEnabled: false });
      mode.mockResolvedValueOnce({ editorialEnabled: false, editorialLocked: false });
      const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
      vi.stubGlobal('confirm', confirm);
      try {
        renderPage();
        const checkbox = await screen.findByRole('checkbox', label);
        await user.click(checkbox);
        expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/проверк[аиу] №7/));
        expect(mode).not.toHaveBeenCalled();
        expect(checkbox).toBeChecked();
        await user.click(checkbox);
        await screen.findByText(/Только чтение/);
        expect(mode).toHaveBeenCalledWith(false);
        expect(checkbox).not.toBeChecked();
        expect(screen.getByRole('button', { name: 'Редактировать' })).toBeDisabled();
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('при ошибке не показывает успешное включение и сверяет режим с каталогом', async () => {
      mockedList.mockResolvedValue({ ...catalog, editorialEnabled: false });
      mode.mockRejectedValueOnce(new Error('Не удалось сохранить'));
      const user = userEvent.setup();
      renderPage();
      const checkbox = await screen.findByRole('checkbox', label);
      await user.click(checkbox);
      await waitFor(() => expect(sileoMock.error).toHaveBeenCalled());
      expect(mockedList).toHaveBeenCalledTimes(2);
      expect(checkbox).not.toBeChecked();
      expect(checkbox).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Редактировать' })).toBeDisabled();
    });

    it('при ошибке загрузки каталога позволяет повторить запрос и получить состояние редактора', async () => {
      const user = userEvent.setup();
      mockedList.mockRejectedValueOnce(new Error('Сервис недоступен'))
        .mockResolvedValue({ ...catalog, editorialEnabled: true });
      renderPage();
      expect(await screen.findByRole('alert')).toHaveTextContent(/не удалось загрузить каталог/i);
      expect(screen.queryByText('Ничего не найдено')).toBeNull();
      expect(screen.queryByRole('checkbox', label)).toBeNull();
      await user.click(screen.getByRole('button', { name: 'Повторить' }));
      expect(await screen.findByRole('checkbox', label)).toBeChecked();
      expect(screen.getByText(bookRow.title)).toBeInTheDocument();
    });

    it('объясняет, почему режим нельзя изменить при явной настройке сервера', async () => {
      mockedList.mockResolvedValue({ ...catalog, editorialEnabled: false, editorialLocked: true });
      renderPage();
      const checkbox = await screen.findByRole('checkbox', label);
      expect(checkbox).toBeDisabled();
      expect(checkbox).toHaveAccessibleDescription(/на сервере/i);
    });
  });

  it("рендерит таблицу книг с просмотрами", async () => {
    renderPage();

    expect(await screen.findByText("Анна Каренина")).toBeInTheDocument();
    expect(screen.getByText(/Лев Толстой/)).toBeInTheDocument();
    // Просмотры из AnalyticsEvent — колонка в общей таблице
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Новый редактор книг' })).toBeNull();
    expect(mockedList).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 50 }),
    );
  });

  it("фильтр по статусу передаётся в API", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Анна Каренина");

    await user.selectOptions(screen.getByLabelText("Фильтр по статусу"), "draft");
    await waitFor(() => {
      expect(mockedList).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: "draft" }),
      );
    });
  });

  it("фильтр по происхождению передаётся в API", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Анна Каренина");

    await user.selectOptions(screen.getByLabelText("Фильтр по происхождению"), "tier-list");
    await waitFor(() => {
      expect(mockedList).toHaveBeenLastCalledWith(
        expect.objectContaining({ origin: "tier-list" }),
      );
    });
  });

  it("бейдж «в тир-листах» показывается для книг с вхождениями", async () => {
    mockedList.mockResolvedValue({
      items: [{ ...bookRow, _count: { comments: 0, placements: 3, statuses: 0 } }],
      total: 1,
    });
    renderPage();

    expect(await screen.findByText("в тир-листах: 3")).toBeInTheDocument();
  });

  it("бейдж «на полках» показывается отдельно от «в тир-листах»", async () => {
    mockedList.mockResolvedValue({
      items: [{ ...bookRow, _count: { comments: 0, placements: 3, statuses: 5 } }],
      total: 1,
    });
    renderPage();

    expect(await screen.findByText("в тир-листах: 3")).toBeInTheDocument();
    expect(screen.getByText("на полках: 5")).toBeInTheDocument();
  });

  it("без вхождений бейдж «в тир-листах» не показывается", async () => {
    renderPage();
    await screen.findByText("Анна Каренина");

    expect(screen.queryByText(/в тир-листах/)).not.toBeInTheDocument();
  });

  it("поиск по названию передаёт q в API", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Анна Каренина");

    await user.type(screen.getByPlaceholderText("Поиск по названию или автору…"), "толстой");

    await waitFor(() => {
      expect(mockedList).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: "толстой" }),
      );
    });
  });

  it("при отключении редактора открывает прежнюю форму по кнопке", async () => {
    mockedList.mockResolvedValue({ items: [bookRow], total: 1, editorialEnabled: false });
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Анна Каренина");

    await user.click(screen.getByRole("button", { name: "Редактировать" }));

    expect(await screen.findByText("«За страницами книги» (contextChain)")).toBeInTheDocument();
    expect(screen.getByDisplayValue("1877")).toBeInTheDocument();
  });

  it('при отключении редактора объясняет запрет правок защищённой книги', async () => {
    mockedList.mockResolvedValue({ items: [{ ...bookRow, editorialProtected: true }], total: 1, editorialEnabled: false });
    renderPage();
    expect(await screen.findByText(/Только чтение/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Редактировать' })).toBeDisabled();
    expect(screen.getByRole('button', { name: `Редактировать название: ${bookRow.title}` })).toBeDisabled();
    expect(screen.getByRole('button', { name: `Редактировать обложку: ${bookRow.title}` })).toBeDisabled();
    expect(mockedDetail).not.toHaveBeenCalled();
  });

  it('показывает название сохранённого черновика рядом с текущей карточкой', async () => {
    mockedList.mockResolvedValue({ items: [{ ...bookRow, draftTitle: 'Новое название' }], total: 1, editorialEnabled: true });
    renderPage();
    expect(await screen.findByText('Черновик: Новое название')).toBeInTheDocument();
  });

  it.each(['архив', 'создание'])('открывает актуальную книгу в редакторе: %s', async action => {
    mockedList.mockResolvedValue({ items: [{ ...bookRow, id: 55, mergedIntoId: 10 }], total: 1, editorialEnabled: action === 'архив' });
    vi.mocked(adminBooksApi.createAdminBook).mockResolvedValue({ ...bookDetail, editorialEnabled: true });
    vi.mocked(adminBooksApi.getEditorialDraft).mockResolvedValue(draftFixture());
    const router = createMemoryRouter([{ path: '/', element: <AdminBooksPage /> }]);
    render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>);
    await screen.findByText(bookRow.title);
    await userEvent.setup().click(screen.getByRole('button', { name: action === 'архив' ? 'Открыть основную книгу №10' : 'Добавить книгу' }));
    expect(await screen.findByRole('heading', { name: 'Паспорт книги' })).toBeInTheDocument();
    expect(adminBooksApi.getEditorialDraft).toHaveBeenCalledWith(10);
    expect(mockedDetail).not.toHaveBeenCalled();
  });

  it('при включённом редакторе администратор может снять книгу с публикации только после подтверждения', async () => {
    mockedList.mockResolvedValue({ items: [bookRow], total: 1, editorialEnabled: true });
    vi.mocked(adminBooksApi.unpublishAdminBook).mockResolvedValue({ ...bookDetail, status: 'draft' });
    vi.stubGlobal('confirm', vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true));
    try {
      renderPage();
      const user = userEvent.setup();
      const button = await screen.findByRole('button', { name: 'Снять с публикации: Анна Каренина' });
      await user.click(button);
      expect(adminBooksApi.unpublishAdminBook).not.toHaveBeenCalled();
      await user.click(button);
      await waitFor(() => expect(adminBooksApi.unpublishAdminBook).toHaveBeenCalledWith(10));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("клик по названию открывает модалку редактирования", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Анна Каренина");

    await user.click(
      screen.getByRole("button", { name: "Редактировать название: Анна Каренина" }),
    );

    expect(await screen.findByText("«За страницами книги» (contextChain)")).toBeInTheDocument();
    expect(screen.getByDisplayValue("1877")).toBeInTheDocument();
  });

  it("клик по обложке открывает модалку редактирования", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Анна Каренина");

    await user.click(
      screen.getByRole("button", { name: "Редактировать обложку: Анна Каренина" }),
    );

    expect(await screen.findByText("«За страницами книги» (contextChain)")).toBeInTheDocument();
  });

  it("кнопка «Опубликовать» вызывает publishAdminBook", async () => {
    const user = userEvent.setup();
    mockedList.mockResolvedValue({ items: [{ ...bookRow, status: "draft" }], total: 1 });
    mockedDetail.mockResolvedValue({ ...bookDetail, status: "draft" });
    renderPage();
    await screen.findByText("Анна Каренина");

    await user.click(screen.getByRole("button", { name: "Редактировать" }));
    await user.click(await screen.findByRole("button", { name: "Опубликовать" }));

    await waitFor(() => {
      expect(mockedPublish).toHaveBeenCalledWith(10);
    });
  });

  it("«Сохранить» не закрывает редактор и показывает тост успеха", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Анна Каренина");

    await user.click(screen.getByRole("button", { name: "Редактировать" }));
    await user.click(await screen.findByRole("button", { name: "Сохранить" }));

    await waitFor(() => {
      expect(mockedUpdate).toHaveBeenCalled();
    });
    // Редактор остаётся открытым
    expect(screen.getByText("«За страницами книги» (contextChain)")).toBeInTheDocument();
    expect(sileoMock.success).toHaveBeenCalledWith({ title: "Изменения сохранены" });
  });

  it("«Опубликовать» закрывает редактор и показывает тост успеха", async () => {
    const user = userEvent.setup();
    mockedList.mockResolvedValue({ items: [{ ...bookRow, status: "draft" }], total: 1 });
    mockedDetail.mockResolvedValue({ ...bookDetail, status: "draft" });
    renderPage();
    await screen.findByText("Анна Каренина");

    await user.click(screen.getByRole("button", { name: "Редактировать" }));
    await user.click(await screen.findByRole("button", { name: "Опубликовать" }));

    await waitFor(() => {
      expect(sileoMock.success).toHaveBeenCalledWith({ title: "Книга опубликована" });
    });
    // Редактор закрыт
    await waitFor(() => {
      expect(screen.queryByText("«За страницами книги» (contextChain)")).not.toBeInTheDocument();
    });
  });

  it("модалка комментариев открывается и показывает комментарии", async () => {
    const user = userEvent.setup();
    mockedComments.mockResolvedValue({
      items: [
        {
          id: 5,
          content: "Шедевр",
          likesCount: 3,
          editedAt: null,
          createdAt: "2026-01-01T00:00:00Z",
          parentId: null,
          book: { id: 10, title: "Анна Каренина", slug: "anna-karenina-lev-tolstoj" },
          user: { id: 2, username: "reader", avatarUrl: null },
        },
      ],
      total: 1,
    });
    renderPage();
    await screen.findByText("Анна Каренина");

    await user.click(screen.getByRole("button", { name: /2/ }));

    expect(await screen.findByText("Шедевр")).toBeInTheDocument();
    expect(screen.getByText("reader")).toBeInTheDocument();
    expect(mockedComments).toHaveBeenCalledWith({ bookId: 10, limit: 100 });
  });

  it("merge: кнопка «Склеить с дублем…» открывает модалку и склеивает (канон — книга, на которой нажали)", async () => {
    const user = userEvent.setup();
    mockedList
      .mockResolvedValueOnce({ items: [bookRow], total: 1 })
      .mockResolvedValue({ items: [{ ...bookRow, id: 77, title: "Anna Karenina" }], total: 1 });
    renderPage();
    await screen.findByText("Анна Каренина");

    // Книга 10 — канон: на неё нажали «Склеить с дублем…» в редакторе
    await user.click(screen.getByRole("button", { name: "Редактировать" }));
    await user.click(await screen.findByRole("button", { name: "Склеить с дублем…" }));

    expect(await screen.findByText("Поглощение дубля")).toBeInTheDocument();
    expect(screen.getByText(/Канон:/)).toBeInTheDocument();
    expect(screen.getByText(/Анна Каренина.*#10/)).toBeInTheDocument();
    const searchInput = screen.getByPlaceholderText("Название книги-дубля… (Enter)");
    await user.type(searchInput, "anna");
    await user.keyboard("{Enter}");

    // Найденная книга 77 — дубль: поглощаем её каноном 10
    const mergeBtn = await screen.findByRole("button", { name: "Поглотить" });
    await user.click(mergeBtn);

    await waitFor(() => {
      expect(mockedMerge).toHaveBeenCalledWith(77, 10);
    });
  });

  it("merge: кандидат-сам-канон скрыт из списка (защита от склейки с собой)", async () => {
    const user = userEvent.setup();
    mockedList
      .mockResolvedValueOnce({ items: [bookRow], total: 1 })
      .mockResolvedValue({ items: [bookRow, { ...bookRow, id: 77, title: "Anna Karenina" }], total: 2 });
    renderPage();
    await screen.findByText("Анна Каренина");

    await user.click(screen.getByRole("button", { name: "Редактировать" }));
    await user.click(await screen.findByRole("button", { name: "Склеить с дублем…" }));

    const searchInput = screen.getByPlaceholderText("Название книги-дубля… (Enter)");
    await user.type(searchInput, "anna");
    await user.keyboard("{Enter}");

    // Кандидат с id канона (10) скрыт, остаётся только 77
    const buttons = await screen.findAllByRole("button", { name: "Поглотить" });
    expect(buttons).toHaveLength(1);

    await user.click(buttons[0]);
    await waitFor(() => {
      expect(mockedMerge).toHaveBeenCalledWith(77, 10);
    });
  });

  it("показывает бейдж готовности по заключению ревью", async () => {
    mockedList.mockResolvedValue({
      items: [
        { ...bookRow, contextReviewConclusion: "ready" },
        { ...bookRow, id: 11, title: "Без ревью", contextReviewConclusion: null },
        { ...bookRow, id: 12, title: "С замечаниями", contextReviewConclusion: "fix_required" },
      ],
      total: 3,
    });
    renderPage();

    expect(await screen.findByText("Готово")).toBeInTheDocument();
    expect(screen.getByText("Без ревью")).toBeInTheDocument();
    expect(screen.getByText("Требует исправлений")).toBeInTheDocument();
  });

  it("фильтр по готовности уходит в запрос и сбрасывает offset", async () => {
    const user = userEvent.setup();
    mockedList.mockResolvedValue({ items: [bookRow], total: 1 });
    renderPage();
    await screen.findByText("Анна Каренина");

    await user.selectOptions(
      screen.getByLabelText("Фильтр по готовности карточки"),
      "fix_required",
    );

    await waitFor(() => {
      expect(mockedList).toHaveBeenLastCalledWith(
        expect.objectContaining({ review: "fix_required", offset: 0 }),
      );
    });
  });

  it("пагинация: «Вперёд» увеличивает offset", async () => {
    const user = userEvent.setup();
    mockedList.mockResolvedValue({ items: [], total: 120 });
    renderPage();
    await screen.findByText(/0 книг/);

    await user.click(screen.getByRole("button", { name: "Вперёд →" }));

    await waitFor(() => {
      expect(mockedList).toHaveBeenLastCalledWith(
        expect.objectContaining({ offset: 50 }),
      );
    });
  });
});

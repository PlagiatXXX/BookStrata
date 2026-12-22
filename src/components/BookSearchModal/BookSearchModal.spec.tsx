import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  act,
  render,
  renderHook,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { sileo } from "sileo";
import {
  batchAddBooksFromSearch,
  importFromLiveLib,
  type LiveLibBook,
  type OpenLibraryBook,
} from "@/lib/bookSearchApi";
import { MemoryRouter } from "react-router-dom";
import { BookSearchModal } from "./BookSearchModal";
import { reachYmGoal } from "@/lib/ym";
import { useDemoStorage } from "@/pages/TierListEditorPage/hooks/useDemoStorage";
import { getAtomicSavePayload } from "@/utils/saveDiff";
import { getDemoInitialData } from "@/pages/TierListEditorPage/_initialData";

vi.mock("@/lib/ym", () => ({ reachYmGoal: vi.fn() }));

const { mockRefreshUser, mockAuthUser } = vi.hoisted(() => ({
  mockRefreshUser: vi.fn().mockResolvedValue(undefined),
  mockAuthUser: { value: { livelibUsername: "xlilrina" as string | null } },
}));
vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: () => ({
    user: { userId: 1, username: "xlilrina", ...mockAuthUser.value },
    isAuthenticated: true,
    refreshUser: mockRefreshUser,
  }),
}));

const searchMock = vi.fn().mockResolvedValue(0);
const results: OpenLibraryBook[] = [];
const livelibBook: LiveLibBook = {
  openLibraryKey: "livelib:/book/1",
  title: "Дюна",
  author: "Герберт",
  coverUrl: null,
  coverUrlLarge: null,
};
vi.mock("@/lib/bookSearchApi", () => ({
  batchAddBooksFromSearch: vi.fn(),
  linkSiteBooksToTierList: vi.fn(),
  importFromLiveLib: vi.fn(),
}));

vi.mock("@/hooks/useBookSearch", () => ({
  useBookSearch: () => ({
    search: searchMock,
    results,
    isLoading: false,
    isLoadingMore: false,
    hasMore: false,
    totalResults: 0,
    clearResults: vi.fn(),
  }),
}));

vi.mock("@/components/BookViewModal/BookViewModal", () => ({
  BookViewModal: ({
    isOpen,
    book,
    onAdd,
    onClose,
  }: {
    isOpen: boolean;
    book?: { title?: string };
    onAdd?: (book: unknown) => void;
    onClose: () => void;
  }) =>
    isOpen ? (
      <div>
        <span>Просмотр: {book?.title}</span>
        <button type="button" onClick={() => book && onAdd?.(book)}>
          Добавить из просмотра
        </button>
        <button type="button" onClick={onClose}>
          Закрыть просмотр
        </button>
      </div>
    ) : null,
}));

vi.mock("sileo", () => ({
  sileo: { success: vi.fn(), error: vi.fn(), info: vi.fn(), action: vi.fn() },
}));

vi.mock("@/lib/analyticsApi", () => ({
  apiTrackEvent: vi.fn(),
}));

describe("BookSearchModal", () => {
  it("открывает LiveLib со стартового экрана без запроса до ввода имени", () => {
    mockAuthUser.value.livelibUsername = null;
    render(
      <MemoryRouter>
        <BookSearchModal
          isOpen
          isGuest
          tierListId="new"
          initialTab="livelib"
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText("LiveLib username")).toHaveValue("");
    expect(importFromLiveLib).not.toHaveBeenCalled();
  });
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthUser.value.livelibUsername = "xlilrina";
    results.length = 0;
    searchMock.mockResolvedValue(0);
  });

  function renderModal(onBookAdded = vi.fn(), onClose = vi.fn()) {
    return render(
      <MemoryRouter>
        <BookSearchModal
          isOpen
          onClose={onClose}
          tierListId="1"
          onBookAdded={onBookAdded}
        />
      </MemoryRouter>,
    );
  }

  it("открывает загрузку после входа и не повторяет предыдущий поиск", async () => {
    const onRequireAuth = vi.fn();
    const modal = (isGuest: boolean) => (
      <MemoryRouter>
        <BookSearchModal
          isOpen
          onClose={vi.fn()}
          tierListId="new"
          isGuest={isGuest}
          onUploadBooks={vi.fn()}
          onRequireAuth={onRequireAuth}
        />
      </MemoryRouter>
    );
    const { rerender } = render(modal(true));
    fireEvent.change(screen.getByLabelText("Поиск книг"), {
      target: { value: "Дюна" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Найти" }));
    fireEvent.click(screen.getByText("Загрузить"));
    expect(onRequireAuth).toHaveBeenCalledWith({ intent: "upload" });
    expect(screen.queryByText(/Загрузите изображения книг/)).toBeNull();
    rerender(
      <MemoryRouter key="signed-in">
        <BookSearchModal
          isOpen
          onClose={vi.fn()}
          tierListId="new"
          onUploadBooks={vi.fn()}
          resumeAction={onRequireAuth.mock.calls[0][0]}
        />
      </MemoryRouter>,
    );
    expect(
      await screen.findByText(/Загрузите изображения книг/),
    ).toBeInTheDocument();
    expect(searchMock).toHaveBeenCalledTimes(1);
  });

  it("продолжает импорт LiveLib с введённым именем только после входа", async () => {
    vi.mocked(importFromLiveLib).mockResolvedValueOnce({
      books: [],
      truncated: false,
    });
    const onRequireAuth = vi.fn();
    const { rerender } = render(
      <MemoryRouter>
        <BookSearchModal
          isOpen
          onClose={vi.fn()}
          tierListId="new"
          isGuest
          onRequireAuth={onRequireAuth}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText("LiveLib"));
    fireEvent.change(screen.getByPlaceholderText(/Username на LiveLib/), {
      target: { value: "reader" },
    });
    fireEvent.click(screen.getByText("Загрузить"));
    expect(onRequireAuth).toHaveBeenCalledWith({
      intent: "livelib",
      username: "reader",
    });
    expect(importFromLiveLib).not.toHaveBeenCalled();
    rerender(
      <MemoryRouter key="signed-in">
        <BookSearchModal
          isOpen
          onClose={vi.fn()}
          tierListId="new"
          resumeAction={onRequireAuth.mock.calls[0][0]}
        />
      </MemoryRouter>,
    );
    expect(importFromLiveLib).toHaveBeenCalledWith("reader");
    expect(
      await screen.findByText(
        "На LiveLib не найдено книг в списках «Прочитано» и «Хочу прочитать»",
      ),
    ).toBeInTheDocument();
  });

  it("показывает правила импорта LiveLib: какие списки переносятся, а какие нет", () => {
    renderModal();
    fireEvent.click(screen.getByText("LiveLib"));

    expect(
      screen.getByText(
        /Списки «Прочитано» и «Хочу прочитать» — книги можно выбрать/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Другие разделы LiveLib \(«Читаю сейчас», подборки, цитаты\) не импортируются/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/до 50 страниц каждого списка.*примерно 1000 книг/i),
    ).toBeInTheDocument();
  });

  it("подставляет сохранённый ник LiveLib в поле импорта", () => {
    renderModal();
    fireEvent.click(screen.getByText("LiveLib"));
    expect(screen.getByLabelText("LiveLib username")).toHaveValue("xlilrina");
  });

  it("не запускает повторный импорт LiveLib, пока идёт предыдущий, и показывает статус", async () => {
    let finishImport: (value: { books: LiveLibBook[]; truncated: boolean }) => void = () => {};
    vi.mocked(importFromLiveLib).mockReturnValueOnce(
      new Promise((resolve) => {
        finishImport = resolve;
      }),
    );
    renderModal();
    fireEvent.click(screen.getByText("LiveLib"));
    const input = screen.getByLabelText("LiveLib username");
    const loadButton = screen.getByRole("button", { name: "Загрузить" });

    fireEvent.click(loadButton);
    expect(importFromLiveLib).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.click(loadButton);
    expect(importFromLiveLib).toHaveBeenCalledTimes(1);
    expect(loadButton).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(/Загружаем книги из LiveLib/);

    await act(async () => {
      finishImport({ books: [], truncated: false });
    });
  });

  it("не запускает повторный поиск, пока идёт предыдущий", async () => {
    searchMock.mockReturnValueOnce(new Promise(() => {}));
    renderModal();
    const input = screen.getByLabelText("Поиск книг");
    fireEvent.change(input, { target: { value: "Дюна" } });

    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(searchMock).toHaveBeenCalledTimes(1);
  });

  it("позволяет очистить сохранённый ник LiveLib", () => {
    renderModal();
    fireEvent.click(screen.getByText("LiveLib"));
    fireEvent.click(screen.getByRole("button", { name: "Очистить ник" }));
    expect(screen.getByLabelText("LiveLib username")).toHaveValue("");
  });

  it("показывает сводку по спискам LiveLib и статус каждой книги", async () => {
    vi.mocked(importFromLiveLib).mockResolvedValueOnce({
      books: [
        { ...livelibBook, shelfStatus: "read" },
        {
          ...livelibBook,
          openLibraryKey: "livelib:/book/2",
          title: "Ведьмак",
          shelfStatus: "want_to_read",
        },
      ],
      truncated: false,
    });
    renderModal();
    fireEvent.click(screen.getByText("LiveLib"));
    fireEvent.change(screen.getByPlaceholderText(/Username на LiveLib/), {
      target: { value: "reader" },
    });
    fireEvent.click(screen.getByText("Загрузить"));

    expect(await screen.findByText("Прочитано: 1")).toBeInTheDocument();
    expect(mockRefreshUser).toHaveBeenCalled();
    expect(screen.getByText("Хочу прочитать: 1")).toBeInTheDocument();
    // При выданном результате правила скрываются — списку книг больше места
    expect(screen.queryByText("Что импортируется")).toBeNull();
  });

  it("показывает понятную ошибку, если пользователь не найден на LiveLib", async () => {
    vi.mocked(importFromLiveLib).mockRejectedValueOnce(
      new Error("Пользователь не найден"),
    );
    renderModal();
    fireEvent.click(screen.getByText("LiveLib"));
    fireEvent.change(screen.getByPlaceholderText(/Username на LiveLib/), {
      target: { value: "nobody" },
    });
    fireEvent.click(screen.getByText("Загрузить"));

    expect(
      await screen.findByText(
        /Пользователь не найден на LiveLib\. Проверьте ник/,
      ),
    ).toBeInTheDocument();
  });

  it("показывает предупреждение, если LiveLib отдал не все книги", async () => {
    vi.mocked(importFromLiveLib).mockResolvedValueOnce({
      books: [livelibBook],
      truncated: true,
    });
    renderModal();
    fireEvent.click(screen.getByText("LiveLib"));
    fireEvent.change(screen.getByPlaceholderText(/Username на LiveLib/), {
      target: { value: "reader" },
    });
    fireEvent.click(screen.getByText("Загрузить"));

    expect(
      await screen.findByText(
        /Получено книг: 1 — LiveLib отдал не все страницы/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Нажмите «Обновить» \(не чаще раза в 5 минут\)/),
    ).toBeInTheDocument();
  });

  it("после обновления блокирует «Обновить» на 5 минут", async () => {
    vi.mocked(importFromLiveLib)
      .mockResolvedValueOnce({ books: [livelibBook], truncated: true })
      .mockResolvedValueOnce({ books: [livelibBook], truncated: false });
    renderModal();
    fireEvent.click(screen.getByText("LiveLib"));
    fireEvent.change(screen.getByPlaceholderText(/Username на LiveLib/), {
      target: { value: "reader" },
    });
    fireEvent.click(screen.getByText("Загрузить"));
    await screen.findByText(/Получено книг: 1 — LiveLib отдал не все страницы/);

    fireEvent.click(screen.getByRole("button", { name: /Обновить/i }));
    await waitFor(() =>
      expect(importFromLiveLib).toHaveBeenLastCalledWith("reader", true),
    );
    expect(
      await screen.findByRole("button", { name: /Повторить через \d:\d\d/i }),
    ).toBeDisabled();
  });

  it("не показывает предупреждение при полном результате", async () => {
    vi.mocked(importFromLiveLib).mockResolvedValueOnce({
      books: [livelibBook],
      truncated: false,
    });
    renderModal();
    fireEvent.click(screen.getByText("LiveLib"));
    fireEvent.change(screen.getByPlaceholderText(/Username на LiveLib/), {
      target: { value: "reader" },
    });
    fireEvent.click(screen.getByText("Загрузить"));

    expect(await screen.findByText(/1 книг из LiveLib/)).toBeInTheDocument();
    expect(screen.queryByText(/получено книг:/i)).toBeNull();
  });

  it("гость видит пустую выдачу и может расширить поиск после входа с тем же запросом", async () => {
    const onRequireAuth = vi.fn();
    const modal = (isGuest: boolean) => (
      <MemoryRouter>
        <BookSearchModal
          isOpen
          onClose={vi.fn()}
          tierListId="new"
          localMode
          isGuest={isGuest}
          onRequireAuth={onRequireAuth}
        />
      </MemoryRouter>
    );
    const { rerender } = render(modal(true));
    fireEvent.change(screen.getByLabelText("Поиск книг"), {
      target: { value: "Дюна" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Найти" }));
    expect(onRequireAuth).not.toHaveBeenCalled();
    fireEvent.click(
      await screen.findByRole("button", { name: /расширить поиск/i }),
    );
    expect(reachYmGoal).toHaveBeenCalledWith("guest_search_empty");
    expect(onRequireAuth).toHaveBeenCalledTimes(1);
    expect(onRequireAuth).toHaveBeenCalledWith({
      intent: "search",
      query: "Дюна",
    });
    rerender(
      <MemoryRouter key="signed-in">
        <BookSearchModal
          isOpen
          onClose={vi.fn()}
          tierListId="new"
          resumeAction={onRequireAuth.mock.calls[0][0]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText("Поиск книг")).toHaveValue("Дюна");
    await waitFor(() => expect(searchMock).toHaveBeenCalledTimes(2));
    expect(searchMock).toHaveBeenLastCalledWith("Дюна");
  });

  it("добавляет книгу из просмотра в выбранные (как «+») и не закрывает модалку", async () => {
    results.push({
      title: "Дюна",
      author: "Герберт",
      coverUrl: "/cover",
      coverUrlLarge: null,
      openLibraryKey: "g-1",
    });
    const added = [
      { id: 5, title: "Дюна", author: "Герберт", coverImageUrl: "/cover" },
    ];
    vi.mocked(batchAddBooksFromSearch).mockResolvedValueOnce(added);
    const onBookAdded = vi.fn();
    const onClose = vi.fn();
    renderModal(onBookAdded, onClose);

    fireEvent.click(screen.getByLabelText("Подробнее"));
    expect(screen.getByText("Просмотр: Дюна")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Добавить из просмотра"));

    // Книга в режиме ожидания: в просмотре закрылась, счётчик вырос,
    // на сервер ещё ничего не отправлено
    expect(screen.queryByText(/Просмотр:/)).toBeNull();
    expect(screen.getByText("Добавить (1)")).toBeInTheDocument();
    expect(batchAddBooksFromSearch).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("Добавить (1)"));
    await waitFor(() =>
      expect(batchAddBooksFromSearch).toHaveBeenCalledWith("1", [
        expect.objectContaining({ openLibraryKey: "g-1" }),
      ]),
    );
    expect(onBookAdded).toHaveBeenCalledWith(added);
    // Модалка остаётся открытой — можно продолжить добавлять книги
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText("Отмена")).toBeInTheDocument();
  });

  it("добавляет книгу из просмотра LiveLib в выбранные и отправляет по кнопке «Добавить (N)»", async () => {
    vi.mocked(importFromLiveLib).mockResolvedValueOnce({
      books: [{ ...livelibBook, shelfStatus: "read" }],
      truncated: false,
    });
    vi.mocked(batchAddBooksFromSearch).mockResolvedValueOnce([
      { id: 7, title: "Дюна", author: "Герберт", coverImageUrl: "" },
    ]);
    const onClose = vi.fn();
    renderModal(vi.fn(), onClose);
    fireEvent.click(screen.getByText("LiveLib"));
    fireEvent.change(screen.getByPlaceholderText(/Username на LiveLib/), {
      target: { value: "reader" },
    });
    fireEvent.click(screen.getByText("Загрузить"));

    fireEvent.click(await screen.findByLabelText("Подробнее"));
    fireEvent.click(screen.getByText("Добавить из просмотра"));
    expect(screen.getByText("Добавить (1)")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Добавить (1)"));
    await waitFor(() =>
      expect(batchAddBooksFromSearch).toHaveBeenCalledWith("1", [
        expect.objectContaining({ openLibraryKey: livelibBook.openLibraryKey }),
      ]),
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it("передаёт каталоговую книгу из локального черновика в сохранение с её позицией", async () => {
    results.push({
      title: "Дюна",
      author: "Герберт",
      coverUrl: "/cover",
      coverUrlLarge: null,
      source: "bookstrata",
      externalId: "42",
      openLibraryKey: "site-42",
    });
    const added = vi.fn();
    render(
      <MemoryRouter>
        <BookSearchModal
          isOpen
          onClose={vi.fn()}
          tierListId="new"
          localMode
          isGuest
          onBookAdded={added}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByLabelText("Добавить в выбранное"));
    fireEvent.click(screen.getByText("Добавить (1)"));
    const [[book]] = added.mock.calls[0];
    const { result } = renderHook(useDemoStorage);
    const draft = getDemoInitialData("new", "Итоги");
    const tierId = draft.tierOrder[0];
    draft.books = { [book.id]: book };
    draft.tiers[tierId].bookIds = [book.id];
    draft.unrankedBookIds = [];
    act(() => result.current.saveDemo(draft));
    const payload = getAtomicSavePayload(result.current.loadDemo()!);
    expect(payload.newBooks).toMatchObject([
      { catalogId: 42, tempId: book.id },
    ]);
    expect(payload.placements).toEqual([{ bookId: book.id, tierId, rank: 0 }]);
    act(() => result.current.clearDemo());
  });

  it.each([0, 1])(
    "сообщает о пропущенных книгах, добавлено %i из двух",
    async (count) => {
      const book = {
        title: "Дюна",
        author: "Герберт",
        coverUrl: "/cover",
        coverUrlLarge: null,
      };
      results.push(
        { ...book, openLibraryKey: "a" },
        { ...book, openLibraryKey: "b" },
      );
      const added = count ? [{ ...book, id: 5, coverImageUrl: "/cover" }] : [];
      vi.mocked(batchAddBooksFromSearch).mockResolvedValueOnce(added);
      const onBookAdded = vi.fn();
      renderModal(onBookAdded);
      for (const button of screen.getAllByLabelText("Добавить в выбранное"))
        fireEvent.click(button);
      fireEvent.click(screen.getByText("Добавить (2)"));
      if (count) {
        await waitFor(() =>
          expect(sileo.success).toHaveBeenCalledWith(
            expect.objectContaining({
              title: "Добавлена 1 книга",
              description: "1 книга уже в тир-листе",
            }),
          ),
        );
        expect(onBookAdded).toHaveBeenCalledWith(added);
      } else {
        await waitFor(() =>
          expect(sileo.info).toHaveBeenCalledWith(
            expect.objectContaining({ title: "Книги уже добавлены" }),
          ),
        );
        expect(onBookAdded).not.toHaveBeenCalled();
      }
    },
  );

  it("после пустого поиска показывает дружелюбное сообщение с названием запроса", async () => {
    renderModal();

    fireEvent.change(screen.getByLabelText("Поиск книг"), {
      target: { value: "уоллес белая полоса" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Найти" }));

    expect(
      await screen.findByText(/Книги «уоллес белая полоса» сегодня нет/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/молодой сайт/i)).toBeInTheDocument();
    expect(screen.getByText(/ps\. Если она существует ;\)\)/i)).toBeInTheDocument();
    expect(
      screen.getByText(/проверьте правильность написания запроса/i),
    ).toBeInTheDocument();
  });

  it("после пустого поиска показывает кнопку «Предложить книгу»", async () => {
    renderModal();

    fireEvent.change(screen.getByLabelText("Поиск книг"), {
      target: { value: "уоллес белая полоса" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Найти" }));

    expect(
      await screen.findByRole("button", { name: /предложить книгу/i }),
    ).toBeInTheDocument();
  });

  it("гостю при пустом поиске кнопка входа стоит выше сообщения", async () => {
    render(
      <MemoryRouter>
        <BookSearchModal
          isOpen
          onClose={vi.fn()}
          tierListId="new"
          localMode
          isGuest
          onRequireAuth={vi.fn()}
        />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText("Поиск книг"), {
      target: { value: "Дюна" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Найти" }));

    const button = await screen.findByRole("button", {
      name: /расширить поиск/i,
    });
    const title = screen.getByText(/Книги «Дюна» сегодня нет/i);
    expect(
      button.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("по кнопке открывает форму заявки с полем названия", async () => {
    renderModal();

    fireEvent.change(screen.getByLabelText("Поиск книг"), {
      target: { value: "уоллес белая полоса" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Найти" }));
    fireEvent.click(
      await screen.findByRole("button", { name: /предложить книгу/i }),
    );

    expect(await screen.findByLabelText(/название книги/i)).toBeInTheDocument();
  });
});

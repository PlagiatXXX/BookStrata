import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiRequestError } from "@/lib/api-client";
import { getEditorialDraft, saveEditorialDraft, publishEditorialBook, uploadBookCover } from "@/lib/adminBooksApi";
import { clearEditorCopies, readEditorCopy, writeEditorCopy } from "@/lib/editorialRecovery";
import { draftFixture } from "../editorial/fixtures.test-utils";
import { reportFor, issue, reviewForm } from "../editorial/review.test-utils";
import EditorialWorkspace from "./EditorialWorkspace";

vi.mock("@/lib/adminBooksApi", () => ({ getEditorialDraft: vi.fn(), saveEditorialDraft: vi.fn(), publishEditorialBook: vi.fn(), uploadBookCover: vi.fn() }));
vi.mock("@/hooks/useAuthContext", () => ({ useAuth: () => ({ user: { userId: 1, role: "admin" } }) }));

function setup() {
  const client = new QueryClient();
  const router = createMemoryRouter([
    { path: "/edit", element: <EditorialWorkspace bookId={10} onClose={() => void router.navigate("/")} /> },
    { path: "/", element: <p>Каталог</p> },
  ], { initialEntries: ["/", "/edit"] });
  const view = render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
  return { ...view, user: userEvent.setup(), client };
}

function unloadBlocked() {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getEditorialDraft).mockResolvedValue(draftFixture());
  vi.mocked(saveEditorialDraft).mockImplementation(async (_, input) => ({ ...draftFixture(3), payload: input.payload }));
});
afterEach(() => clearEditorCopies(1));

describe("Рабочее место редактора", () => {
  it('поясняет статус старого анализа и отмечает отредактированный текст для страницы цикла', async () => {
    const draft = draftFixture();
    draft.payload.dna = { analysis: 'Внутренняя заметка' };
    vi.mocked(getEditorialDraft).mockResolvedValue(draft);
    const { user } = setup();
    await user.click(await screen.findByRole('button', { name: /Книжный ДНК/ }));
    expect(screen.getByText(/старый текст не публикуется/i)).toBeVisible();
    fireEvent.change(screen.getByDisplayValue('Внутренняя заметка'), { target: { value: 'Текст для страницы цикла.' } });
    await user.click(screen.getByText('Сохранить черновик'));
    await waitFor(() => expect(saveEditorialDraft).toHaveBeenCalled());
    expect(vi.mocked(saveEditorialDraft).mock.calls[0][1].payload.dna)
      .toMatchObject({ analysis: 'Текст для страницы цикла.', analysisPublic: true });
  });

  it('после конфликта публикации без правок загружает свежую карточку без выбора пустой локальной версии', async () => {
    vi.mocked(publishEditorialBook).mockRejectedValueOnce(new ApiRequestError('conflict', 'Изменено', 409));
    const { user } = setup();
    await user.click(await screen.findByText('Опубликовать'));
    const next = draftFixture(3); next.payload.book.title = 'Свежая версия';
    vi.mocked(getEditorialDraft).mockResolvedValue(next);
    await user.click(await screen.findByText('Загрузить свежую версию'));
    await waitFor(() => expect(screen.getByLabelText('Название')).toHaveValue('Свежая версия'));
    expect(screen.queryByText('Оставить мою версию')).toBeNull();
    expect(screen.getByText('Опубликовать')).toBeEnabled();
  });
  it('подтверждение относится к показанной оценке со ссылкой на площадку', async () => {
    const payload = reviewForm();
    payload.book.ratings = [{ site: 'LiveLib', score: 4, scale: 5, count: 37, ref: 's1' }];
    vi.mocked(getEditorialDraft).mockResolvedValue({ ...draftFixture(), payload });
    const { user } = setup();
    await user.click(await screen.findByText('Внешние оценки'));
    expect(screen.getByRole('link', { name: /LiveLib/ })).toHaveAttribute('href', 'https://example.org/work');
    await user.selectOptions(screen.getByLabelText('Решение по оценке LiveLib'), 'confirmed');
    await user.click(screen.getByText('Сохранить черновик'));
    await waitFor(() => expect(saveEditorialDraft).toHaveBeenCalled());
    expect(vi.mocked(saveEditorialDraft).mock.calls[0][1].payload.decisions).toMatchObject([{ path: 'book.ratings[0]', action: 'confirmed', comment: expect.stringContaining('37') }]);
  });
  it('отправляет последние изменения без PUT, обновляет списки и показывает ссылку', async () => {
    const { user, client } = setup();
    client.setQueryData(['book', 'old'], {});
    client.setQueryData(['tierList', 't1'], {});
    const result = { status: 'published' as const, slug: 'new', bookId: 10, version: 3, warnings: ['Нет тегов'], affectedTierListIds: ['t1'] };
    vi.mocked(publishEditorialBook).mockResolvedValue(result);
    fireEvent.change(await screen.findByLabelText('Название'), { target: { value: 'Правка' } });
    await user.click(screen.getByText('Опубликовать'));
    expect(await screen.findByRole('link', { name: 'Открыть страницу книги' })).toHaveAttribute('href', '/books/new');
    expect(screen.getByText('Нет тегов')).toBeInTheDocument();
    expect(publishEditorialBook).toHaveBeenCalledWith(10, expect.objectContaining({ expectedVersion: 2, payload: expect.objectContaining({ book: expect.objectContaining({ title: 'Правка' }) }) }));
    expect(saveEditorialDraft).not.toHaveBeenCalled();
    expect(client.getQueryState(['book', 'old'])?.isInvalidated).toBe(true);
    expect(client.getQueryState(['tierList', 't1'])?.isInvalidated).toBe(true);
    await waitFor(() => expect(unloadBlocked()).toBe(false));
  });

  it('при отказе сохраняет несохранённую форму и сбрасывает подтверждение при ручной правке', async () => {
    const { user } = setup();
    const current = { ...draftFixture().payload.book, id: 10, title: 'Правка', slug: null, coverImageUrl: '', publishedYear: null,
      author: 'Автор', status: 'draft', hasDraft: true, conflicts: [], canSeparate: false };
    vi.mocked(publishEditorialBook).mockRejectedValueOnce(new Error('Нужна проверка №7')).mockResolvedValueOnce({ status: 'review',
      current, warnings: ['Изменился год'], token: 'one', duplicates: [] });
    const title = await screen.findByLabelText('Название');
    fireEvent.change(title, { target: { value: 'Правка' } });
    await user.click(screen.getByText('Опубликовать'));
    expect(await screen.findByText(/Нужна проверка №7/)).toBeInTheDocument();
    expect(title).toHaveValue('Правка');
    await user.click(screen.getByText('Опубликовать'));
    expect(await screen.findByText('Изменился год')).toBeInTheDocument();
    expect(screen.getByText('Подтвердить публикацию')).toBeInTheDocument();
    fireEvent.change(title, { target: { value: 'Ещё правка' } });
    expect(screen.queryByText('Подтвердить публикацию')).toBeNull();
    expect(unloadBlocked()).toBe(true);
  });

  it("позволяет вручную заполнить источники персонажа", async () => {
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: /Персонажи/ }));
    await user.click(screen.getByText("Источники персонажа"));
    await user.click(screen.getByText("Добавить источник персонажа"));
    fireEvent.change(screen.getByLabelText("Источник"), { target: { value: "Goodreads" } });
    fireEvent.change(screen.getByLabelText("Ссылка"), { target: { value: "https://example.org/character" } });
    fireEvent.change(screen.getByLabelText("Что изучено"), { target: { value: "Описание героя" } });
    await user.click(screen.getByText("Сохранить черновик"));
    await waitFor(() => expect(saveEditorialDraft).toHaveBeenCalled());
    expect(vi.mocked(saveEditorialDraft).mock.calls[0][1].payload.characters?.[0].sources).toMatchObject([
      { title: "Goodreads", url: "https://example.org/character", scope: "Описание героя" },
    ]);
  });
  it("позволяет вручную отметить изученный источник для проверки паспорта", async () => {
    const { user } = setup();
    await user.click(await screen.findByText('Источники раздела'));
    await user.click(screen.getByText('Добавить источник'));
    await user.click(screen.getByLabelText('Источник прочитан'));
    await user.click(screen.getByLabelText('Подтверждает название'));
    await user.click(screen.getByText('Сохранить черновик'));
    await waitFor(() => expect(saveEditorialDraft).toHaveBeenCalled());
    expect(vi.mocked(saveEditorialDraft).mock.calls[0][1].payload.sources).toMatchObject([{ id: expect.any(String), fields: ['title'], status: 'read' }]);
  });
  it("после исправлений из отчёта перед сохранением проверяет и последующие ручные изменения", async () => {
    vi.mocked(getEditorialDraft).mockResolvedValue({ ...draftFixture(), payload: reviewForm() });
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: /Независимая проверка/ }));
    await user.click(screen.getByText("Скопировать промпт проверки"));
    const snapshot = JSON.parse((await navigator.clipboard.readText()).split("\nВход:\n")[1]);
    const report = reportFor(snapshot, [issue("guide.before", ["Совет"], ["Глава 1"])]);
    fireEvent.change(screen.getByLabelText("Отчёт проверки"), { target: { value: report } });
    await user.click(screen.getByText("Разобрать отчёт"));
    await user.click(screen.getByText("Принять исправление"));
    await user.click(screen.getByRole("button", { name: /Читательский гид/ }));
    fireEvent.change(screen.getByLabelText("Что знать до чтения"), { target: { value: "1\n2\n3\n4" } });
    await user.click(screen.getByText("Сохранить черновик"));
    expect(screen.getByRole("alert")).toHaveTextContent(/guide.before.*3/);
    expect(saveEditorialDraft).not.toHaveBeenCalled();
  });
  it("сохраняет снимок №7 и решение вместе с формой только по команде редактора", async () => {
    const draft = { ...draftFixture(), payload: reviewForm() };
    vi.mocked(getEditorialDraft).mockResolvedValue(draft);
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: /Независимая проверка/ }));
    await user.click(screen.getByText("Скопировать промпт проверки"));
    const snapshot = JSON.parse((await navigator.clipboard.readText()).split("\nВход:\n")[1]);
    const report = reportFor(snapshot, [issue("guide.before", ["Совет"], ["Глава 1"])]);
    fireEvent.change(screen.getByLabelText("Отчёт проверки"), { target: { value: report } });
    await user.click(screen.getByText("Разобрать отчёт"));
    await user.click(screen.getByText("Принять исправление"));
    expect(saveEditorialDraft).not.toHaveBeenCalled();
    await user.click(screen.getByText("Сохранить черновик"));
    await screen.findByText(/Черновик сохранён в/);
    const sent = vi.mocked(saveEditorialDraft).mock.calls[0][1];
    expect(sent.expectedVersion).toBe(2);
    expect(sent.payload.guide?.before).toEqual(["Глава 1"]);
    expect(sent.payload.reviews).toEqual([{ snapshot, report: JSON.parse(report), decisions: [{ path: "guide.before", action: "accepted" }] }]);
    expect(screen.queryByText("Отменить исправления")).toBeNull();
  });
  it("запоздалая вставка отказа из буфера не затирает ручную правку", async () => {
    const { user } = setup();
    let finish!: (value: string) => void;
    vi.spyOn(navigator.clipboard, "readText").mockReturnValueOnce(new Promise<string>(resolve => { finish = resolve; }));
    await user.click(await screen.findByRole("button", { name: /Читательский гид/ }));
    await user.click(screen.getByRole("button", { name: /Вставить из буфера.*Ответ модели/ }));
    fireEvent.change(screen.getByLabelText("Как читать"), { target: { value: "Правка во время вставки" } });
    finish("Нет доступа к материалам");
    await screen.findByText(/Нет доступа к материалам\. Раздел остаётся/);
    expect(screen.getByLabelText("Как читать")).toHaveValue("Правка во время вставки");
  });
  it("завершение копирования не возвращает старое значение после ручной правки", async () => {
    const { user } = setup();
    let finish!: () => void;
    vi.spyOn(navigator.clipboard, "writeText").mockReturnValueOnce(new Promise<void>(resolve => { finish = resolve; }));
    await user.click(await screen.findByRole("button", { name: /Читательский гид/ }));
    await user.click(screen.getByText("Скопировать запрос №2"));
    fireEvent.change(screen.getByLabelText("Как читать"), { target: { value: "Поздняя правка" } });
    finish();
    await screen.findByText("Запрос скопирован");
    expect(screen.getByLabelText("Как читать")).toHaveValue("Поздняя правка");
  });

  it("отменяет два импорта в обратном порядке до сохранения", async () => {
    const { user } = setup();
    const guide = { short_hook: "Вопрос", howToRead: null, likes: [], friction: [], before: [] };
    const insights = { terms: [], frameworks: [], practices: [], evidence: null, questions: ["Как меняется героиня?"] };
    for (const [title, answer] of [[/Читательский гид/, { guide }], [/Смысловые блоки/, { insights }]] as const) {
      await user.click(await screen.findByRole("button", { name: title }));
      await user.click(screen.getByText("Вставить ответ"));
      const raw = JSON.stringify({ id: "10", ...answer, sources: [], alerts: [] });
      fireEvent.change(screen.getByLabelText("Ответ модели"), { target: { value: raw } });
      await user.click(screen.getByText("Сравнить с черновиком"));
      await user.click(screen.getByText("Применить выбранное (1)"));
    }
    await user.click(screen.getByText("Отменить применение"));
    expect(screen.getByLabelText("Вопросы для обсуждения")).toHaveValue("");
    await user.click(screen.getByRole("button", { name: /Читательский гид/ }));
    expect(screen.getByLabelText("Вводная фраза")).toHaveValue("Вопрос");
    await user.click(screen.getByText("Отменить применение"));
    expect(screen.getByLabelText("Вводная фраза")).toHaveValue("");
    expect(saveEditorialDraft).not.toHaveBeenCalled();
  });

  it("не позволяет удалить источник служебной проверки или оценки и разрешает удалить свободный", async () => {
    const data = draftFixture();
    data.payload.book.service = { representation: { refs: ["s1"] } };
    data.payload.book.ratings = [{ site: "Каталог", ref: "s2" }];
    data.payload.sources = ["s1", "s2", "s3"].map(id => ({ id, title: id, step: "passport" }));
    vi.mocked(getEditorialDraft).mockResolvedValue(data);
    const { user } = setup();
    await user.click(await screen.findByText("Источники раздела"));
    const [service, rating, free] = screen.getAllByText("Удалить источник");
    expect(service).toBeDisabled();
    expect(rating).toBeDisabled();
    await user.click(free);
    expect(screen.queryByDisplayValue("s3")).toBeNull();
  });

  it("даёт добавить причину к пустому году и передаёт пояснение до его заполнения", async () => {
    const { user } = setup();
    await user.click(await screen.findByText("Причины пропусков"));
    await user.selectOptions(screen.getByLabelText("Пустое поле"), "book.firstYear");
    await user.selectOptions(screen.getByLabelText("Причина пропуска"), "not_confirmed");
    await user.click(screen.getByText("Добавить причину"));
    fireEvent.change(screen.getByLabelText("Пояснение"), { target: { value: "Не указан год" } });
    await user.click(screen.getByRole("button", { name: /Читательский гид/ }));
    expect(screen.getByLabelText<HTMLTextAreaElement>("Текст запроса").value).toContain("Не указан год");
    await user.click(screen.getByText("Сохранить черновик"));
    await screen.findByText(/Черновик сохранён в/);
    expect(vi.mocked(saveEditorialDraft).mock.calls[0][1].payload.omissions).toEqual([
      { path: "book.firstYear", reason: "not_confirmed", comment: "Не указан год", manual: true },
    ]);
  });
  it("копирует текущее описание в запрос гида, отменяет импорт после ручной правки без потери других полей", async () => {
    const { user } = setup();
    const copy = vi.spyOn(navigator.clipboard, "writeText");
    fireEvent.change(await screen.findByLabelText("Краткое описание"), { target: { value: "Моё описание" } });
    await user.click(screen.getByRole("button", { name: /Читательский гид/ }));
    await user.click(screen.getByText("Скопировать запрос №2"));
    expect(copy.mock.calls[0][0]).toContain("Моё описание");
    const raw = JSON.stringify({ id: "10", guide: { short_hook: "Вопрос", howToRead: null, likes: [], friction: [], before: [] }, sources: [], alerts: [] });
    await user.click(screen.getByText("Вставить ответ"));
    fireEvent.change(screen.getByLabelText("Ответ модели"), { target: { value: raw } });
    await user.click(screen.getByText("Сравнить с черновиком"));
    await user.click(screen.getByText("Применить выбранное (1)"));
    expect(screen.getByLabelText("Вводная фраза")).toHaveValue("Вопрос");
    fireEvent.change(screen.getByLabelText("Как читать"), { target: { value: "Правка после импорта" } });
    await user.click(screen.getByText("Отменить применение"));
    expect(screen.getByLabelText("Вводная фраза")).toHaveValue("");
    expect(screen.getByLabelText("Как читать")).toHaveValue("Правка после импорта");
    expect(saveEditorialDraft).not.toHaveBeenCalled();
    await user.click(screen.getByText("Сохранить черновик"));
    await screen.findByText(/Черновик сохранён в/);
    expect(screen.queryByText("Отменить применение")).toBeNull();
  });

  it("позволяет проверить формат издания и ввести охват источника для последующих запросов", async () => {
    const data = draftFixture();
    data.payload.book.edition = { pages: 123 };
    vi.mocked(getEditorialDraft).mockResolvedValue(data);
    const { user } = setup();
    await user.click(await screen.findByText("Издание и ISBN"));
    await user.selectOptions(screen.getByLabelText("Формат издания"), "print");
    await user.click(screen.getByText("Источники раздела"));
    await user.click(screen.getByText("Добавить источник"));
    fireEvent.change(screen.getByLabelText("Источник"), { target: { value: "Текст" } });
    fireEvent.change(screen.getByLabelText("Ссылка"), { target: { value: "https://example.org/book" } });
    fireEvent.change(screen.getByLabelText("Что изучено"), { target: { value: "Главы 1–2" } });
    await user.click(screen.getByRole("button", { name: /Читательский гид/ }));
    const prompt = screen.getByLabelText<HTMLTextAreaElement>("Текст запроса").value;
    expect(JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1))).toMatchObject({
      materials: [{ title: "Текст", url: "https://example.org/book", scope: "Главы 1–2" }],
      edition: { format: "print", pages: 123 },
    });
    expect(screen.getByText("Скопировать запрос №2")).toBeEnabled();
  });

  it("передаёт источник и тип цитаты в следующий запрос, показывает направление связей и итог смысловых блоков", async () => {
    const data = draftFixture();
    data.payload.characters = [{ key: "a", name: "Отец", relations: [{ to: "b", label: "отец" }] }, { key: "b", name: "Сын" }];
    data.payload.insights = { frameworks: [{ name: "Пирамида", essence: "Объяснение" }] };
    vi.mocked(getEditorialDraft).mockResolvedValue(data);
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: /За страницами книги/ }));
    await user.click(screen.getByText("Добавить цитату"));
    fireEvent.change(screen.getByLabelText("Заголовок цитаты"), { target: { value: "Подпись" } });
    fireEvent.change(screen.getByLabelText("Цитата"), { target: { value: "Текст" } });
    await user.selectOptions(screen.getByLabelText("Вид цитаты 1"), "epigraph");
    await user.click(screen.getByText("Добавить источник цитаты"));
    fireEvent.change(screen.getByLabelText("Название источника 1"), { target: { value: "Сборник" } });
    fireEvent.change(screen.getByLabelText("Адрес источника 1"), { target: { value: "https://example.org/book" } });
    await user.click(screen.getByRole("button", { name: /Смысловые блоки/ }));
    const prompt = screen.getByLabelText<HTMLTextAreaElement>("Текст запроса").value;
    expect(JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1))).toMatchObject({
      usedFacts: [{ quoteKind: "epigraph", sources: [{ title: "Сборник", url: "https://example.org/book" }] }],
    });
    expect(screen.getByText("Пирамида")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Персонажи/ }));
    expect(screen.getByText("Отец → отец → Сын")).toBeInTheDocument();
  });

  it("при отсутствии сети не ставит ручное сохранение в очередь до следующего подключения", async () => {
    vi.mocked(saveEditorialDraft).mockRejectedValueOnce(new Error("Нет сети"));
    const { user } = setup();
    fireEvent.change(await screen.findByLabelText("Название"), { target: { value: "Без сети" } });
    onlineManager.setOnline(false);
    try {
      await user.click(screen.getByRole("button", { name: "К каталогу" }));
      await user.click(await screen.findByText("Сохранить и выйти"));
      expect(await screen.findByText("Не удалось сохранить черновик")).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(screen.getByLabelText("Название")).toHaveValue("Без сети");
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it("пока выполняется сохранение с выходом, повторный выбор и Escape заблокированы", async () => {
    let done!: (result: ReturnType<typeof draftFixture>) => void;
    vi.mocked(saveEditorialDraft).mockReturnValueOnce(new Promise(resolve => { done = resolve; }));
    const { user } = setup();
    fireEvent.change(await screen.findByLabelText("Название"), { target: { value: "Правка" } });
    await user.click(screen.getByRole("button", { name: "К каталогу" }));
    await user.click(await screen.findByText("Сохранить и выйти"));
    expect(screen.getByText("Остаться")).toBeDisabled();
    expect(fireEvent(screen.getByRole("dialog"), new Event("cancel", { cancelable: true }))).toBe(false);
    done(draftFixture(3));
    expect(await screen.findByText("Каталог")).toBeInTheDocument();
  });

  it("не отправляет оценку вне шкалы при переходе в другой раздел", async () => {
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: /Книжный ДНК/ }));
    fireEvent.change(screen.getByLabelText("Темп"), { target: { value: "101" } });
    await user.click(screen.getByRole("button", { name: /Персонажи/ }));
    await user.click(screen.getByText("Сохранить черновик"));
    expect(await screen.findByLabelText("Темп")).toHaveValue(101);
    expect(screen.getByRole("alert")).toHaveTextContent("Темп");
    expect(saveEditorialDraft).not.toHaveBeenCalled();
  });

  it("возвращает к ошибочной ссылке после попытки сохранить из другого раздела", async () => {
    const { user } = setup();
    fireEvent.change(await screen.findByLabelText("Страница издания с обложкой"), { target: { value: "без ссылки" } });
    await user.click(screen.getByRole("button", { name: /Читательский гид/ }));
    await user.click(screen.getByText("Сохранить черновик"));
    expect(await screen.findByLabelText("Страница издания с обложкой")).toHaveValue("без ссылки");
    expect(screen.getByRole("alert")).toHaveTextContent("Страница издания с обложкой");
    expect(saveEditorialDraft).not.toHaveBeenCalled();
  });

  it("разрешает удалить цитату и сдвигает защиту и причины пропусков у оставшихся фактов", async () => {
    const data = draftFixture();
    data.payload.contextChain = [{ title: "А" }, { title: "Б" }];
    data.payload.locks = ["contextChain[0].text", "contextChain[1].title", "book.title"];
    data.payload.omissions = [{ path: "contextChain[1].text", reason: "not_confirmed" }];
    vi.mocked(getEditorialDraft).mockResolvedValue(data);
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: /За страницами книги/ }));
    await user.click(screen.getByText("Добавить цитату"));
    await user.click(screen.getByText("Удалить цитату"));
    expect(screen.getByText("Добавить цитату")).toBeInTheDocument();
    await user.click(screen.getAllByText("Удалить факт")[0]);
    await user.click(screen.getByText("Сохранить черновик"));
    await waitFor(() => expect(saveEditorialDraft).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveEditorialDraft).mock.calls[0][1].payload).toMatchObject({
      contextChain: [{ title: "Б" }], locks: ["contextChain[0].title", "book.title"],
      omissions: [{ path: "contextChain[0].text", reason: "not_confirmed" }],
    });
  });

  it("открывает первый незавершённый шаг, меняет отметки и сохраняет все разделы одной командой", async () => {
    const data = draftFixture();
    data.payload.progress.passport = "processed";
    data.payload.progress.guide = "not_applicable";
    data.payload.dna = { storyFocus: { value: 0 }, pace: { value: 10 }, darkness: { value: 20 },
      emotionalWeight: { value: 40 }, scope: { value: 60 }, complexity: { reason: "Мало данных" } };
    vi.mocked(getEditorialDraft).mockResolvedValue(data);
    const { user } = setup();
    expect(await screen.findByRole("heading", { name: "Книжный ДНК" })).toBeInTheDocument();
    expect(screen.getByLabelText("Статус раздела").querySelectorAll("option")).toHaveLength(5);
    expect(unloadBlocked()).toBe(false);
    await user.click(screen.getByRole("button", { name: "Завершить обработку раздела" }));
    expect(screen.getByRole("button", { name: /Книжный ДНК.*Обработан.*5\/6/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Паспорт книги/ }));
    fireEvent.change(screen.getByLabelText("Название"), { target: { value: "Каштанка. Рассказы" } });
    expect(unloadBlocked()).toBe(true);
    expect(saveEditorialDraft).not.toHaveBeenCalled();
    await user.click(screen.getByText("Сохранить черновик"));
    expect(await screen.findByText(/Черновик сохранён в/)).toBeInTheDocument();
    expect(saveEditorialDraft).toHaveBeenCalledTimes(1);
    expect(vi.mocked(saveEditorialDraft).mock.calls[0][1].payload).toMatchObject({
      book: { title: "Каштанка. Рассказы" }, progress: { dna: "processed" }, dna: data.payload.dna,
      locks: data.payload.locks, characters: data.payload.characters,
    });
    expect(publishEditorialBook).not.toHaveBeenCalled();
    await waitFor(() => expect(unloadBlocked()).toBe(false));
    expect(await readEditorCopy(1, 10)).toBeUndefined();
  });

  it("после ошибки при уходе остаётся в форме с локальной копией, разрешает отменить выход и отказаться от правок", async () => {
    vi.mocked(saveEditorialDraft).mockRejectedValueOnce(new Error("Нет сети"));
    const { user } = setup();
    fireEvent.change(await screen.findByLabelText("Название"), { target: { value: "Локальный текст" } });
    await user.click(screen.getByRole("button", { name: "К каталогу" }));
    await user.click(await screen.findByText("Сохранить и выйти"));
    expect(await screen.findByText(/Не удалось сохранить черновик/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect((await readEditorCopy(1, 10))?.payload.book.title).toBe("Локальный текст");
    expect(screen.getByLabelText("Название")).toHaveValue("Локальный текст");
    await user.click(screen.getByRole("button", { name: "К каталогу" }));
    await user.click(await screen.findByText("Остаться"));
    await user.click(screen.getByRole("button", { name: "К каталогу" }));
    await user.click(await screen.findByText("Выйти без сохранения"));
    expect(await screen.findByText("Каталог")).toBeInTheDocument();
    expect(await readEditorCopy(1, 10)).toBeUndefined();
  });

  it("предупреждает о более новой версии, восстанавливает только по выбору без записи и показывает отличия", async () => {
    const payload = draftFixture().payload;
    payload.book.title = "Из копии";
    await writeEditorCopy(1, 10, { payload, expectedVersion: 1 });
    const { user } = setup();
    expect(await screen.findByText(/Серверная версия изменилась/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Название")).toBeNull();
    await user.click(screen.getByText("Восстановить изменения"));
    expect(await screen.findByLabelText("Название")).toHaveValue("Из копии");
    expect(saveEditorialDraft).not.toHaveBeenCalled();
    await user.click(screen.getByText("Сравнить версии"));
    expect(await screen.findByText("Каштанка")).toBeInTheDocument();
    await user.click(screen.getByText("Открыть сохранённую версию"));
    expect(await screen.findByLabelText("Название")).toHaveValue("Каштанка");
    expect(saveEditorialDraft).not.toHaveBeenCalled();
    expect(await readEditorCopy(1, 10)).toBeUndefined();
  });

  it("даёт выбрать копию из двух окон и не удаляет остальные при сохранении выбранной", async () => {
    for (const title of ["Окно А", "Окно Б"]) {
      const payload = draftFixture().payload;
      payload.book.title = title;
      await writeEditorCopy(1, 10, { payload, expectedVersion: 2 }, title);
    }
    const { user } = setup();
    await user.selectOptions(await screen.findByLabelText("Локальная копия"), "Окно Б");
    await user.click(screen.getByText("Восстановить изменения"));
    expect(await screen.findByLabelText("Название")).toHaveValue("Окно Б");
    await user.click(screen.getByText("Сохранить черновик"));
    await screen.findByText(/Черновик сохранён в/);
    await waitFor(async () => expect((await readEditorCopy(1, 10))?.payload.book.title).toBe("Окно А"));
  });

  it("при 409 перечитывает сервер по запросу и требует явного решения перед повторной записью", async () => {
    vi.mocked(saveEditorialDraft).mockRejectedValueOnce(new ApiRequestError("conflict", "Изменено", 409));
    const { user } = setup();
    fireEvent.change(await screen.findByLabelText("Название"), { target: { value: "Моя версия" } });
    await user.click(screen.getByText("Сохранить черновик"));
    const next = draftFixture(3);
    next.payload.book.title = "Чужая правка";
    vi.mocked(getEditorialDraft).mockResolvedValue(next);
    await user.click(await screen.findByText("Сравнить версии"));
    expect(await screen.findByText("Чужая правка")).toBeInTheDocument();
    await user.click(screen.getByText("Оставить мою версию"));
    expect(saveEditorialDraft).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "К каталогу" }));
    await user.click(await screen.findByText("Сохранить и выйти"));
    expect(await screen.findByText("Каталог")).toBeInTheDocument();
    expect(vi.mocked(saveEditorialDraft).mock.calls[1][1]).toMatchObject({ expectedVersion: 3, payload: { book: { title: "Моя версия" } } });
  });

  it("редактирует все разделы без потери служебных данных и записывает только адрес загруженной обложки", async () => {
    vi.mocked(uploadBookCover).mockResolvedValue({ coverImageUrl: "/cover.webp" });
    const { user } = setup();
    await user.upload(await screen.findByLabelText("Загрузить обложку"), new File(["test"], "image.jpg", { type: "image/jpeg" }));
    await screen.findByRole("img", { name: "Обложка книги" });
    await user.click(screen.getByRole("button", { name: "Закрепить значение: Название" }));
    for (const [section, action, field, value] of [
      [/Читательский гид/, "", "Как читать", "Вслух"],
      [/Книжный ДНК/, "", "Темп", "50"],
      [/За страницами книги/, "Добавить факт", "Текст факта", "Факт"],
      [/Смысловые блоки/, "Добавить термин", "Термин", "Понятие"],
      [/Персонажи/, "", "Имя", "Тётка"],
      [/Независимая проверка/, "", "Заметки редактора", "Сверить"],
    ] as const) {
      await user.click(screen.getByRole("button", { name: section }));
      if (action) await user.click(screen.getByText(action));
      fireEvent.change(screen.getByLabelText(field), { target: { value } });
    }
    await user.click(screen.getByText("Сохранить черновик"));
    await waitFor(() => expect(saveEditorialDraft).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveEditorialDraft).mock.calls[0][1].payload).toMatchObject({
      cover: { coverImageUrl: "/cover.webp" }, locks: ["book.edition.isbn", "book.title"], guide: { howToRead: "Вслух" },
      dna: { pace: { value: 50 } }, contextChain: [{ text: "Факт" }], insights: { terms: [{ term: "Понятие" }] },
      characters: [{ key: "dog", name: "Тётка", privateAliases: ["Тётка"] }], notes: ["Сверить"],
    });
  });
});

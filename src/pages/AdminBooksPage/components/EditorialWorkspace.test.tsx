import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiRequestError } from "@/lib/api-client";
import { listAdminAuthors } from "@/lib/adminAuthorsApi";
import { createAdminSeries, listAdminSeries } from "@/lib/seriesApi";
import { getEditorialDraft, saveEditorialDraft, publishEditorialBook, uploadBookCover } from "@/lib/adminBooksApi";
import { clearEditorCopies, readEditorCopy, writeEditorCopy } from "@/lib/editorialRecovery";
import { draftFixture } from "../editorial/fixtures.test-utils";
import { reportFor, issue, reviewForm } from "../editorial/review.test-utils";
import { buildReviewSnapshot } from '../editorial/reviewSnapshot';
import { importReview, reviewOverview } from '../editorial/review';
import { applyCorrections } from '../editorial/reviewActions';
import EditorialWorkspace from "./EditorialWorkspace";

vi.mock("@/lib/adminBooksApi", () => ({ getEditorialDraft: vi.fn(), saveEditorialDraft: vi.fn(), publishEditorialBook: vi.fn(), uploadBookCover: vi.fn() }));
vi.mock("@/hooks/useAuthContext", () => ({ useAuth: () => ({ user: { userId: 1, role: "admin" } }) }));
vi.mock("@/lib/seriesApi", () => ({ listAdminSeries: vi.fn(), createAdminSeries: vi.fn() }));
vi.mock("@/lib/adminAuthorsApi", () => ({ listAdminAuthors: vi.fn() }));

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

const preview = {
  status: 'review' as const, current: { id: 10, title: 'Рассказ', slug: 'rasskaz', coverImageUrl: '', publishedYear: null,
    author: 'Автор', status: 'draft', hasDraft: true, conflicts: [], canSeparate: false, rating: null },
  token: 'first', warnings: [], duplicates: [],
  preview: { notices: [], guide: true, dna: false, insights: 0, characters: 0, relations: 0, facts: 2, quotes: 1, excludedFacts: [] },
};

describe('Финальная проверка', () => {
  it('без проверки №7 разрешает подтвердить выбранные факты и исключить остальные без удаления', async () => {
    const payload = reviewForm();
    payload.sources = [];
    payload.contextChain = [{ title: 'Сюжет', text: 'Версия автора', icon: 'menu_book' },
      { title: 'Архив', text: 'Выдержка', icon: 'history_edu' }];
    vi.mocked(getEditorialDraft).mockResolvedValue({ ...draftFixture(), payload });
    const notices = [{ message: 'Goodreads: лучше указать первоисточник' }, { message: 'Нет проверки №7' }];
    const publish = vi.mocked(publishEditorialBook)
      .mockResolvedValueOnce({ ...preview, preview: { ...preview.preview, notices, quotes: 0 } })
      .mockResolvedValueOnce({ ...preview, token: 'revised', preview: { ...preview.preview, notices, quotes: 0, facts: 1, excludedFacts: ['Архив'] } })
      .mockResolvedValueOnce({ status: 'published', slug: 'rasskaz', bookId: 10, version: 3, warnings: [], affectedTierListIds: [] });
    const { user } = setup();
    await user.click(await screen.findByText('Опубликовать'));
    expect(await screen.findByText(/Goodreads:/)).toBeVisible();
    expect(screen.getByText(/только для этой публикации/i)).toBeVisible();
    expect(screen.getByRole('group', { name: 'Проверка перед публикацией' }).querySelectorAll('input[type="checkbox"]')).toHaveLength(2);
    expect(screen.getByText('Подтвердить публикацию')).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: 'Публиковать: Сюжет' })).toBeChecked();
    await user.click(screen.getByRole('checkbox', { name: 'Публиковать: Архив' }));
    expect(await screen.findByText(/Факты: 1 · Цитаты: 0/)).toBeVisible();
    expect(screen.getByRole('checkbox', { name: 'Публиковать: Архив' })).not.toBeChecked();
    expect(screen.queryByText(/нет подтверждения №7/i)).toBeNull();
    const edited = publish.mock.calls[1][1];
    expect(edited.preview).toBe(true);
    expect(edited.payload.contextChain).toEqual([payload.contextChain[0], { ...payload.contextChain[1], hidden: true }]);
    expect(edited.payload.progress).toEqual(payload.progress);
    await user.click(screen.getByText('Подтвердить публикацию'));
    expect(await screen.findByText('Книга опубликована')).toBeVisible();
    expect(publish.mock.calls[2][1]).toMatchObject({ payload: edited.payload, confirmation: { token: 'revised' } });
  });
  it('не публикует по псевдониму без выбора и сбрасывает решение при изменении списка кандидатов', async () => {
    const payload = reviewForm();
    payload.characters = [{ key: 'hero', name: 'Май', role: 'main', description: 'В этом томе' }];
    vi.mocked(getEditorialDraft).mockResolvedValue({ ...draftFixture(), payload });
    const person = { id: 42, name: 'Майкл', universeSlug: 'night', match: 'alias' as const,
      otherSeries: false, otherAuthor: false, bookCount: 0, books: [] };
    const match = { key: 'hero', name: 'Май', position: 1, summary: 'В этом томе', universeSlug: null, automaticId: null, candidates: [person] };
    const publish = vi.mocked(publishEditorialBook)
      .mockResolvedValueOnce({ ...preview, preview: { ...preview.preview, characterMatches: [match] } })
      .mockResolvedValueOnce({ ...preview, token: 'next', preview: { ...preview.preview, characterMatches: [
        { ...match, candidates: [person, { ...person, id: 55 }] },
      ] } });
    const { user } = setup();
    await user.click(await screen.findByText('Опубликовать'));
    expect(await screen.findByText(/Совпал псевдоним/)).toBeVisible();
    expect(screen.queryByText(/Блокирующих ошибок нет/)).toBeNull();
    expect(screen.getByText('Подтвердить публикацию')).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Связать: Майкл (№42)' }));
    await user.click(screen.getByText('Подтвердить публикацию'));
    expect(await screen.findByRole('radio', { name: 'Связать: Майкл (№55)' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Связать: Майкл (№42)' })).not.toBeChecked();
    expect(screen.getByText('Подтвердить публикацию')).toBeDisabled();
    expect(publish.mock.calls[1][1]).toMatchObject({ payload, confirmation: {
      token: 'first', duplicates: [], characters: [{ key: 'hero', characterId: 42 }],
    } });
  });
  it('показывает адрес и автора каталожного цикла и оставляет старую ссылку доступной только для сверки', async () => {
    const payload = reviewForm();
    payload.book.ratings = [{ site: 'LiveLib', score: 4, scale: 5, count: 27, url: 'https://example.org/legacy' }];
    vi.mocked(getEditorialDraft).mockResolvedValue({ ...draftFixture(), payload });
    const series = { name: 'Тёмная Башня', slug: 'tower', author: { id: 4, name: 'Стивен Кинг' } };
    vi.mocked(publishEditorialBook).mockResolvedValue({ ...preview, preview: { ...preview.preview, series } });
    const { user } = setup();
    await user.click(await screen.findByText('Опубликовать'));
    const panel = within(await screen.findByRole('group', { name: 'Проверка перед публикацией' }));
    expect(panel.getByRole('link', { name: 'Тёмная Башня' })).toHaveAttribute('href', '/series/tower');
    expect(panel.getByText(/№1 · Стивен Кинг/)).toBeVisible();
    expect(panel.getByRole('link', { name: 'LiveLib' })).toHaveAttribute('href', 'https://example.org/legacy');
    expect(within(panel.getByLabelText('Решение по оценке LiveLib')).getByText('Подтверждаю оценку')).toBeDisabled();
  });
  it('переносит только актуальные изменения в запрос №7, не публикуя и не теряя правки', async () => {
    const payload = reviewForm();
    const snapshot = buildReviewSnapshot(10, payload, [], 'v1');
    const form = importReview({ ...payload, reviews: [{ snapshot }] }, reportFor(snapshot, [issue('guide.howToRead', 'Вслух', 'Молча')]));
    const data = applyCorrections(form, 10, [{ row: reviewOverview(form, 10).issues[0] }]);
    data.book.firstYear = 1920;
    vi.mocked(getEditorialDraft).mockResolvedValue({ ...draftFixture(), payload: data });
    vi.mocked(publishEditorialBook).mockResolvedValue(preview);
    const { user } = setup();
    await user.click(await screen.findByText('Опубликовать'));
    const panel = within(await screen.findByRole('group', { name: 'Проверка перед публикацией' }));
    expect(panel.getByText('Исправлено по результатам проверки')).toBeVisible();
    expect(panel.getByText('Как читать')).toBeVisible();
    expect(panel.getByText('Изменено после проверки')).toBeVisible();
    await user.click(panel.getByRole('button', { name: 'Перепроверить изменения' }));
    expect(await screen.findByLabelText('Отчёт проверки')).toBeVisible();
    const prompt = (screen.getByLabelText('Промпт проверки') as HTMLTextAreaElement).value;
    expect(await navigator.clipboard.readText()).toBe(prompt);
    expect(prompt).toContain('Молча');
    expect(screen.queryByText('Подтвердить публикацию')).toBeNull();
    expect(publishEditorialBook).toHaveBeenCalledTimes(1);
    await user.click(screen.getByText('Сохранить черновик'));
    await waitFor(() => expect(unloadBlocked()).toBe(false));
    const saved = vi.mocked(saveEditorialDraft).mock.calls[0][1].payload;
    expect(saved.reviews?.at(-1)?.snapshot.focus).toEqual(['book.firstYear', 'guide.howToRead']);
    expect(saved.reviews).toHaveLength(2);
  });

  it('проверяет без публикации, даёт подтвердить площадку и отправляет решение только со свежим подтверждением', async () => {
    const payload = reviewForm();
    payload.book.ratings = [
      { site: 'LiveLib', score: 4, scale: 5, count: 37, ref: 's1' },
      { site: 'ЛитРес', score: 4.7, scale: 5, count: null, ref: 's1' },
      { site: 'MyBook', score: 3, scale: 5, count: 50, ref: 's2' },
      { site: 'Рецензии', score: 3, scale: 5, count: 50, ref: 's1' },
    ];
    vi.mocked(getEditorialDraft).mockResolvedValue({ ...draftFixture(), payload });
    const publish = vi.mocked(publishEditorialBook);
    publish.mockResolvedValueOnce(preview).mockResolvedValueOnce({ ...preview, token: 'next', current: { ...preview.current,
      rating: { value: 8, votes: 37, platforms: [{ key: 'livelib', label: 'LiveLib', normalized: 8, score: 4, scale: 5, votes: 37 }] } } })
      .mockResolvedValueOnce({ status: 'published', slug: 'rasskaz', bookId: 10, version: 3, warnings: [], affectedTierListIds: [] });
    const { user } = setup();
    await user.click(await screen.findByText('Опубликовать'));
    const panel = within(await screen.findByRole('group', { name: 'Проверка перед публикацией' }));
    expect(publish.mock.calls[0][1]).toMatchObject({ preview: true });
    expect(panel.getByText(/Внешняя оценка не появится/)).toBeVisible();
    expect(panel.getByRole('link', { name: 'LiveLib' })).toHaveAttribute('href', 'https://example.org/work');
    expect(panel.getByText(/Нет точного числа оценок/)).toBeVisible();
    expect(panel.getByText(/Нет прочитанного источника/)).toBeVisible();
    expect(panel.getByText(/Площадка не участвует/)).toBeVisible();
    expect(within(panel.getByLabelText('Решение по оценке ЛитРес')).getByText('Подтверждаю оценку')).toBeDisabled();
    await user.selectOptions(panel.getByLabelText('Решение по оценке LiveLib'), 'confirmed');
    expect(await screen.findByText(/Внешняя оценка: 8,0 из 10/)).toBeVisible();
    const next = publish.mock.calls[1][1];
    expect(next).toMatchObject({ preview: true, payload: { decisions: [{ action: 'confirmed', path: 'book.ratings[0]', comment: expect.stringContaining('37') }] } });
    expect(next.confirmation).toBeUndefined();
    await user.click(screen.getByText('Подтвердить публикацию'));
    expect(await screen.findByText('Книга опубликована')).toBeVisible();
    expect(publish.mock.calls[2][1]).toEqual({ expectedVersion: 2, payload: next.payload, confirmation: { token: 'next', duplicates: [] } });
  });

  it('при создании автора и цикла в финале передаёт обе связи в повторную проверку без публикации', async () => {
    const payload = reviewForm();
    payload.book.authors = ['Пенелопа Дуглас'];
    payload.book.authorId = null;
    payload.book.authorIds = [];
    payload.book.series = { name: 'Ночь дьявола', number: 1, role: 'main' };
    vi.mocked(getEditorialDraft).mockResolvedValue({ ...draftFixture(), payload });
    vi.mocked(listAdminAuthors).mockResolvedValue({ authors: [], total: 0, page: 1, pageSize: 100 });
    vi.mocked(listAdminSeries).mockResolvedValue({ items: [], total: 0, limit: 10, page: 1 });
    vi.mocked(createAdminSeries).mockResolvedValue({ id: 7, name: 'Ночь дьявола', slug: 'noch-dyavola', authorId: 19,
      author: { id: 19, name: 'Пенелопа Дуглас', slug: 'penelopa-duglas' }, description: null, coverImageUrl: null, updatedAt: '', createdAt: '' });
    const publish = vi.mocked(publishEditorialBook).mockResolvedValueOnce(preview).mockResolvedValueOnce({ ...preview, token: 'new' });
    const { user } = setup();
    await user.click(await screen.findByText('Опубликовать'));
    const panel = within(await screen.findByRole('group', { name: 'Проверка перед публикацией' }));
    await user.click(panel.getByText('Найти или создать цикл'));
    await user.click(await panel.findByRole('button', { name: /Создать автора и цикл/ }));
    await waitFor(() => expect(publish).toHaveBeenCalledTimes(2));
    expect(publish.mock.calls[1][1]).toMatchObject({ preview: true, payload: { book: {
      authorId: 19, authorIds: [19], series: { id: 7, number: 1, role: 'main' },
    } } });
    expect(publish.mock.calls[1][1].confirmation).toBeUndefined();
    expect(await screen.findByText('Подтвердить публикацию')).toBeEnabled();
  });

  it('привязывает существующий цикл прямо в финале и повторяет проверку с прежним номером', async () => {
    const payload = reviewForm();
    payload.book.series = { name: 'Башня', number: 1 };
    vi.mocked(getEditorialDraft).mockResolvedValue({ ...draftFixture(), payload });
    vi.mocked(listAdminSeries).mockResolvedValue({ items: [{ id: 8, name: 'Башня', slug: 'bashnya', authorId: 19,
      description: null, author: null, coverImageUrl: null, updatedAt: '', createdAt: '' }], total: 1, limit: 20, page: 1 });
    vi.mocked(publishEditorialBook).mockResolvedValueOnce({ ...preview, preview: { ...preview.preview, notices: [{ message: 'Цикл не привязан к каталогу' }] } })
      .mockResolvedValueOnce({ ...preview, token: 'new' });
    const { user } = setup();
    await user.click(await screen.findByText('Опубликовать'));
    const panel = within(await screen.findByRole('group', { name: 'Проверка перед публикацией' }));
    await user.click(panel.getByText('Найти или создать цикл'));
    await user.click(await panel.findByRole('button', { name: 'Связать: Башня (№8)' }));
    await waitFor(() => expect(publishEditorialBook).toHaveBeenCalledTimes(2));
    expect(vi.mocked(publishEditorialBook).mock.calls[1][1]).toMatchObject({ preview: true, payload: { book: { series: { id: 8, name: 'Башня', number: 1 } } } });
    expect(await screen.findByText('Подтвердить публикацию')).toBeEnabled();
  });

  it('не смешивает важные предупреждения с историей, сохраняет повторы и ссылки в подробностях', async () => {
    const payload = reviewForm();
    payload.alerts = { passport: ['Старая проверка (https://example.org/check).', 'Важно: Ранее не найдено.'],
      guide: ['Старая проверка (https://example.org/check).'], dna: ['Нет полного текста.'],
      chain: ['Сведения об архиве'], insights: ['Библиография'], characters: ['Старое имя героя'] };
    const snapshot = buildReviewSnapshot(10, payload, [], 'v1');
    const report = JSON.parse(reportFor(snapshot));
    report.alerts = ['Важно: Нужна сверка.', 'Справка: Источник теперь доступен.', 'Важно: Нужна сверка.'];
    const data = importReview({ ...payload, reviews: [{ snapshot }] }, JSON.stringify(report));
    vi.mocked(getEditorialDraft).mockResolvedValue({ ...draftFixture(), payload: data });
    vi.mocked(publishEditorialBook).mockResolvedValue({ ...preview, warnings: ['Сырой журнал', 'После проверки изменились: dna.complexity'],
      preview: { ...preview.preview, excludedFacts: ['История о печати'], notices: [{ message: 'Нужна сверка.' }, { message: 'Нужна сверка.' },
        { path: 'book.edition.year', message: 'Сверьте год издания' }] } });
    const { user } = setup();
    await user.click(await screen.findByText('Опубликовать'));
    const panel = within(await screen.findByRole('group', { name: 'Проверка перед публикацией' }));
    expect(panel.getByText('Нужна сверка.')).toBeVisible();
    expect(panel.getByText(/Издание · Год: Сверьте год издания/)).toBeVisible();
    expect(panel.queryByText(/Сырой журнал|dna\.complexity/)).toBeNull();
    expect(panel.getByText('Содержание публикации')).toBeVisible();
    expect(panel.getByText(/Факты: 2 · Цитаты: 1/)).toBeVisible();
    expect(panel.getByText('Не попадёт в публикацию')).toBeVisible();
    expect(panel.getByText(/История о печати/)).toBeVisible();
    expect(panel.getByText('Важно: Ранее не найдено.')).not.toBeVisible();
    expect(panel.getByText(/Источник теперь доступен/)).not.toBeVisible();
    await user.click(panel.getByText(/Итоговые замечания проверки №7/));
    expect(panel.getByText(/Источник теперь доступен/)).toBeVisible();
    expect(panel.getAllByText('Важно: Нужна сверка.')).toHaveLength(2);
    await user.click(panel.getByText(/История проверок и источники/));
    for (const n of [1, 2, 3, 4, 5, 6]) expect(panel.getByText(new RegExp(`^№${n} ·`))).toBeVisible();
    const links = panel.getAllByRole('link', { name: 'https://example.org/check' });
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute('href', 'https://example.org/check');
    expect(links[0]).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('показывает блокирующие ошибки отдельно от предупреждений и переводит пути', async () => {
    vi.mocked(publishEditorialBook).mockRejectedValueOnce(new ApiRequestError('VALIDATION_ERROR', 'Адрес книги уже занят; card[0].book.title: Поле не заполнено', 422));
    const { user } = setup();
    await user.click(await screen.findByText('Опубликовать'));
    const error = within(await screen.findByRole('alert'));
    expect(error.getByText('Публикация заблокирована')).toBeVisible();
    expect(error.getByText('Название: Поле не заполнено')).toBeVisible();
    expect(screen.queryByText('Подтвердить публикацию')).toBeNull();
  });
});

describe("Рабочее место редактора", () => {
  it('создаёт цикл с первым автором книги и сохраняет связь, не меняя номер и роль', async () => {
    const payload = reviewForm();
    payload.book.authorIds = [19];
    payload.book.series = { name: 'Башня', number: 2, role: 'main', originalName: 'Tower' };
    vi.mocked(getEditorialDraft).mockResolvedValue({ ...draftFixture(), payload });
    vi.mocked(listAdminSeries).mockResolvedValue({ items: [], total: 0, limit: 10, page: 1 });
    vi.mocked(createAdminSeries).mockResolvedValue({ id: 7, name: 'Башня', slug: 'bashnya', authorId: 19,
      description: null, author: null, coverImageUrl: null, updatedAt: '', createdAt: '' });
    const { user } = setup();
    await user.click(await screen.findByText('Другие названия, цикл и теги'));
    await user.click(screen.getByText('Найти или создать цикл'));
    expect(createAdminSeries).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('button', { name: 'Создать цикл «Башня»' }));
    expect(createAdminSeries).toHaveBeenCalledWith({ name: 'Башня', authorId: 19, findOrCreate: true });
    expect(await screen.findByText(/Цикл привязан · №7/)).toBeVisible();
    await user.click(screen.getByText('Сохранить черновик'));
    expect(vi.mocked(saveEditorialDraft).mock.calls[0][1].payload.book.series).toEqual({ ...payload.book.series, id: 7 });
    await waitFor(() => expect(unloadBlocked()).toBe(false));
  });

  it('создаёт автора и цикл только по кнопке и сохраняет оба ID, соавтора и номер тома в черновике', async () => {
    const payload = reviewForm();
    payload.book.authors = ['Пенелопа Дуглас', 'Соавтор'];
    payload.book.authorId = null;
    payload.book.authorIds = [null, 23];
    payload.book.series = { name: 'Ночь дьявола', number: 1, role: 'main' };
    vi.mocked(getEditorialDraft).mockResolvedValue({ ...draftFixture(), payload });
    vi.mocked(listAdminSeries).mockResolvedValue({ items: [], total: 0, limit: 10, page: 1 });
    vi.mocked(listAdminAuthors).mockResolvedValue({ authors: [], total: 0, page: 1, pageSize: 100 });
    vi.mocked(createAdminSeries).mockResolvedValue({ id: 7, name: 'Ночь дьявола', slug: 'noch-dyavola', authorId: 19,
      author: { id: 19, name: 'Пенелопа Дуглас', slug: 'penelopa-duglas' }, description: null, coverImageUrl: null, updatedAt: '', createdAt: '' });
    const { user, client } = setup();
    client.setQueryData(['admin', 'series', ''], []);
    client.setQueryData(['admin', 'authors', '', 1, false], []);
    await user.click(await screen.findByText('Другие названия, цикл и теги'));
    await user.click(screen.getByText('Найти или создать цикл'));
    const create = await screen.findByRole('button', { name: /Создать автора и цикл/ });
    expect(screen.getByText(/«Пенелопа Дуглас»/)).toBeVisible();
    expect(createAdminSeries).not.toHaveBeenCalled();
    await user.click(create);
    expect(createAdminSeries).toHaveBeenCalledWith({ name: 'Ночь дьявола', authorName: 'Пенелопа Дуглас', findOrCreate: true });
    expect(await screen.findByText(/Цикл привязан · №7/)).toBeVisible();
    expect(client.getQueryState(['admin', 'series', ''])?.isInvalidated).toBe(true);
    expect(client.getQueryState(['admin', 'authors', '', 1, false])?.isInvalidated).toBe(true);
    await user.click(screen.getByText('Сохранить черновик'));
    expect(vi.mocked(saveEditorialDraft).mock.calls[0][1].payload.book).toMatchObject({
      authorId: 19, authorIds: [19, 23], authors: ['Пенелопа Дуглас', 'Соавтор'],
      series: { id: 7, name: 'Ночь дьявола', number: 1, role: 'main' },
    });
    expect(publishEditorialBook).not.toHaveBeenCalled();
    await waitFor(() => expect(unloadBlocked()).toBe(false));
  });

  it('не привязывает цикл без автора, если сервер вернул неполную пару', async () => {
    const payload = reviewForm();
    payload.book.authorId = null;
    payload.book.authorIds = [null];
    payload.book.series = { name: 'Башня', number: 1 };
    vi.mocked(getEditorialDraft).mockResolvedValue({ ...draftFixture(), payload });
    vi.mocked(listAdminSeries).mockResolvedValue({ items: [], total: 0, limit: 10, page: 1 });
    vi.mocked(listAdminAuthors).mockResolvedValue({ authors: [], total: 0, page: 1, pageSize: 100 });
    vi.mocked(createAdminSeries).mockResolvedValue({ id: 7, name: 'Башня', slug: 'bashnya', authorId: null,
      description: null, author: null, coverImageUrl: null, updatedAt: '', createdAt: '' });
    const { user } = setup();
    await user.click(await screen.findByText('Другие названия, цикл и теги'));
    await user.click(screen.getByText('Найти или создать цикл'));
    await user.click(await screen.findByRole('button', { name: /Создать автора и цикл/ }));
    expect(await screen.findByText(/Сервер не вернул автора/)).toBeVisible();
    expect(screen.queryByText(/Цикл привязан/)).toBeNull();
    expect(screen.getByLabelText('Номер в цикле')).toHaveValue(1);
  });

  it('после ошибки поиска автора предлагает повторить, а при нескольких совпадениях ждёт ручной привязки', async () => {
    const payload = reviewForm();
    payload.book.authorId = null;
    payload.book.authorIds = [null];
    payload.book.series = { name: 'Башня', number: 1 };
    vi.mocked(getEditorialDraft).mockResolvedValue({ ...draftFixture(), payload });
    vi.mocked(listAdminSeries).mockResolvedValue({ items: [], total: 0, limit: 10, page: 1 });
    vi.mocked(listAdminAuthors).mockRejectedValueOnce(new Error('Сбой поиска')).mockResolvedValue({
      authors: [{ id: 19, name: 'Автор' }, { id: 20, name: 'АВТОР' }], total: 2, pageSize: 100,
    } as Awaited<ReturnType<typeof listAdminAuthors>>);
    const { user } = setup();
    await user.click(await screen.findByText('Другие названия, цикл и теги'));
    await user.click(screen.getByText('Найти или создать цикл'));
    const retry = await screen.findByRole('button', { name: 'Повторить поиск автора' });
    expect(screen.queryByRole('button', { name: /Создать автора и цикл/ })).toBeNull();
    await user.click(retry);
    expect(await screen.findByText(/Сначала привяжите автора/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /Создать (автора и )?цикл/ })).toBeNull();
    expect(createAdminSeries).not.toHaveBeenCalled();
  });

  it('показывает найденный цикл и позволяет привязать его без создания дубля', async () => {
    const payload = reviewForm();
    payload.book.series = { name: 'Башня', number: 1 };
    vi.mocked(getEditorialDraft).mockResolvedValue({ ...draftFixture(), payload });
    vi.mocked(listAdminSeries).mockResolvedValue({ items: [{ id: 9, name: 'БАШНЯ', slug: 'bashnya', authorId: 19,
      description: null, author: { id: 19, name: 'Автор', slug: 'avtor' }, coverImageUrl: null, updatedAt: '', createdAt: '' }], total: 1, limit: 10, page: 1 });
    const { user } = setup();
    await user.click(await screen.findByText('Другие названия, цикл и теги'));
    await user.click(screen.getByText('Найти или создать цикл'));
    const select = await screen.findByRole('button', { name: 'Связать: БАШНЯ (№9)' });
    expect(screen.queryByText(/Создать цикл «/)).toBeNull();
    await user.click(select);
    expect(screen.getByText(/Цикл привязан · №9/)).toBeVisible();
    expect(createAdminSeries).not.toHaveBeenCalled();
  });

  it('для автора без привязки предлагает единственное точное совпадение и не теряет форму при ошибке создания', async () => {
    const payload = reviewForm();
    payload.book.authorId = null;
    payload.book.series = { name: 'Башня', number: 2 };
    vi.mocked(getEditorialDraft).mockResolvedValue({ ...draftFixture(), payload });
    vi.mocked(listAdminSeries).mockResolvedValue({ items: [], total: 0, limit: 10, page: 1 });
    vi.mocked(listAdminAuthors).mockResolvedValue({ authors: [{ id: 15, name: 'Автор' }], total: 1, pageSize: 20 } as Awaited<ReturnType<typeof listAdminAuthors>>);
    vi.mocked(createAdminSeries).mockRejectedValue(new Error('Нет связи'));
    const { user } = setup();
    await user.click(await screen.findByText('Другие названия, цикл и теги'));
    await user.click(screen.getByText('Найти или создать цикл'));
    expect(await screen.findByText(/Автор цикла: Автор · №15/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Создать цикл «Башня»' }));
    expect(createAdminSeries).toHaveBeenCalledWith({ name: 'Башня', authorId: 15, findOrCreate: true });
    expect(await screen.findByText(/Не удалось создать цикл/)).toBeVisible();
    expect(screen.getByLabelText('Номер в цикле')).toHaveValue(2);
    expect(screen.getByText('Опубликовать')).toBeEnabled();
  });

  it.each([["insights", /Смысловые блоки/], ["characters", /Персонажи/]] as const)("после импорта %s оставляет на виду только важные замечания", async (section, name) => {
    const draft = draftFixture();
    draft.payload.alerts = { [section]: ["Важно: Сверьте перевод.", "Справка: Доступна первая глава."] };
    vi.mocked(getEditorialDraft).mockResolvedValue(draft);
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name }));
    expect(screen.getByText("Сверьте перевод.")).toBeVisible();
    expect(screen.getByText("Справка: Доступна первая глава.")).not.toBeVisible();
    await user.click(screen.getByText(/Подробности проверки/));
    expect(screen.getByText("Справка: Доступна первая глава.")).toBeVisible();
  });

  it("в гиде сворачивает служебные замечания, оставляя на виду решение редактора", async () => {
    const draft = draftFixture();
    draft.payload.alerts = { guide: ["Важно: Сверьте возраст героя.", "Справка: прочитаны главы 1–3."] };
    vi.mocked(getEditorialDraft).mockResolvedValue(draft);
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: /Читательский гид/ }));
    expect(screen.getByText("Сверьте возраст героя.")).toBeVisible();
    const note = screen.getByText("Справка: прочитаны главы 1–3.");
    expect(note).not.toBeVisible();
    await user.click(screen.getByText(/Подробности проверки гида/));
    expect(note).toBeVisible();
  });

  it("после применения паспорта оставляет решение на виду, а подробности поиска сворачивает", async () => {
    const draft = draftFixture();
    draft.payload.alerts = { passport: ["Важно: Сверить переводчика.", "Охват: проверено два каталога."] };
    vi.mocked(getEditorialDraft).mockResolvedValue(draft);
    const { user } = setup();
    expect(await screen.findByText("Сверить переводчика.")).toBeVisible();
    const note = screen.getByText("Охват: проверено два каталога.");
    expect(note).not.toBeVisible();
    await user.click(screen.getByText(/Подробности проверки паспорта/));
    expect(note).toBeVisible();
  });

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

  it("не показывает и не требует источники персонажа", async () => {
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: /Персонажи/ }));
    expect(screen.queryByText("Источники персонажа")).toBeNull();
    await user.click(screen.getByText("Добавить персонажа"));
    fireEvent.change(screen.getAllByLabelText("Имя").at(-1)!, { target: { value: "Новый герой" } });
    await user.click(screen.getByText("Сохранить черновик"));
    await waitFor(() => expect(saveEditorialDraft).toHaveBeenCalled());
    const added = vi.mocked(saveEditorialDraft).mock.calls[0][1].payload.characters?.at(-1);
    expect(added).toMatchObject({ name: "Новый герой" });
    expect(added).not.toHaveProperty("sources");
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

  it("меняет значок в черновике, оставляет длинный заголовок целым и сворачивает заметки №4", async () => {
    const data = draftFixture();
    const title = "Для глав о прошлом пришлось искать другой голос Рики";
    const first = { icon: "history_edu", title, text: "Героиня меняется." };
    const second = { icon: "person", title: "Об авторе", text: "Однажды…" };
    data.payload.contextChain = [first, second];
    data.payload.alerts = { chain: ["Справка: текст интервью", "Важно: Сверить имя"] };
    vi.mocked(getEditorialDraft).mockResolvedValue(data);
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: /За страницами книги/ }));
    expect(screen.getByText(/52 знака.*35/)).toBeVisible();
    expect(screen.getByText("Справка: текст интервью").closest("details")).not.toHaveAttribute("open");
    expect(screen.getByText("Сверить имя")).toBeVisible();
    await user.selectOptions(screen.getByLabelText(`Значок: ${title}`), "movie");
    expect(screen.getByText("Для страницы автора")).toBeVisible();
    expect(screen.getByLabelText("Значок: Об авторе").querySelector('option[value="movie"]')).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Предпросмотр фактов" }));
    expect(screen.getByRole("heading", { name: title })).toBeVisible();
    expect(screen.queryByText(/только факты, подтверждённые/i)).toBeNull();
    await user.click(screen.getByText("Сохранить черновик"));
    await waitFor(() => expect(saveEditorialDraft).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveEditorialDraft).mock.calls[0][1].payload.contextChain).toEqual([{ ...first, icon: "movie" }, second]);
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

  it.each([
    ["cover.avif", "image/avif"],
    ["cover.gif", "image/gif"],
    ["cover.tiff", "image/tiff"],
  ])("показывает загруженную обложку после выбора %s", async (name, type) => {
    vi.mocked(uploadBookCover).mockResolvedValue({ coverImageUrl: "/cover.webp" });
    const { user } = setup();
    await user.upload(await screen.findByLabelText("Загрузить обложку"), new File(["test"], name, { type }));
    expect(await screen.findByRole("img", { name: "Обложка книги" })).toHaveAttribute("src", "/cover.webp");
  });

  it.each([
    ["cover.AVIF", "", "image/avif"],
    ["cover.png", "image/x-png", "image/png"],
    ["cover.tif", "application/octet-stream", "image/tiff"],
    ["cover.tiff", "image/x-tiff", "image/tiff"],
  ])("определяет тип %s по расширению, если браузер передал «%s»", async (name, type, expected) => {
    vi.mocked(uploadBookCover).mockResolvedValue({ coverImageUrl: "/cover.webp" });
    const { user } = setup();
    await user.upload(await screen.findByLabelText("Загрузить обложку"), new File(["test"], name, { type }));
    await screen.findByRole("img", { name: "Обложка книги" });
    const [file] = vi.mocked(uploadBookCover).mock.calls[0];
    expect(file.type).toBe(expected);
    expect(await file.text()).toBe("test");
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

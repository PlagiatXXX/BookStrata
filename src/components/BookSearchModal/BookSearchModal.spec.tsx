import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, renderHook, screen, fireEvent, waitFor } from "@testing-library/react";
import { sileo } from "sileo";
import { batchAddBooksFromSearch, importFromLiveLib, type OpenLibraryBook } from "@/lib/bookSearchApi";
import { MemoryRouter } from "react-router-dom";
import { BookSearchModal } from "./BookSearchModal";
import { reachYmGoal } from '@/lib/ym';
import { useDemoStorage } from '@/pages/TierListEditorPage/hooks/useDemoStorage';
import { getAtomicSavePayload } from '@/utils/saveDiff';
import { getDemoInitialData } from '@/pages/TierListEditorPage/_initialData';

vi.mock('@/lib/ym', () => ({ reachYmGoal: vi.fn() }));

const searchMock = vi.fn().mockResolvedValue(0);
const results: OpenLibraryBook[] = [];
vi.mock("@/lib/bookSearchApi", () => ({ batchAddBooksFromSearch: vi.fn(), importFromLiveLib: vi.fn() }));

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
  BookViewModal: () => null,
}));

vi.mock("sileo", () => ({
  sileo: { success: vi.fn(), error: vi.fn(), info: vi.fn(), action: vi.fn() },
}));

vi.mock("@/lib/analyticsApi", () => ({
  apiTrackEvent: vi.fn(),
}));

describe("BookSearchModal", () => {
  it('открывает LiveLib со стартового экрана без запроса до ввода имени', () => {
    render(<MemoryRouter><BookSearchModal isOpen isGuest tierListId="new" initialTab="livelib" onClose={vi.fn()} /></MemoryRouter>);
    expect(screen.getByLabelText('LiveLib username')).toHaveValue('');
    expect(importFromLiveLib).not.toHaveBeenCalled();
  });
  beforeEach(() => {
    vi.clearAllMocks();
    results.length = 0;
    searchMock.mockResolvedValue(0);
  });

  function renderModal(onBookAdded = vi.fn()) {
    return render(
      <MemoryRouter>
        <BookSearchModal isOpen onClose={() => {}} tierListId="1" onBookAdded={onBookAdded} />
      </MemoryRouter>,
    );
  }

  it('открывает загрузку после входа и не повторяет предыдущий поиск', async () => {
    const onRequireAuth = vi.fn();
    const modal = (isGuest: boolean) => <MemoryRouter><BookSearchModal isOpen onClose={vi.fn()}
      tierListId="new" isGuest={isGuest} onUploadBooks={vi.fn()} onRequireAuth={onRequireAuth} /></MemoryRouter>;
    const { rerender } = render(modal(true));
    fireEvent.change(screen.getByLabelText('Поиск книг'), { target: { value: 'Дюна' } });
    fireEvent.click(screen.getByRole('button', { name: 'Найти' }));
    fireEvent.click(screen.getByText('Загрузить'));
    expect(onRequireAuth).toHaveBeenCalledWith({ intent: 'upload' });
    expect(screen.queryByText(/Загрузите изображения книг/)).toBeNull();
    rerender(<MemoryRouter key="signed-in"><BookSearchModal isOpen onClose={vi.fn()} tierListId="new"
      onUploadBooks={vi.fn()} resumeAction={onRequireAuth.mock.calls[0][0]} /></MemoryRouter>);
    expect(await screen.findByText(/Загрузите изображения книг/)).toBeInTheDocument();
    expect(searchMock).toHaveBeenCalledTimes(1);
  });

  it('продолжает импорт LiveLib с введённым именем только после входа', async () => {
    vi.mocked(importFromLiveLib).mockResolvedValueOnce([]);
    const onRequireAuth = vi.fn();
    const { rerender } = render(<MemoryRouter><BookSearchModal isOpen onClose={vi.fn()} tierListId="new" isGuest
      onRequireAuth={onRequireAuth} /></MemoryRouter>);
    fireEvent.click(screen.getByText('LiveLib'));
    fireEvent.change(screen.getByPlaceholderText(/Username на LiveLib/), { target: { value: 'reader' } });
    fireEvent.click(screen.getByText('Загрузить'));
    expect(onRequireAuth).toHaveBeenCalledWith({ intent: 'livelib', username: 'reader' });
    expect(importFromLiveLib).not.toHaveBeenCalled();
    rerender(<MemoryRouter key="signed-in"><BookSearchModal isOpen onClose={vi.fn()} tierListId="new"
      resumeAction={onRequireAuth.mock.calls[0][0]} /></MemoryRouter>);
    expect(importFromLiveLib).toHaveBeenCalledWith('reader');
    expect(await screen.findByText('Список прочитанного пуст')).toBeInTheDocument();
  });

  it('гость видит пустую выдачу и может расширить поиск после входа с тем же запросом', async () => {
    const onRequireAuth = vi.fn();
    const modal = (isGuest: boolean) => <MemoryRouter><BookSearchModal isOpen onClose={vi.fn()}
      tierListId="new" localMode isGuest={isGuest} onRequireAuth={onRequireAuth} /></MemoryRouter>;
    const { rerender } = render(modal(true));
    fireEvent.change(screen.getByLabelText('Поиск книг'), { target: { value: 'Дюна' } });
    fireEvent.click(screen.getByRole('button', { name: 'Найти' }));
    expect(onRequireAuth).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: /расширить поиск/i }));
    expect(reachYmGoal).toHaveBeenCalledWith('guest_search_empty');
    expect(onRequireAuth).toHaveBeenCalledTimes(1);
    expect(onRequireAuth).toHaveBeenCalledWith({ intent: 'search', query: 'Дюна' });
    rerender(<MemoryRouter key="signed-in"><BookSearchModal isOpen onClose={vi.fn()} tierListId="new"
      resumeAction={onRequireAuth.mock.calls[0][0]} /></MemoryRouter>);
    expect(screen.getByLabelText('Поиск книг')).toHaveValue('Дюна');
    await waitFor(() => expect(searchMock).toHaveBeenCalledTimes(2));
    expect(searchMock).toHaveBeenLastCalledWith('Дюна');
  });

  it('передаёт каталоговую книгу из локального черновика в сохранение с её позицией', async () => {
    results.push({ title: 'Дюна', author: 'Герберт', coverUrl: '/cover', coverUrlLarge: null,
      source: 'bookstrata', externalId: '42', openLibraryKey: 'site-42' });
    const added = vi.fn();
    render(<MemoryRouter><BookSearchModal isOpen onClose={vi.fn()} tierListId="new" localMode isGuest onBookAdded={added} /></MemoryRouter>);
    fireEvent.click(screen.getByLabelText('Добавить в выбранное'));
    fireEvent.click(screen.getByText('Добавить (1)'));
    const [[book]] = added.mock.calls[0];
    const { result } = renderHook(useDemoStorage);
    const draft = getDemoInitialData('new', 'Итоги');
    const tierId = draft.tierOrder[0];
    draft.books = { [book.id]: book };
    draft.tiers[tierId].bookIds = [book.id];
    draft.unrankedBookIds = [];
    act(() => result.current.saveDemo(draft));
    const payload = getAtomicSavePayload(result.current.loadDemo()!);
    expect(payload.newBooks).toMatchObject([{ catalogId: 42, tempId: book.id }]);
    expect(payload.placements).toEqual([{ bookId: book.id, tierId, rank: 0 }]);
    act(() => result.current.clearDemo());
  });

  it.each([0, 1])("сообщает о пропущенных книгах, добавлено %i из двух", async (count) => {
    const book = { title: "Дюна", author: "Герберт", coverUrl: "/cover", coverUrlLarge: null };
    results.push({ ...book, openLibraryKey: "a" }, { ...book, openLibraryKey: "b" });
    const added = count ? [{ ...book, id: 5, coverImageUrl: "/cover" }] : [];
    vi.mocked(batchAddBooksFromSearch).mockResolvedValueOnce(added);
    const onBookAdded = vi.fn();
    renderModal(onBookAdded);
    for (const button of screen.getAllByLabelText("Добавить в выбранное")) fireEvent.click(button);
    fireEvent.click(screen.getByText("Добавить (2)"));
    if (count) {
      await waitFor(() => expect(sileo.success).toHaveBeenCalledWith(expect.objectContaining({
        title: "Добавлена 1 книга", description: "1 книга уже в тир-листе",
      })));
      expect(onBookAdded).toHaveBeenCalledWith(added);
    } else {
      await waitFor(() => expect(sileo.info).toHaveBeenCalledWith(expect.objectContaining({ title: "Книги уже добавлены" })));
      expect(onBookAdded).not.toHaveBeenCalled();
    }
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

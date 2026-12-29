import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient, ApiRequestError } from '@/lib/api-client';
import type { ApiTierListResponse } from '@/types/api';
import TierEditorPage from './TierEditorPage';

const session = vi.hoisted(() => ({ user: { role: 'admin', userId: 5 } }));
vi.mock('@/hooks/useAuthContext', () => ({ useAuth: () => ({ ...session, isAuthenticated: true, isLoading: false }) }));
vi.mock('@/hooks/useBookshelf', () => ({ useBookshelf: () => ({ shelf: {}, guestBookMeta: {}, totalCount: 0 }) }));
vi.mock('./components/EditorLayout', () => ({ EditorLayout: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/components/TasteMatchBanner/TasteMatchBanner', () => ({ TasteMatchBanner: () => null }));
vi.mock('@/components/SimilarTierLists/SimilarTierListsCarousel', () => ({ SimilarTierListsCarousel: () => null }));
vi.mock('@/components/AiLibrarian/AiLibrarianModal', () => ({ AiLibrarianModal: () => null }));

const book = {
  id: 27, title: 'Дюна', author: 'Фрэнк Герберт', slug: 'dune', status: 'published',
  coverImageUrl: '/catalog.webp', description: null, thoughts: null, createdAt: '',
};
const list: ApiTierListResponse = {
  id: '712bc967-f7c9-43ca-9ede-1b0350edac2a', slug: 'list-slug', user: { id: 42, username: 'reader' },
  title: 'Мой рейтинг', year: null, isPublic: false,
  tiers: [{ id: 1, title: 'S', rank: 0, color: '#ffffff', items: [
    { rank: 2, book, coverImageUrl: '/broken.jpg', thoughts: 'Заметка' },
  ] }],
  unrankedBooks: [{ rank: 0, book: { ...book, id: 28, title: 'Солярис', slug: null, status: 'draft' }, coverImageUrl: null }],
};

async function openEditor(role = 'admin', viewerId = 5, data = list) {
  session.user = { role, userId: viewerId };
  const get = vi.spyOn(apiClient, 'get').mockImplementation(async path => path === '/tier-lists/list-slug' ? data : {});
  const put = vi.spyOn(apiClient, 'put').mockResolvedValue({ coverImageUrl: '/fixed.webp' });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  client.setQueryData(['tierList', 'other'], { ...data, id: 'other', slug: 'other' });
  const router = createMemoryRouter([{ path: '/tier-lists/:id', element: <TierEditorPage /> }], {
    initialEntries: ['/tier-lists/list-slug'],
  });
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
  await screen.findAllByTestId('book-cover');
  return { get, put, client, router };
}

function openCover(title = 'Дюна') {
  fireEvent.click(screen.getByRole('button', { name: `Заменить обложку «${title}»` }));
  return within(screen.getByRole('dialog', { name: 'Замена обложки' }));
}

function chooseFile(dialog: ReturnType<typeof openCover>) {
  const file = new File(['png'], 'cover.png', { type: 'image/png' });
  fireEvent.change(dialog.getByLabelText('Выбрать файл'), { target: { files: [file] } });
  fireEvent.load(dialog.getByAltText('Новая обложка'));
  return dialog.getByRole('button', { name: 'Заменить обложку' });
}

afterEach(() => vi.restoreAllMocks());

describe('Админская кнопка на обложке в чужом тир-листе', () => {
  it.each([['moderator', 5], ['user', 5], ['admin', 42]] as const)('недоступна для %s с id %i', async (role, viewer) => {
    await openEditor(role, viewer, { ...list, isPublic: true });
    expect(screen.queryByRole('button', { name: /Заменить обложку/ })).toBeNull();
  });

  it('оставляет ссылку на книгу, показывает владельца и не отправляет файл до подтверждения', async () => {
    const { router, put } = await openEditor();
    const card = screen.getAllByTestId('book-cover')[0];
    expect(card).toHaveAttribute('href', '/books/dune');
    expect(within(card).queryByRole('button')).toBeNull();
    const dialog = openCover();
    expect(dialog.getByText(/@reader/)).toBeInTheDocument();
    expect(dialog.getByText(/Мой рейтинг/)).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Заменить обложку' })).toBeDisabled();
    expect(chooseFile(dialog)).toBeEnabled();
    fireEvent.click(dialog.getByRole('button', { name: 'Отмена' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.state.location.pathname).toBe('/tier-lists/list-slug');
    expect(put).not.toHaveBeenCalled();
  });

  it('открывает окно с клавиатуры без вложенных кнопок и возвращает фокус после Escape', async () => {
    const { put } = await openEditor();
    const trigger = screen.getByRole('button', { name: 'Заменить обложку «Дюна»' });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog');
    const hasFocus = dialog.contains(document.activeElement);
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(hasFocus).toBe(true);
    expect(trigger).toHaveFocus();
    expect(trigger.parentElement?.closest('[role=button],button,a')).toBeNull();
    expect(put).not.toHaveBeenCalled();
  });

  it('после подтверждения обновляет только вхождение и показывает обложку без перезагрузки', async () => {
    const { client, put, get } = await openEditor();
    expect(client.getQueryData(['tierList', 'other'])).toBeDefined();
    get.mockResolvedValueOnce({ ...list, tiers: [{ ...list.tiers[0], items: [{ ...list.tiers[0].items[0], coverImageUrl: '/fixed.webp' }] }] });
    const card = screen.getAllByTestId('book-cover')[0];
    for (let i = 0; i < 3; i++) fireEvent.error(card.querySelector('img')!);
    expect(card.querySelector('img')).toBeNull();
    fireEvent.click(chooseFile(openCover()));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(put).toHaveBeenCalledExactlyOnceWith(`/admin/tier-lists/${list.id}/books/27/cover`, {
      coverImageUrl: 'data:image/png;base64,cG5n', expectedCoverImageUrl: '/broken.jpg',
    });
    await waitFor(() => expect(card.querySelector('img')).toHaveAttribute('src', '/fixed.webp'));
    const current = client.getQueryData<ApiTierListResponse>(['tierList', list.slug])!;
    expect(current.tiers[0].items[0]).toEqual({ ...list.tiers[0].items[0], coverImageUrl: '/fixed.webp' });
    expect(current.unrankedBooks).toEqual(list.unrankedBooks);
    expect(client.getQueryData<ApiTierListResponse>(['tierList', 'other'])?.tiers).toEqual(list.tiers);
    expect(openCover().getByAltText('Текущая обложка')).toHaveAttribute('src', '/fixed.webp');
  });

  it('для книги без рейтинга отправляет null вместо URL из каталога', async () => {
    const { put, get } = await openEditor('admin', 5, { ...list, isPublic: true });
    get.mockResolvedValueOnce({ ...list, isPublic: true, unrankedBooks: [{ ...list.unrankedBooks[0], coverImageUrl: '/fixed.webp' }] });
    fireEvent.click(chooseFile(openCover('Солярис')));
    await waitFor(() => expect(put).toHaveBeenCalledWith(`/admin/tier-lists/${list.id}/books/28/cover`, {
      coverImageUrl: 'data:image/png;base64,cG5n', expectedCoverImageUrl: null,
    }));
    await waitFor(() => expect(screen.getAllByTestId('book-cover')[1].querySelector('img')).toHaveAttribute('src', '/fixed.webp'));
  });

  it('показывает ошибку чтения файла, не отправляя пустую замену', async () => {
    const { put } = await openEditor();
    const dialog = openCover();
    const submit = chooseFile(dialog);
    vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (this: FileReader) {
      queueMicrotask(() => this.dispatchEvent(new ProgressEvent('error')));
    });
    fireEvent.click(submit);
    expect(await dialog.findByRole('alert')).toHaveTextContent(/прочитать файл/);
    expect(put).not.toHaveBeenCalled();
  });

  it('запоздалый ответ об успешной замене не затирает более свежую обложку в кеше', async () => {
    const { client, get, put } = await openEditor();
    const key = ['tierList', list.slug];
    const changed = { ...list, tiers: [{ ...list.tiers[0], items: [{ rank: 2, book, coverImageUrl: '/newer.webp' }] }] };
    put.mockImplementationOnce(async () => {
      client.setQueryData(key, changed);
      return { coverImageUrl: '/fixed.webp' };
    });
    // Повторный GET пока не завершён: проверяем показанные данные, а не итог повторного запроса.
    get.mockImplementationOnce(() => new Promise(() => {}));
    fireEvent.click(chooseFile(openCover()));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(client.getQueryData(key)).toEqual(changed);
  });

  it('не позволяет повторно отправить устаревшую замену после конфликта', async () => {
    const { put, get } = await openEditor();
    const dialog = openCover();
    const changed = { ...list, tiers: [{ ...list.tiers[0], items: [{ rank: 2, book, coverImageUrl: '/owner.webp' }] }] };
    get.mockImplementation(async path => path === '/tier-lists/list-slug' ? changed : {});
    put.mockRejectedValueOnce(new ApiRequestError('conflict', 'Обложка уже изменилась', 409));
    fireEvent.click(chooseFile(dialog));
    expect(await dialog.findByRole('alert')).toHaveTextContent(/изменилась/);
    expect(dialog.getByRole('button', { name: 'Заменить обложку' })).toBeDisabled();
    fireEvent.click(dialog.getByRole('button', { name: 'Отмена' }));
    await waitFor(() => expect(screen.getAllByTestId('book-cover')[0].querySelector('img')).toHaveAttribute('src', '/owner.webp'));
    expect(put).toHaveBeenCalledOnce();
  });
});

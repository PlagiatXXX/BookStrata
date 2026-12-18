import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { reachYmGoal } from '@/lib/ym';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { createContext, useContext } from 'react';
import { expect, it, vi } from 'vitest';
import TierListEditorPage from './TierEditorPage';

const UserId = createContext<number | null>(null);
vi.mock('@/components/AiLibrarian/AiLibrarianModal', () => ({ default: () => null, AiLibrarianModal: () => null }));
const editorMainContentMock = vi.hoisted(() => ({ enabled: false }));
vi.mock('./components/EditorMainContent', async () => {
  const actual = await vi.importActual<typeof import('./components/EditorMainContent')>('./components/EditorMainContent');
  const React = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    EditorMainContent: (props: any) => editorMainContentMock.enabled
      ? React.createElement('button', { onClick: () => props.onAddRow('Тестовый тир') }, 'Добавить изменение')
      : React.createElement(actual.EditorMainContent, props),
  };
});
vi.mock('@/hooks/useAuthContext', () => ({
  useAuth() {
    const userId = useContext(UserId);
    return { user: userId ? { userId } : null, isAuthenticated: !!userId, isLoading: false };
  },
}));
vi.mock('@/hooks/useBookshelf', () => ({ useBookshelf: () => ({ shelf: {}, guestBookMeta: {}, totalCount: 0 }) }));

vi.mock('@/lib/ym', () => ({ reachYmGoal: vi.fn() }));
vi.mock('./components/EditorModals', () => ({
  EditorModals: ({ onRequireAuth }: { onRequireAuth: (action: { intent: 'upload' }) => void }) =>
    <button onClick={() => onRequireAuth({ intent: 'upload' })}>Загрузить обложку</button>,
}));
vi.mock('./components/AuthOnSaveModal', () => ({
  AuthOnSaveModal: ({ onSuccess }: { onSuccess: (mode: 'login' | 'register') => void }) => <>
    <button onClick={() => onSuccess('register')}>Регистрация для загрузки</button>
    <button onClick={() => onSuccess('login')}>Вход для загрузки</button>
  </>,
}));
const save = vi.fn();
vi.mock('./hooks/useTierEditorSave', () => ({
  useTierEditorSave: ({ onSaveSuccess }: { onSaveSuccess: () => void }) => ({
    handleSave: async () => {
      const saved = save();
      if (saved) onSaveSuccess();
      return saved;
    },
    hasChangesToSave: () => true,
  }),
}));

function renderEditor(yearReview = false) {
  const client = new QueryClient({ defaultOptions: { queries: { enabled: false, retry: false } } });
  const router = createMemoryRouter([{ path: '/tier-lists/:id', element: <TierListEditorPage /> }], {
    initialEntries: [yearReview ? '/tier-lists/new?mode=year-2026' : '/tier-lists/new'],
  });
  const editor = (userId: number | null) => (
    <QueryClientProvider client={client}>
      <UserId value={userId}><RouterProvider router={router} /></UserId>
    </QueryClientProvider>
  );
  const { rerender } = render(editor(null));
  return () => rerender(editor(42));
}

it('оставляет настройки итогов года после регистрации без сохранения черновика', () => {
  const signIn = renderEditor(true);
  expect(screen.getByText(/Управление блоками/i)).toBeInTheDocument();
  signIn();
  expect(screen.getByText(/Управление блоками/i)).toBeInTheDocument();
  expect(screen.queryByText(/Расставить по-своему/i)).not.toBeInTheDocument();
});

it('автосохранение запускает сохранение через 30 секунд после изменения', async () => {
  vi.clearAllMocks();
  save.mockReturnValue(true);
  vi.useFakeTimers();
  editorMainContentMock.enabled = true;
  try {
    const signIn = renderEditor();
    signIn();
    fireEvent.click(screen.getByRole('button', { name: 'Добавить изменение' }));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(29_999);
    });
    expect(save).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(save).toHaveBeenCalledTimes(1);
  } finally {
    editorMainContentMock.enabled = false;
    vi.useRealTimers();
  }
});

it.each([['Регистрация', 1], ['Вход', 0]] as const)('%s через загрузку — учитывает только первое успешное сохранение', async (mode, registrations) => {
  vi.clearAllMocks();
  save.mockReturnValueOnce(false).mockReturnValue(true);
  const signIn = renderEditor();
  fireEvent.click(screen.getByText('Загрузить обложку'));
  fireEvent.click(screen.getByText(`${mode} для загрузки`));
  signIn();
  // Черновик автоматически сохраняется на сервер сразу после регистрации/логина из демо
  expect(save).toHaveBeenCalledTimes(1);
  expect(reachYmGoal).not.toHaveBeenCalledWith('guest_saved');
  const share = screen.getAllByText(/^Поделиться$/i)[0];
  const shareDraft = () => act(async () => { fireEvent.click(share); });
  await shareDraft();
  await shareDraft();
  await shareDraft();
  expect(save).toHaveBeenCalledTimes(4);
  const goals = vi.mocked(reachYmGoal).mock.calls.map(([goal]) => goal);
  expect(goals.filter(goal => goal === 'guest_saved')).toHaveLength(1);
  expect(goals.filter(goal => goal === 'guest_registered_saved')).toHaveLength(registrations);
});

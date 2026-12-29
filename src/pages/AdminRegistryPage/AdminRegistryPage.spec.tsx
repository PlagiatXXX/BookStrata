import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import * as api from '@/lib/minjustApi';
import AdminRegistryPage from './AdminRegistryPage';

const auth = vi.hoisted(() => ({user:{role:'admin'}}));
vi.mock('@/hooks/useAuthContext', () => ({useAuth: () => auth}));
vi.mock('@/lib/minjustApi', () => ({
  getRegistrySummary:vi.fn(), getRegistryMatches:vi.fn(), decideRegistryMatch:vi.fn(), importRegistryCsv:vi.fn(),
}));

const report = {id:5,importedAt:'2026-12-28T12:00:00Z',active:5300,added:12,changed:2,removed:1,checked:801,newMatches:4};
const match = {
  id:6,number:17,confidence:'high',decision:'pending',version:3,reason:'Совпали название и автор',
  material:'Книга «Мост» <b>текст</b>',
  book:{id:44,title:'Мост',author:'Вера Лесная',status:'draft',coverImageUrl:'/cover.jpg',shelves:6,tierLists:2},
} as const;
function renderPage() {
  const client = new QueryClient({defaultOptions:{queries:{retry:false}}});
  render(<QueryClientProvider client={client}><MemoryRouter><AdminRegistryPage /></MemoryRouter></QueryClientProvider>);
  return userEvent.setup();
}
beforeEach(() => {
  vi.resetAllMocks();
  auth.user.role = 'admin';
  vi.mocked(api.getRegistrySummary).mockResolvedValue({history:[report], pendingHigh:1,flaggedBookIds:[44]});
  vi.mocked(api.getRegistryMatches).mockResolvedValue({items:[match],total:1});
  vi.mocked(api.importRegistryCsv).mockResolvedValue(report);
  vi.mocked(api.decideRegistryMatch).mockResolvedValue({ok:true});
});

it('при прямой ссылке не открывает раздел и не посылает запросы от модератора', () => {
  auth.user.role = 'moderator';
  renderPage();
  expect(screen.getByText('Доступ запрещён')).toBeVisible();
  expect(api.getRegistrySummary).not.toHaveBeenCalled();
  expect(api.getRegistryMatches).not.toHaveBeenCalled();
});

it('показывает источник, принимает CSV через поле и обновляет обе выборки', async () => {
  vi.mocked(api.getRegistrySummary).mockResolvedValueOnce({history:[],pendingHigh:0,flaggedBookIds:[]});
  const user = renderPage();
  expect(await screen.findByText('Реестр не загружен')).toBeVisible();
  expect(screen.getByRole('link',{name:/Скачать CSV/})).toHaveAttribute('href','https://minjust.gov.ru/uploaded/files/exportfsm.csv');
  const file = new File(['данные'],'exportfsm.csv');
  await user.upload(screen.getByLabelText('Выбрать CSV'),file);
  expect(await screen.findByText(/Реестр обновлён/)).toBeVisible();
  expect(api.importRegistryCsv).toHaveBeenCalledWith(file);
  expect(api.getRegistrySummary).toHaveBeenCalledTimes(2);
  expect(await screen.findByText('Мост')).toBeVisible();
  expect(screen.getByText(/Проверено книг: 801/)).toBeVisible();
  expect(screen.getByText(/История обновлений/)).toBeInTheDocument();
});

it('принимает один файл через перетаскивание, ошибка не убирает старую сводку', async () => {
  vi.mocked(api.importRegistryCsv).mockRejectedValue(new Error('Недостаточно строк'));
  renderPage();
  const target = await screen.findByText(/перетащите/i);
  const file = new File(['обрыв'],'книги.csv');
  fireEvent.drop(target,{dataTransfer:{files:[file,file]}});
  expect(await screen.findByRole('alert')).toHaveTextContent(/один файл/);
  expect(api.importRegistryCsv).not.toHaveBeenCalled();
  fireEvent.drop(target,{dataTransfer:{files:[file]}});
  expect(await screen.findByText(/Недостаточно строк/)).toBeVisible();
  expect(screen.getByText(/Проверено книг: 801/)).toBeVisible();
});

it('рендерит материал текстом и ведёт к поиску по номеру, а в редактор — по ID книги', async () => {
  renderPage();
  expect(await screen.findByText(match.material)).toBeVisible();
  expect(screen.getByText('Совпали название и автор')).toBeVisible();
  expect(screen.getByText('Черновик')).toBeVisible();
  expect(screen.getByText(/На полках: 6/)).toBeVisible();
  expect(screen.getByText(/В тир-листах: 2/)).toBeVisible();
  expect(screen.getByRole('link',{name:/№ 17/})).toHaveAttribute('href','https://minjust.gov.ru/ru/extremist-materials/?q=17');
  expect(screen.getByRole('link',{name:'Открыть книгу'})).toHaveAttribute('href','/admin/books?bookId=44');
});

it.each([['Ложное совпадение','dismissed'],['Подтвердить совпадение','confirmed'],['Вернуть на проверку','pending']] as const)(
  'передаёт версию и обновляет сводку и очередь: %s', async (label,decision) => {
    if (decision === 'pending') vi.mocked(api.getRegistryMatches).mockResolvedValue({items:[{...match,decision:'confirmed'}],total:1});
    const user = renderPage();
    await user.click(await screen.findByRole('button',{name:label}));
    expect(api.decideRegistryMatch).toHaveBeenCalledWith({id:6,version:3,decision});
    await waitFor(() => expect(api.getRegistryMatches).toHaveBeenCalledTimes(2));
    expect(api.getRegistrySummary).toHaveBeenCalledTimes(2);
  });

it('при конфликте загружает очередь заново и не повторяет решение', async () => {
  vi.mocked(api.decideRegistryMatch).mockRejectedValue(Object.assign(new Error('Данные изменились'),{status:409}));
  const user = renderPage();
  await user.click(await screen.findByRole('button',{name:'Подтвердить совпадение'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('Данные изменились');
  expect(api.getRegistryMatches).toHaveBeenCalledTimes(2);
  expect(api.decideRegistryMatch).toHaveBeenCalledTimes(1);
});

it('переходит на следующую страницу, при смене фильтра возвращается в начало', async () => {
  vi.mocked(api.getRegistryMatches).mockResolvedValue({items:[match],total:25});
  const user = renderPage();
  await user.click(await screen.findByRole('button',{name:'Далее'}));
  await waitFor(() => expect(api.getRegistryMatches).toHaveBeenCalledWith(expect.objectContaining({offset:20,limit:20})));
  await user.selectOptions(screen.getByLabelText('Уровень'),'medium');
  await user.selectOptions(screen.getByLabelText('Решение'),'dismissed');
  await waitFor(() => expect(api.getRegistryMatches).toHaveBeenCalledWith({offset:0,limit:20,confidence:'medium',decision:'dismissed'}));
});

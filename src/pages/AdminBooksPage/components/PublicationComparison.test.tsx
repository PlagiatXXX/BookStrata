import { it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PublicationComparison } from './MergeModal';

const current = { id: 10, title: 'Рассказ', author: 'Автор', publishedYear: 1900, status: 'draft', coverImageUrl: '/a.jpg',
  slug: 'story', canSeparate: true, hasDraft: false, conflicts: [] };
const duplicate = { ...current, id: 51, title: 'Другой вариант', status: 'published', slug: 'old', hasDraft: true, conflicts: ['guide'] };
const review = { status: 'review' as const, token: 'test', current, warnings: [], duplicates: [duplicate] };

const person = { id: 42, name: 'Майкл', universeSlug: 'night', match: 'name' as const, otherSeries: false, otherAuthor: false,
  bookCount: 1, books: [{ title: 'Испорченный', author: 'Пенелопа Дуглас', series: 'Ночь дьявола' }] };
const match = { key: 'hero', name: 'Майкл', position: 1, summary: 'Руководит школой', universeSlug: 'night', automaticId: 42, candidates: [person] };
const preview = { quotes: 0, facts: 0, excludedFacts: [], notices: [], guide: true, dna: false, insights: 0,
  characters: 1, relations: 0, characterMatches: [match] };

it('различает тёзок по номеру в карточке и описанию в этом томе', () => {
  const characterMatches = [{ ...match, automaticId: null },
    { ...match, key: 'b', position: 4, summary: 'Его сосед', automaticId: null }];
  render(<PublicationComparison review={{ ...review, duplicates: [], preview: { ...preview, characterMatches } }} confirm={vi.fn()} postpone={vi.fn()} busy={false} />);
  expect(screen.getByRole('group', { name: /№1 · Майкл/ })).toHaveTextContent('Руководит школой');
  expect(screen.getByRole('group', { name: /№4 · Майкл/ })).toHaveTextContent('Его сосед');
});

it('показывает выбранную автоматически запись и позволяет создать отдельного героя', async () => {
  const user = userEvent.setup(), confirm = vi.fn();
  render(<PublicationComparison review={{ ...review, duplicates: [], preview }} confirm={confirm} postpone={vi.fn()} busy={false} />);
  expect(screen.getByRole('radio', { name: 'Связать: Майкл (№42)' })).toBeChecked();
  expect(screen.getByText(/выбрано автоматически/i)).toBeVisible();
  expect(screen.getByText(/Испорченный/)).toHaveTextContent('Пенелопа Дуглас');
  expect(screen.getByText(/Испорченный/)).toHaveTextContent('Ночь дьявола');
  expect(screen.getByText('Подтвердить публикацию')).toBeEnabled();
  await user.click(screen.getByRole('radio', { name: 'Это другой герой' }));
  expect(screen.queryByText(/выбрано автоматически/i)).not.toBeInTheDocument();
  await user.click(screen.getByText('Подтвердить публикацию'));
  expect(confirm).toHaveBeenCalledWith({ token: 'test', duplicates: [], characters: [{ key: 'hero', characterId: null }] });
});

it('требует раздельных решений по дублям книг и героям из другого цикла и не даёт занять запись дважды', async () => {
  const user = userEvent.setup(), confirm = vi.fn();
  const characterMatches = [
    { ...match, automaticId: null, candidates: [{ ...person, otherSeries: true, otherAuthor: true }] },
    { ...match, key: 'second', name: 'Май', automaticId: null, candidates: [{ ...person, match: 'alias' as const }] },
  ];
  render(<PublicationComparison review={{ ...review, preview: { ...preview, characterMatches } }} confirm={confirm} postpone={vi.fn()} busy={false} />);
  await user.click(screen.getByLabelText('Разные произведения'));
  expect(screen.getByText('Подтвердить публикацию')).toBeDisabled();
  expect(screen.getByText(/другой цикл/i)).toBeVisible();
  expect(screen.getByText(/другой автор/i)).toBeVisible();
  const [first, second] = screen.getAllByRole('radio', { name: 'Связать: Майкл (№42)' });
  expect(second).not.toBeChecked();
  await user.click(first);
  expect(second).toBeDisabled();
  expect(screen.getByText('Подтвердить публикацию')).toBeDisabled();
  await user.click(screen.getAllByRole('radio', { name: 'Это другой герой' })[0]);
  expect(second).toBeEnabled();
  await user.click(second);
  await user.click(screen.getByText('Подтвердить публикацию'));
  expect(confirm).toHaveBeenCalledWith({ token: 'test', duplicates: [{ id: 51, action: 'different' }], characters: [
    { key: 'hero', characterId: null }, { key: 'second', characterId: 42 },
  ] });
});

it('не позволяет оставить разные произведения по занятому историческому адресу', async () => {
  const user = userEvent.setup();
  const preview = { quotes: 0, facts: 0, excludedFacts: [], notices: [], guide: true, dna: false, insights: 0,
    characters: 0, relations: 0, slugOwners: [duplicate.id] };
  render(<PublicationComparison review={{ ...review, preview }} confirm={vi.fn()} postpone={vi.fn()} busy={false} />);
  await user.click(screen.getByLabelText('Разные произведения'));
  expect(screen.getByText('Подтвердить публикацию')).toBeDisabled();
  expect(screen.getByRole('alert')).toHaveTextContent(/Адрес книги уже занят/);
  await user.click(screen.getByLabelText('Объединить'));
  await user.click(screen.getByLabelText(/Использовать материалы текущей формы/));
  expect(screen.getByText('Подтвердить публикацию')).toBeEnabled();
});

it('показывает обе книги и основную запись; требует подтверждения выбора материалов', async () => {
  const user = userEvent.setup(), confirm = vi.fn();
  render(<PublicationComparison review={review} confirm={confirm} postpone={vi.fn()} busy={false} />);
  expect(screen.getByText('Другой вариант')).toBeVisible();
  expect(screen.getAllByRole('img')).toHaveLength(2);
  await user.click(screen.getByLabelText('Объединить'));
  expect(screen.getByText(/Основная запись: №51/)).toBeVisible();
  expect(screen.getByText(/Читательский гид/)).toBeVisible();
  expect(screen.getByText('Подтвердить публикацию')).toBeDisabled();
  await user.click(screen.getByLabelText(/Использовать материалы текущей формы/));
  expect(confirm).not.toHaveBeenCalled();
  await user.click(screen.getByText('Подтвердить публикацию'));
  expect(confirm).toHaveBeenCalledWith({ token: 'test', duplicates: [{ id: 51, action: 'merge' }] });
});

it('позволяет выбрать разные произведения для конкретной пары', async () => {
  const user = userEvent.setup(), confirm = vi.fn();
  render(<PublicationComparison review={review} confirm={confirm} postpone={vi.fn()} busy={false} />);
  await user.click(screen.getByLabelText('Разные произведения'));
  await user.click(screen.getByText('Подтвердить публикацию'));
  expect(confirm).toHaveBeenCalledWith({ token: 'test', duplicates: [{ id: 51, action: 'different' }] });
});

it('объясняет ограничение БД и даёт отложить без записи', async () => {
  const user = userEvent.setup(), confirm = vi.fn(), postpone = vi.fn();
  render(<PublicationComparison review={{ ...review, duplicates: [{ ...duplicate, canSeparate: false }] }} confirm={confirm} postpone={postpone} busy={false} />);
  expect(screen.getByLabelText('Разные произведения')).toBeDisabled();
  expect(screen.getByText(/уникальн/)).toBeVisible();
  await user.click(screen.getByText('Отложить решение'));
  expect(postpone).toHaveBeenCalledOnce();
  expect(confirm).not.toHaveBeenCalled();
});

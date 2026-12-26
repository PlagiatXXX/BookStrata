import { it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PublicationComparison } from './MergeModal';

const current = { id: 10, title: 'Рассказ', author: 'Автор', publishedYear: 1900, status: 'draft', coverImageUrl: '/a.jpg',
  slug: 'story', canSeparate: true, hasDraft: false, conflicts: [] };
const duplicate = { ...current, id: 51, title: 'Другой вариант', status: 'published', slug: 'old', hasDraft: true, conflicts: ['guide'] };
const review = { status: 'review' as const, token: 'test', current, warnings: [], duplicates: [duplicate] };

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

import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { SaveConflictDialog } from './SaveConflictDialog';

it('предлагает разделить одноимённые книги и даёт выбрать вторую обложку при объединении', () => {
  const list = {
    id: '1', title: 'Лист', tierIdToTempIdMap: {}, tiers: {}, tierOrder: [], unrankedBookIds: ['b'],
    books: { b: { id: 'b', title: 'Избранное', author: 'Автор', coverImageUrl: '/new', year: 2015 } },
  };
  const pair = { key: 'pair', left: '7', right: 'b', title: 'Избранное', author: 'Автор' };
  const onChoice = vi.fn();
  const { rerender } = render(<SaveConflictDialog list={list} conflict={{ ...pair, kind: 'identity' }} onChoice={onChoice} />);
  expect(screen.getByText(/2015/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Это разные книги' }));
  expect(onChoice).toHaveBeenCalledWith('separate');
  rerender(<SaveConflictDialog list={list} conflict={{ ...pair, kind: 'cover', covers: ['/old', '/new'] }} onChoice={onChoice} />);
  fireEvent.click(screen.getByRole('button', { name: 'Обложка 2' }));
  expect(onChoice).toHaveBeenLastCalledWith('right');
});

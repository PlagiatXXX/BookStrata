import { memo } from 'react';
import { TierListCard } from './TierListCard';
import { FavoritesCard } from '@/components/Favorites/FavoritesCard';
import type { TierListGridProps } from '../types';

export const TierListGrid = memo(({
  tierLists,
  onOpen,
  onRename,
  onDelete,
  isGuest,
  onCreateClick,
}: TierListGridProps) => {
  return (
    <div className="dashboard-grid">
      <FavoritesCard
        variant="tile"
        isGuest={isGuest ?? false}
        onCreateClick={onCreateClick ?? (() => {})}
      />
      {tierLists.map((tierList) => (
        <TierListCard
          key={tierList.id}
          tierList={tierList}
          onOpen={onOpen}
          onRename={onRename}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
});

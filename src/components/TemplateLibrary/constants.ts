// === Cover heights for masonry layout ===
export const COVER_HEIGHTS = [320, 420, 360, 500, 390, 460];

// === Pagination ===
// Синхронно с PUBLIC_PAGE_SIZE в src/constants/pagination.ts:
// 9 = 3 строки × 3 колонки на десктопе (1280–1799px), без висячей строки.
export const PUBLIC_PAGE_SIZE = 9;
export const PUBLIC_TIER_LISTS_STALE_TIME_MS = 30000;
export const PUBLIC_TIER_LISTS_GC_TIME_MS = 300000;

// === Section labels ===
export const SECTION_LABELS: Record<string, string> = {
  private: 'Личные тир-листы',
  public: 'Популярные',
  favorites: 'Избранное',
  new: 'Новинки',
};

// === Section descriptions ===
export const SECTION_DESCRIPTIONS: Record<string, string> = {
  private: 'Ваши персональные тир-листы с книгами.',
  public: 'Рейтинги сообщества, отсортированные по популярности.',
  favorites: 'Тир-листы, которые вы лайкнули.',
  new: 'Тир-листы, созданные за последнюю неделю.',
};

// === View mode labels ===
export const VIEW_MODE_LABELS = {
  masonry: 'Плиточный вид',
  compact: 'Компактный вид',
};

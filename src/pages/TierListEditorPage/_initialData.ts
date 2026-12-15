import type { Book, Tier, TierListData } from '@/types';
import type { CreateTemplateData } from '@/types/templates';

// Версия демо-данных. При изменении набора книг — увеличивать,
// чтобы у пользователей сбрасывался старый черновик в localStorage.
export const DEMO_DATA_VERSION = 1;

// 8 популярных книг для демо-режима (чтобы новички сразу могли попробовать перетаскивание)
// Используем обложки из public/images/books/ — все файлы физически присутствуют
const DEMO_BOOKS: Book[] = [
  {
    id: 'demo-master-i-margarita',
    title: 'Мастер и Маргарита',
    author: 'Михаил Булгаков',
    coverImageUrl: '/images/books/master-i-margarita.webp',
  },
  {
    id: 'demo-prestuplenie-i-nakazanie',
    title: 'Преступление и наказание',
    author: 'Фёдор Достоевский',
    coverImageUrl: '/images/books/prestuplenie-i-nakazanie.webp',
  },
  {
    id: 'demo-anna-karenina',
    title: 'Анна Каренина',
    author: 'Лев Толстой',
    coverImageUrl: '/images/books/anna-karenina.webp',
  },
  {
    id: 'demo-bratya-karamazovy',
    title: 'Братья Карамазовы',
    author: 'Фёдор Достоевский',
    coverImageUrl: '/images/books/bratya-karamazovy.webp',
  },
  {
    id: 'demo-shantaram',
    title: 'Шантарам',
    author: 'Грегори Дэвид Робертс',
    coverImageUrl: '/images/books/shantaram.webp',
  },
  {
    id: 'demo-sto-let-odinochestva',
    title: 'Сто лет одиночества',
    author: 'Габриэль Гарсиа Маркес',
    coverImageUrl: '/images/books/sto-let-odinochestva.webp',
  },
  {
    id: 'demo-voyna-i-mir',
    title: 'Война и мир',
    author: 'Лев Толстой',
    coverImageUrl: '/images/books/voyna-i-mir.webp',
  },
  {
    id: 'demo-shadow-wind',
    title: 'Тень ветра',
    author: 'Карлос Руис Сафон',
    coverImageUrl: '/images/books/shadow-wind.webp',
  },
];

// Функция для создания начальных данных нового тир-листа
export function getInitialData(id: string, title: string): TierListData {
  return {
    id,
    title,
    isPublic: true,

    // "Мастер-лист" всех доступных книг
    books: {},

    // Определяем структуру тиров (строк)
    tiers: {
      'tier-s': { id: 'tier-s', title: 'Шедевр', color: '#FF6B6B', bookIds: [] },
      'tier-a': { id: 'tier-a', title: 'Отлично', color: '#4ECDC4', bookIds: [] },
      'tier-b': { id: 'tier-b', title: 'Хорошо', color: '#45B7D1', bookIds: [] },
      'tier-c': { id: 'tier-c', title: 'Средне', color: '#96CEB4', bookIds: [] },
      'tier-d': { id: 'tier-d', title: 'Плохо', color: '#FFEAA7', bookIds: [] },
    },

    // Определяем порядок отображения тиров
    tierOrder: ['tier-s', 'tier-a', 'tier-b', 'tier-c', 'tier-d'],

    // Книги, которые еще не были распределены по тирам
    unrankedBookIds: [],
    tierIdToTempIdMap: {},
  };
}

export function getYearReviewData(): TierListData {
  return getTemplateInitialData('new', {
    title: 'Мои книжные итоги 2026',
    tiers: [
      { id: 's', name: '🏆 Лучшие книги года', color: '#F6C453', order: 1 },
      { id: 'a', name: '❤️ Очень понравились', color: '#50C9A7', order: 2 },
      { id: 'b', name: '👍 Хорошие книги', color: '#8DD8F8', order: 3 },
      { id: 'c', name: '😐 Ожидал большего', color: '#B7BFE6', order: 4 },
      { id: 'd', name: '💔 Разочарования года', color: '#F98792', order: 5 },
    ],
    defaultBooks: [],
  });
}

// Функция для создания начальных данных демо-тир-листа (с предзаполненными книгами)
export function getDemoInitialData(id: string, title: string): TierListData {
  const books: Record<string, Book> = {};
  const unrankedBookIds: string[] = [];

  for (const book of DEMO_BOOKS) {
    books[book.id] = book;
    unrankedBookIds.push(book.id);
  }

  return {
    ...getInitialData(id, title),
    books,
    unrankedBookIds,
  };
}

/**
 * Начальные данные тир-листа из книг «Моей полки» (для /tier-lists/new?from=shelf).
 * Гость подбирает книги через «Хочу прочитать»/«Прочитал», затем из полки
 * создаёт тир-лист — книги уже в «Книги без рейтинга», распределяет сам.
 * Ключи сохраняются как есть: числовые id каталога уйдут в placements
 * (существующие книги БД), строковые ("curated_*") — как newBooks.
 */
export function getShelfInitialData(id: string, title: string, shelfBooks: Book[]): TierListData {
  const books: Record<string, Book> = {};
  const unrankedBookIds: string[] = [];

  for (const book of shelfBooks) {
    books[book.id] = book;
    unrankedBookIds.push(book.id);
  }

  return {
    ...getInitialData(id, title),
    books,
    unrankedBookIds,
  };
}

interface ResolveDemoInitialDataParams {
  tierListId: string;
  isAuthenticated: boolean;
  templateId?: string | null;
  forkSlug?: string | null;
  /** Гость пришёл из полки: /tier-lists/new?from=shelf */
  fromShelf?: boolean;
  /** Название секции полки — заголовок нового тир-листа */
  shelfTitle?: string | null;
  /** Демо-черновик из localStorage (bookstrata_demo_tierlist) */
  demoDraft: TierListData | null;
  /** Книги гостевой полки */
  shelfBooks: Book[];
  /** Данные из useTierEditorQueries (шаблон/форк/загруженный лист) */
  fallback: TierListData;
}

/**
 * Выбор начальных данных редактора в демо-режиме.
 * Приоритет: демо-черновик > книги полки (?from=shelf) > пустой рейтинг.
 * Авторизованный / ?template= / ?fork= / существующий лист → fallback.
 */
export function resolveDemoInitialData({
  tierListId,
  isAuthenticated,
  templateId,
  forkSlug,
  fromShelf,
  shelfTitle,
  demoDraft,
  shelfBooks,
  fallback,
}: ResolveDemoInitialDataParams): TierListData {
  if (tierListId !== "new" || isAuthenticated) return fallback;
  // Шаблон/форк приоритетнее: их логику обрабатывает useTierEditorQueries
  if (templateId || forkSlug) return fallback;

  if (demoDraft) return demoDraft;

  if (fromShelf && shelfBooks.length > 0) {
    return getShelfInitialData(
      tierListId,
      shelfTitle || "Новый тир-лист",
      shelfBooks,
    );
  }

  return fromShelf
    ? getDemoInitialData(tierListId, "Новый тир-лист")
    : getInitialData(tierListId, "Новый тир-лист");
}

/**
 * Создаёт начальные данные тир-листа из шаблона (для /tier-lists/new?template=N).
 * Все книги складываются в «Книги без рейтинга» — пользователь сам распределяет их
 * по полкам (как в демо-режиме). Полки создаются из тиров шаблона, но пустые.
 * Префикс "tpl-" гарантирует, что бэкенд создаст книги и тиры как новые (temp-IDs).
 */
export function getTemplateInitialData(id: string, template: CreateTemplateData): TierListData {
  const books: Record<string, Book> = {};
  const tiers: Record<string, Tier> = {};
  const tierOrder: string[] = [];
  const unrankedBookIds: string[] = [];
  const tierIdToTempIdMap: Record<string, string> = {};

  for (const t of template.tiers) {
    const tempTierId = `tpl-${t.id}`;
    tierIdToTempIdMap[t.id] = tempTierId;
    tiers[tempTierId] = { id: tempTierId, title: t.name, color: t.color, bookIds: [] };
    tierOrder.push(tempTierId);
  }

  (template.defaultBooks || []).forEach((b, index) => {
    const tempBookId = `tpl-book-${index}`;
    books[tempBookId] = {
      id: tempBookId,
      title: b.title,
      author: b.author || '',
      coverImageUrl: b.coverImageUrl || '',
    };
    unrankedBookIds.push(tempBookId);
  });

  return {
    id,
    title: template.title,
    books,
    tiers,
    tierOrder,
    unrankedBookIds,
    isPublic: true,
    tierIdToTempIdMap,
  };
}

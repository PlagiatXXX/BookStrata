import type { TierListShort, TierListTheme } from '@/lib/tierListApi';

// === Sort options ===
export type SortOption = 'newest' | 'oldest' | 'title-asc' | 'likes';

// === Filter options ===
export type FilterOption = 'all' | 'public' | 'private';

// === Modal types ===
export type ModalType = 'create' | 'rename' | 'delete' | null;

// === Dashboard state ===
export interface DashboardState {
  currentPage: number;
  searchQuery: string;
  activeModal: ModalType;
  tierListToRename: TierListShort | null;
  tierListToDelete: TierListShort | null;
  renameTitle: string;
  createTitle: string;
  sortOption: SortOption;
  filterOption: FilterOption;
}

// === Dashboard actions ===
export type DashboardAction =
  | { type: 'SET_CURRENT_PAGE'; payload: number }
  | { type: 'SET_SEARCH_QUERY'; payload: string }
  | { type: 'OPEN_CREATE_MODAL' }
  | { type: 'OPEN_RENAME_MODAL'; payload: TierListShort }
  | { type: 'OPEN_DELETE_MODAL'; payload: TierListShort }
  | { type: 'CLOSE_MODAL' }
  | { type: 'SET_RENAME_TITLE'; payload: string }
  | { type: 'SET_CREATE_TITLE'; payload: string }
  | { type: 'SET_SORT_OPTION'; payload: SortOption }
  | { type: 'SET_FILTER_OPTION'; payload: FilterOption }
  | { type: 'RESET_STATE' };

// === Component props ===
export interface DashboardHeaderProps {
  username: string;
  onCreateClick: () => void;
  onCommunityClick: () => void;
  onLogoutClick: () => void;
}

export interface TierListCardProps {
  tierList: TierListShort;
  onOpen: (id: string) => void;
  onRename: (tierList: TierListShort) => void;
  onDelete: (tierList: TierListShort) => void;
}

export interface TierListGridProps {
  tierLists: TierListShort[];
  onOpen: (id: string) => void;
  onRename: (tierList: TierListShort) => void;
  onDelete: (tierList: TierListShort) => void;
  isGuest?: boolean;
  onCreateClick?: () => void;
}

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

export interface EmptyStatesProps {
  isLoading: boolean;
  hasError: boolean;
  hasSearchQuery: boolean;
  isEmpty: boolean;
  onRetry: () => void;
  onCreateClick: () => void;
  onClearSearch: () => void;
  error?: Error | null;
  /** Кастомный заголовок для пустого списка (по умолчанию — «У вас еще нет тир-листов») */
  emptyTitle?: string;
  /** Кастомное описание для пустого списка */
  emptyDescription?: string;
  /** Кастомный текст кнопки создания */
  emptyActionLabel?: string;
}

export interface CreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (title: string, description?: string, theme?: TierListTheme) => void;
  createTitle: string;
  onTitleChange: (title: string) => void;
  createDescription?: string;
  onDescriptionChange?: (description: string) => void;
  isPending: boolean;
  defaultTheme?: TierListTheme;
  isAdmin?: boolean;
}

export interface RenameModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRename: () => void;
  renameTitle: string;
  onTitleChange: (title: string) => void;
  isPending: boolean;
  tierListTitle?: string;
}

export interface DeleteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDelete: () => void;
  tierListTitle?: string;
  isPending: boolean;
}

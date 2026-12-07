import type { RefObject } from "react";
import type { BookPageData } from "@/lib/bookApi";
import type { ShelfBookData, ShelfStatus } from "@/lib/shelfApi";

export interface BookBreadcrumb {
  name: string;
  url: string;
}

export interface MyTierListOption {
  id: string;
  title: string;
}

export interface BookPageViewProps {
  slug: string;
  canonicalSlug: string;
  data: BookPageData;
  breadcrumbs: BookBreadcrumb[];
  genreHref: string | null;
  isAuthenticated: boolean;
  onBack: () => void;
  /** «Моя полка»: id книги + данные для find-or-create + обработчик смены статуса */
  shelfBookId: string;
  shelfBookData: Partial<ShelfBookData>;
  onShelfStatusChange: (status: ShelfStatus | null) => void;
  onOpenTierListDropdown: () => void;
  tierDropdownOpen: boolean;
  dropdownRef: RefObject<HTMLDivElement | null>;
  myTierLists: MyTierListOption[] | null;
  myTierListsLoading: boolean;
  onAddToTierList: (tierListId: string) => void;
  showCreateForm: boolean;
  setShowCreateForm: (value: boolean) => void;
  newListTitle: string;
  setNewListTitle: (value: string) => void;
  creatingList: boolean;
  createListError: string | null;
  setCreateListError: (value: string | null) => void;
  onCreateAndAdd: () => Promise<void>;
}

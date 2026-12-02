import type { RefObject } from "react";
import type { BookPageData } from "@/lib/bookApi";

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
  isWantToRead: boolean;
  isRead: boolean;
  isAuthenticated: boolean;
  onBack: () => void;
  onWantToRead: () => void;
  onMarkRead: () => void;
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

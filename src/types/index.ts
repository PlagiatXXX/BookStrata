export interface Book {
  catalogId?: number;
  source?: 'google_books' | 'open_library' | 'livelib';
  externalId?: string;
  id: string;
  title: string;
  author: string;
  coverImageUrl: string;
  description?: string;
  thoughts?: string;
  rating?: number;
  genre?: string;
  tags?: string[];
  year?: number; // Год издания (карточка коллекции/знаменитости → Book.publishedYear)
  pageCount?: number | null;
  slug?: string | null; // Slug каталоговой страницы /books/{slug} (Фаза 5.3, только published)
  authorSlug?: string | null; // Slug страницы автора /authors/{authorSlug}
  status?: string | null; // "published" | "draft" | null — из каталога Book
  /** «Кому зайдёт» из readingGuide книги каталога (обогащается в снимке коллекции) */
  targetAudience?: string | null;
  /** Цитата из блока format_quote в contextChain книги (обогащается в снимке коллекции) */
  quote?: string | null;
  /** Полка: книга начинает новый ряд шкафа (явный разрыв ряда) */
  rowStart?: boolean;
}

export interface Tier {
  id: string;
  title: string;
  color: string;
  bookIds: string[];
  description?: string;
  height?: number;
  labelSize?: "xs" | "sm" | "md";
  labelWeight?: "thin" | "normal" | "bold" | "black";
  labelStyle?: "normal" | "italic";
  labelColor?: string;
}

export interface TierListData {
  tierIdToTempIdMap: Record<string, string>; // Карта соответствия временных ID тиров реальным ID
  id: string;
  title: string;
  description?: string | null;
  books: Record<string, Book>;
  tiers: Record<string, Tier>;
  tierOrder: string[];
  unrankedBookIds: string[];
  deletedTierIds?: number[];
  deletedBookIds?: number[];
  isPublic?: boolean;
}

// Импортируем и экспортируем типы из templates.ts
import type {
  Template,
  CreateTemplateData,
  UpdateTemplateData,
  TierTemplate,
  BookTemplate,
} from "./templates";
export type {
  Template,
  CreateTemplateData,
  UpdateTemplateData,
  TierTemplate,
  BookTemplate,
};

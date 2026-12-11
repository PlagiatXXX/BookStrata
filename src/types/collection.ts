import type { Book, Tier } from "@/types";

export type CollectionTierPreviewBook = {
  key: string; // ключ книги в collection.books
  slug: string | null;
  title: string;
  author: string | null;
  coverImageUrl: string;
};

export type CollectionTierPreview = {
  id: string;
  title: string; // "S", "A"…
  color: string;
  total: number; // всего книг в тире (для «+N»)
  books: CollectionTierPreviewBook[];
};

export type CollectionItem = {
  id: number;
  slug: string;
  title: string;
  type: "curated" | "literary"; // curated = тир-лист, literary = HTML-статья
  categoryId?: string | null;
  // Для curated (тир-лист):
  tiers?: Record<string, Tier>;
  tierOrder?: string[];
  books?: Record<string, Book>;
  unrankedBookIds?: string[];
  // Лёгкое превью первых тиров для карточек (приходит при ?tierPreview=true):
  topTiers?: CollectionTierPreview[];
  // Для literary (статья):
  content?: string; // HTML-контент
  // Общие:
  excerpt?: string;
  isFeatured: boolean;
  editorialNote?: string | null; // Редакционная заметка (содержит текст "Почему именно эти книги?")
  coverImageUrl: string;
  bookCovers?: string[]; // Массив обложек книг (3-4 шт), для превью
  tags: string[];
  isPublished: boolean;
  order: number;
  accentColor?: string; // Цветовая акцентная подсветка карточки (hex)
  theme?: string | null; // Тематический дизайн страницы ('autumn', 'horror', и т.д.)
  createdAt: string;
  updatedAt: string;
};

// Описывает одну книгу, как она приходит из Prisma
export interface ApiBook {
  id: number;
  title: string;
  author: string | null;
  coverImageUrl: string;
  description: string | null;
  thoughts: string | null;
  createdAt: string;
  slug?: string | null; // Страница каталога /books/{slug} (Фаза 5.3)
  status?: string | null; // "published" | "draft"
  authorSlug?: string | null; // Slug страницы автора /authors/{slug}
}

// Описывает размещение книги (BookPlacement)
export interface ApiBookPlacement {
  rank: number;
  thoughts?: string | null; // Личные мысли владельца листа (Фаза 2.3)
  coverImageUrl?: string | null; // Личная обложка владельца (Фаза 2.3)
  book: ApiBook;
}

// Описывает тир, как он приходит из Prisma
export interface ApiTier {
  id: number;
  title: string;
  color: string;
  rank: number;
  labelSize?: string;
  labelWeight?: string;
  labelStyle?: string;
  labelColor?: string;
  items: ApiBookPlacement[]; // Книги вложены сюда
}

// Описывает полный ответ от нашего GET /api/tier-lists/:id
import type { TierListShort } from "@/lib/tierListApi";

export interface ApiTierListResponse {
  id: string;
  slug?: string | null;
  title: string;
  description?: string | null;
  year: number | null;
  isPublic: boolean;
  coverImageUrl?: string | null;
  theme?: string;
  createdAt?: string;
  updatedAt?: string;
  user?: {
    id: number;
    username: string;
    avatarUrl?: string | null;
  };
  tiers: ApiTier[];
  unrankedBooks: ApiBookPlacement[];
  likesCount?: number;
  /** Похожие тир-листы (возвращаются только для публичных списков) */
  similar?: TierListShort[];
}

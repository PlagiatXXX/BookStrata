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

// Описывает тир-шаблон, как он приходит из API
export interface ApiTemplate {
  id: string;
  title: string;
  description?: string;
  tiers: ApiTierTemplate[];
  defaultBooks?: ApiBook[];
  isPublic: boolean;
  authorId?: string;
  createdAt: string;
  updatedAt: string;
}

// Описывает тир в шаблоне
export interface ApiTierTemplate {
  id: string;  // Prisma Template.tiers - это JSON поле, id хранится как строка
  name: string;
  color: string;
  order: number;
}

// Описывает ответ от API при получении списка шаблонов
export interface ApiTemplateListResponse {
  data: ApiTemplate[];
}

// Описывает ответ от API при получении одного шаблона
export interface ApiTemplateResponse {
  data: ApiTemplate;
}

// Описывает данные для создания шаблона
export interface CreateTemplateRequest {
  title: string;
  description?: string;
  tiers: ApiTierTemplate[];  // ApiTierTemplate теперь имеет id: string
  defaultBooks?: ApiBook[];
  isPublic?: boolean;
}

// Описывает данные для обновления шаблона
export interface UpdateTemplateRequest {
  title?: string;
  description?: string;
  tiers?: ApiTierTemplate[];  // ApiTierTemplate теперь имеет id: string
  defaultBooks?: ApiBook[];
  isPublic?: boolean;
}

import { z } from "zod";

// --- Zod схемы для валидации ---

const tierObjectSchema = z.object({
  id: z.string(),
  title: z.string(),
  color: z.string(),
  bookIds: z.array(z.string()).optional().default([]),
  description: z.string().nullable().optional(),
});

const bookObjectSchema = z.object({
  id: z.string(),
  title: z.string(),
  author: z.string().nullable().optional(),
  coverImageUrl: z.string(),
  description: z.string().nullable().optional(),
  thoughts: z.string().nullable().optional(),
  genre: z.string().nullable().optional(),
  tags: z.array(z.string()).optional(),
  rating: z.number().optional(),
  year: z.number().int().min(1000).max(2100).optional(), // Год издания карточки → Book.publishedYear (решение 13.08)
});

export const createCollectionSchema = z.object({
  title: z.string().min(1, "Title is required").max(255),
  type: z.enum(["curated", "literary"]),
  content: z.string().optional(),
  excerpt: z.string().max(300).optional(),
  coverImageUrl: z.string().optional().default(""),
  bookCovers: z.array(z.string()).optional().default([]),
  categoryId: z.string().optional(),
  tags: z.array(z.string()).optional().default([]),
  isPublished: z.boolean().optional().default(false),
  isFeatured: z.boolean().optional().default(false),
  order: z.number().int().optional().default(0),
  accentColor: z.string().optional(),
  theme: z.string().nullable().optional(),
  editorialNote: z.string().nullable().optional(),
  // Curated fields
  tiers: z.record(z.string(), tierObjectSchema).optional(),
  tierOrder: z.array(z.string()).optional(),
  books: z.record(z.string(), bookObjectSchema).optional(),
  unrankedBookIds: z.array(z.string()).optional(),
});

export const updateCollectionSchema = createCollectionSchema.partial();

export type CreateCollectionInput = z.infer<typeof createCollectionSchema>;
export type UpdateCollectionInput = z.infer<typeof updateCollectionSchema>;

export const parseUrlSchema = z.object({
  url: z.string().url("Некорректный URL"),
});

export type ParseUrlInput = z.infer<typeof parseUrlSchema>;

/** Поиск книги в каталоге по названию+автору (автозаполнение карточки подборки) */
export const matchBookSchema = z.object({
  title: z.string().trim().min(1, "Укажите название"),
  author: z.string().trim().optional(),
});

export type MatchBookInput = z.infer<typeof matchBookSchema>;

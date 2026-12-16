import { z } from "zod";

/**
 * Валидация числовой шкалы восприятия (0..100).
 */
const axisValue = z.number().min(0).max(100);

/**
 * 6 непрерывных психометрических осей восприятия Reading DNA.
 */
export const dnaAxesSchema = z.object({
  storyFocus: axisValue,
  emotionalWeight: axisValue,
  pace: axisValue,
  darkness: axisValue,
  scope: axisValue,
  complexity: axisValue,
});

export type DnaAxes = z.infer<typeof dnaAxesSchema>;

function normalizeBookTitle(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, " ");
}

function isSameBookItem(a: DnaBookItem, b: DnaBookItem): boolean {
  if (a.bookId && b.bookId && a.bookId === b.bookId) return true;
  return normalizeBookTitle(a.title) === normalizeBookTitle(b.title);
}

/**
 * Книга в профиле ДНК (Святыня или Криптонит).
 */
export const dnaBookItemSchema = z.object({
  title: z.string().trim().min(1, "Название книги обязательно").max(200),
  author: z.string().trim().max(200).optional(),
  bookId: z.number().int().positive().optional(),
  coverImageUrl: z
    .string()
    .max(1000, "Слишком длинный URL обложки")
    .refine(
      (val) => val === "" || /^https?:\/\/|^\//i.test(val),
      "Некорректный URL обложки"
    )
    .optional(),
});

export type DnaBookItem = z.infer<typeof dnaBookItemSchema>;

/**
 * Входные данные для создания / расчета Reading DNA.
 */
export const readingDnaInputSchema = z
  .object({
    axes: dnaAxesSchema,
    favoriteBooks: z
      .array(dnaBookItemSchema)
      .length(3, "Необходимо указать ровно 3 любимые книги"),
    kryptoniteBook: dnaBookItemSchema.nullable().optional(),
    likedGenres: z.array(z.string().max(100)).max(3).default([]),
    dislikedGenres: z.array(z.string().max(100)).max(3).default([]),
    favoriteAuthors: z.array(z.string().max(100)).max(5).default([]),
    customName: z.string().max(50).optional(),
    theme: z.enum(["dark", "craft"]).default("dark"),
    guestToken: z.string().max(100).optional(),
  })
  .superRefine((data, ctx) => {
    for (let i = 0; i < data.favoriteBooks.length; i++) {
      for (let j = i + 1; j < data.favoriteBooks.length; j++) {
        if (isSameBookItem(data.favoriteBooks[i]!, data.favoriteBooks[j]!)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["favoriteBooks", j],
            message: "Нельзя добавлять одну и ту же книгу несколько раз",
          });
          return;
        }
      }
    }
    if (
      data.kryptoniteBook &&
      data.favoriteBooks.some((fav) => isSameBookItem(fav, data.kryptoniteBook!))
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["kryptoniteBook"],
        message: "Любимая книга не может одновременно быть криптонитом",
      });
    }
  });

export type ReadingDnaInput = z.infer<typeof readingDnaInputSchema>;

/**
 * Входные данные для проведения дуэли вкусов.
 */
export const readingDnaDuelInputSchema = z
  .object({
    targetTicketNumber: z.string().min(1, "Номер билета цели обязателен"),
    challengerTicketNumber: z.string().optional(),
    challengerName: z.string().max(50).optional(),
    challengerDna: readingDnaInputSchema.optional(),
  })
  .refine(
    (data) => Boolean(data.challengerTicketNumber || data.challengerDna),
    {
      message:
        "Необходимо передать либо challengerTicketNumber, либо объект challengerDna",
    }
  );

export type ReadingDnaDuelInput = z.infer<typeof readingDnaDuelInputSchema>;

/**
 * Входные данные для фиксации шеринга билета.
 */
export const readingDnaShareInputSchema = z.object({
  ticketNumber: z.string().min(1, "Номер билета обязателен"),
});

export type ReadingDnaShareInput = z.infer<typeof readingDnaShareInputSchema>;

/**
 * Входные данные для привязки гостевого билета к аккаунту после входа/регистрации.
 */
export const readingDnaClaimInputSchema = z.object({
  guestToken: z.string().min(1, "guestToken обязателен").max(100),
});

export type ReadingDnaClaimInput = z.infer<typeof readingDnaClaimInputSchema>;

/**
 * Локальная дата среза дня в формате YYYY-MM-DD.
 */
export const dailyLocalDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Ожидается дата YYYY-MM-DD");

/**
 * Входные данные для ответа на вопрос среза дня.
 */
export const dailyAnswerInputSchema = z.object({
  templateId: z.string().min(1).max(80),
  optionIndex: z.number().int().min(0).max(3),
  localDate: dailyLocalDateSchema,
  guestToken: z.string().min(8).max(80).optional(),
});

export type DailyAnswerInput = z.infer<typeof dailyAnswerInputSchema>;

/**
 * Входные данные для замены вопроса среза дня.
 */
export const dailyReplaceInputSchema = z.object({
  localDate: dailyLocalDateSchema,
  guestToken: z.string().min(8).max(80).optional(),
});

export type DailyReplaceInput = z.infer<typeof dailyReplaceInputSchema>;

/**
 * Query-параметры GET /daily. Повторяющийся параметр даёт массив в query
 * и не проходит z.string() — ручка отвечает 400, а не падает в Prisma.
 */
export const dailyQuerySchema = z.object({
  localDate: dailyLocalDateSchema,
  guestToken: z.string().min(8).max(80).optional(),
});

export type DailyQuery = z.infer<typeof dailyQuerySchema>;

/**
 * Схема ответа публичного / сохраненного билета Reading DNA.
 */
export const readingDnaResponseSchema = z.object({
  id: z.number(),
  ticketNumber: z.string(),
  customName: z.string().nullable().optional(),
  archetype: z.string(),
  archetypeName: z.string(),
  archetypeDesc: z.string().nullable().optional(),
  motto: z.string().nullable().optional(),
  theme: z.string(),
  axes: dnaAxesSchema,
  favoriteBooks: z.array(dnaBookItemSchema),
  kryptoniteBook: dnaBookItemSchema.nullable().optional(),
  likedGenres: z.array(z.string()),
  dislikedGenres: z.array(z.string()),
  favoriteAuthors: z.array(z.string()),
  shareUrl: z.string().nullable().optional(),
  shortCode: z.string().nullable().optional(),
  qrCodeUrl: z.string().nullable().optional(),
  ticketImageUrl: z.string().nullable().optional(),
  viewsCount: z.number().default(0),
  shareCount: z.number().default(0),
  duelsCount: z.number().default(0),
  retestCount: z.number().default(0),
  retestsLeft: z.number().default(3),
  createdAt: z.union([z.string(), z.date()]),
});

export const MAX_DNA_RETESTS = 3;

export const axisRangeSchema = z.object({
  min: z.number().min(0).max(100),
  max: z.number().min(0).max(100),
});

export const casteInfoSchema = z.object({
  id: z.enum(["mind", "abyss", "action", "light"]),
  name: z.string(),
  sealColor: z.string(),
  badgeClass: z.string(),
});

export const archetypeCatalogItemSchema = z.object({
  id: z.string(),
  number: z.number(),
  caste: casteInfoSchema,
  rarity: z.number(),
  names: z.object({
    dark: z.string(),
    craft: z.string(),
  }),
  description: z.string(),
  quote: z.string(),
  specialSign: z.string(),
  axisRanges: z.object({
    storyFocus: axisRangeSchema,
    emotionalWeight: axisRangeSchema,
    pace: axisRangeSchema,
    darkness: axisRangeSchema,
    scope: axisRangeSchema,
    complexity: axisRangeSchema,
  }),
});

export type ArchetypeCatalogItem = z.infer<typeof archetypeCatalogItemSchema>;

export const dnaArchetypesResponseSchema = z.object({
  archetypes: z.array(archetypeCatalogItemSchema),
});


export type ReadingDnaResponse = z.infer<typeof readingDnaResponseSchema>;

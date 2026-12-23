import { z } from "zod";

/** Статусы книги в «Моей полке» */
export const shelfStatusSchema = z.enum([
  "read",
  "want_to_read",
  "reading",
  "anhol",
]);
export type ShelfStatus = z.infer<typeof shelfStatusSchema>;

// Используется только для вывода типа UpdateReadingSessionBody; body валидируется JSON Schema ниже
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const readingSessionUpdateBodySchema = z
  .object({
    currentPage: z.number().int().min(0).nullable().optional(),
    startedAt: z.string().datetime().nullable().optional(),
    finishedAt: z.string().datetime().nullable().optional(),
    rating: z.number().min(1).max(10).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0);

// Используется только для вывода типа UpdatePlannedStartDateBody
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const plannedStartDateBodySchema = z.object({
  plannedStartAt: z.string().datetime().nullable(),
});

// Используется только для вывода типов (SetShelfStatusBody) — body валидируется JSON Schema ниже
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const setStatusBodySchema = z.object({
  status: shelfStatusSchema,
  // Данные книги для find-or-create: нужны, когда bookId не число
  // (книги коллекций имеют строковые id и не существуют в таблице Book)
  book: z
    .object({
      title: z.string().min(1).max(500),
      author: z.string().max(300).optional(),
      coverImageUrl: z.string().max(500).optional(),
      genre: z.string().max(200).optional(),
      description: z.string().max(5000).optional(),
      slug: z.string().max(300).optional(),
      pageCount: z.number().int().positive().optional(),
      externalId: z.string().max(200).optional(),
      source: z.enum(["google_books", "open_library", "livelib"]).optional(),
      publishedYear: z.number().int().min(0).max(2100).optional(),
    })
    .optional(),
  reason: z.string().max(500).optional(),
});

// Используется только для вывода типов (ShelfImportBody) — body валидируется JSON Schema ниже
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const importBodySchema = z.object({
  items: z
    .array(
      z.object({
        bookKey: z.string().min(1).max(300),
        status: shelfStatusSchema,
        plannedStartAt: z.string().datetime().nullable().optional(),
        reason: z.string().max(500).optional(),
        readingSessions: z
          .array(
            z.object({
              clientId: z.string().min(1).max(100).optional(),
              startedAt: z.string().datetime().nullable(),
              finishedAt: z.string().datetime().nullable(),
              currentPage: z.number().int().min(0).nullable(),
              rating: z.number().min(1).max(10).nullable(),
            }),
          )
          .max(100)
          .optional(),
        book: z
          .object({
            title: z.string().min(1).max(500),
            author: z.string().max(300).optional(),
            coverImageUrl: z.string().max(500).optional(),
            genre: z.string().max(200).optional(),
            description: z.string().max(5000).optional(),
            slug: z.string().max(300).optional(),
            pageCount: z.number().int().positive().optional(),
            externalId: z.string().max(200).optional(),
            source: z
              .enum(["google_books", "open_library", "livelib"])
              .optional(),
            publishedYear: z.number().int().min(0).max(2100).optional(),
          })
          .optional(),
      }),
    )
    .max(1000, "Слишком много книг в полке"),
  // Пропускать книги, которые уже стоят на полке (LiveLib-импорт: существующие
  // статусы пользователя не перезаписываем)
  skipExisting: z.boolean().optional(),
});

// Используется только для вывода типов (ShelfRemoveBooksBody) — body валидируется JSON Schema ниже
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const removeBooksBodySchema = z.object({
  bookKeys: z.array(z.string().min(1).max(300)).max(1000),
});

/**
 * ВАЖНО: в этой версии zod-to-json-schema возвращает пустую обёртку
 * для не-именованных схем, поэтому body-схемы пишем вручную (JSON Schema),
 * как это сделано в ratings.route.ts.
 */
export const setShelfStatusSchema = {
  description: "Установить статус книги в «Моей полке» (upsert)",
  tags: ["Shelf"],
  body: {
    type: "object",
    required: ["status"],
    properties: {
      status: {
        type: "string",
        enum: ["read", "want_to_read", "reading", "anhol"],
      },
      reason: { type: "string", maxLength: 500 },
      book: {
        type: "object",
        properties: {
          title: { type: "string", minLength: 1, maxLength: 500 },
          author: { type: "string", maxLength: 300 },
          coverImageUrl: { type: "string", maxLength: 500 },
          genre: { type: "string", maxLength: 200 },
          description: { type: "string", maxLength: 5000 },
          slug: { type: "string", maxLength: 300 },
          pageCount: { type: "integer", minimum: 1 },
          externalId: { type: "string", maxLength: 200 },
          source: {
            type: "string",
            enum: ["google_books", "open_library", "livelib"],
          },
          publishedYear: { type: "integer", minimum: 0, maximum: 2100 },
        },
        additionalProperties: false,
      },
    },
    additionalProperties: false,
  },
} as const;

export const updateReadingSessionSchema = {
  description: "Обновить прогресс и данные сессии чтения",
  tags: ["Shelf"],
  body: {
    type: "object",
    minProperties: 1,
    properties: {
      currentPage: {
        anyOf: [{ type: "integer", minimum: 0 }, { type: "null" }],
      },
      startedAt: {
        anyOf: [{ type: "string", format: "date-time" }, { type: "null" }],
      },
      finishedAt: {
        anyOf: [{ type: "string", format: "date-time" }, { type: "null" }],
      },
      rating: {
        anyOf: [{ type: "number", minimum: 1, maximum: 10 }, { type: "null" }],
      },
    },
    additionalProperties: false,
  },
} as const;

export const createReadingSessionSchema = {
  ...updateReadingSessionSchema,
  description: "Создать запись чтения",
} as const;

export const updatePlannedStartDateSchema = {
  description: "Установить желаемую дату начала чтения",
  tags: ["Shelf"],
  body: {
    type: "object",
    required: ["plannedStartAt"],
    properties: {
      plannedStartAt: {
        anyOf: [{ type: "string", format: "date-time" }, { type: "null" }],
      },
    },
    additionalProperties: false,
  },
} as const;

// Keep the runtime Zod schema as the source for the request type.
export type UpdateReadingSessionBody = z.infer<
  typeof readingSessionUpdateBodySchema
>;
export type UpdatePlannedStartDateBody = z.infer<
  typeof plannedStartDateBodySchema
>;

export const importShelfSchema = {
  description: "Импортировать гостевую полку в аккаунт (merge по bookKey)",
  tags: ["Shelf"],
  body: {
    type: "object",
    required: ["items"],
    properties: {
      items: {
        type: "array",
        maxItems: 1000,
        items: {
          type: "object",
          required: ["bookKey", "status"],
          properties: {
            bookKey: { type: "string", minLength: 1, maxLength: 300 },
            status: {
              type: "string",
              enum: ["read", "want_to_read", "reading", "anhol"],
            },
            plannedStartAt: {
              anyOf: [
                { type: "string", format: "date-time" },
                { type: "null" },
              ],
            },
            reason: { type: "string", maxLength: 500 },
            readingSessions: {
              type: "array",
              maxItems: 100,
              items: {
                type: "object",
                required: ["startedAt", "finishedAt", "currentPage", "rating"],
                properties: {
                  clientId: { type: "string", minLength: 1, maxLength: 100 },
                  startedAt: {
                    anyOf: [
                      { type: "string", format: "date-time" },
                      { type: "null" },
                    ],
                  },
                  finishedAt: {
                    anyOf: [
                      { type: "string", format: "date-time" },
                      { type: "null" },
                    ],
                  },
                  currentPage: {
                    anyOf: [{ type: "integer", minimum: 0 }, { type: "null" }],
                  },
                  rating: {
                    anyOf: [
                      { type: "integer", minimum: 1, maximum: 10 },
                      { type: "null" },
                    ],
                  },
                },
                additionalProperties: false,
              },
            },
            book: {
              type: "object",
              properties: {
                title: { type: "string", minLength: 1, maxLength: 500 },
                author: { type: "string", maxLength: 300 },
                coverImageUrl: { type: "string", maxLength: 500 },
                genre: { type: "string", maxLength: 200 },
                description: { type: "string", maxLength: 5000 },
                slug: { type: "string", maxLength: 300 },
                pageCount: { type: "integer", minimum: 1 },
                externalId: { type: "string", maxLength: 200 },
                source: {
                  type: "string",
                  enum: ["google_books", "open_library", "livelib"],
                },
                publishedYear: { type: "integer", minimum: 0, maximum: 2100 },
              },
              additionalProperties: false,
            },
          },
          additionalProperties: false,
        },
      },
      skipExisting: {
        type: "boolean",
        description:
          "Пропускать книги, уже стоящие на полке (существующие статусы не перезаписывать)",
      },
    },
    additionalProperties: false,
  },
} as const;

export const removeShelfBooksSchema = {
  description: "Снять отметки с набора книг (секция полки или вся полка)",
  tags: ["Shelf"],
  body: {
    type: "object",
    required: ["bookKeys"],
    properties: {
      bookKeys: {
        type: "array",
        maxItems: 1000,
        items: { type: "string", minLength: 1, maxLength: 300 },
      },
    },
    additionalProperties: false,
  },
} as const;

// Используется только для вывода типа ReorderShelfBody — body валидируется JSON Schema ниже
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const reorderBodySchema = z.object({
  bookIds: z.array(z.number().int().positive()).min(1).max(10000),
  status: shelfStatusSchema.optional(),
  rowStartIds: z.array(z.number().int().positive()).max(10000).optional(),
});

export const reorderShelfSchema = {
  description: "Переупорядочить книги полки drag-and-drop (порядок внутри статуса)",
  tags: ["Shelf"],
  body: {
    type: "object",
    required: ["bookIds"],
    properties: {
      bookIds: {
        type: "array",
        minItems: 1,
        maxItems: 10000,
        items: { type: "integer", minimum: 1 },
      },
      status: {
        type: "string",
        enum: ["read", "want_to_read", "reading", "anhol"],
      },
      rowStartIds: {
        type: "array",
        maxItems: 10000,
        items: { type: "integer", minimum: 1 },
        description: "Книги, начинающие новый ряд шкафа (явные разрывы рядов)",
      },
    },
    additionalProperties: false,
  },
} as const;

export type ReorderShelfBody = z.infer<typeof reorderBodySchema>;
export type SetShelfStatusBody = z.infer<typeof setStatusBodySchema>;
export type ShelfImportBody = z.infer<typeof importBodySchema>;
export type ShelfRemoveBooksBody = z.infer<typeof removeBooksBodySchema>;

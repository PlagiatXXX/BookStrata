// backend/src/modules/admin-books/admin-books.route.ts
// Админка каталога книг (Фаза 7, seobook.md). Все роуты — только admin.
import type { FastifyPluginAsync, FastifyReply } from "fastify";
import { getBookEditorMode, setBookEditorMode } from "./editorMode.service.js";
import { z, ZodError } from "zod";
import { authMiddleware } from "../auth/auth.middleware.js";
import { requireRole } from "../../middleware/requireRole.js";
import { uploadBase64WithOg } from "../../lib/upload.js";
import { validateImageSize } from "../../lib/validators.js";
import { createApiError, createSuccessResponse, ErrorCodes, type ErrorCode } from "../../lib/api-response.js";
import {
  AdminBookError,
  isSeriesRoleValue,
  listBooks,
  getBookAdmin,
  updateBookAdmin,
  publishBookById,
  unpublishBookById,
  enrichBookFromGoogle,
  mergeBooksByIds,
  topBooksByViews,
  listBookComments,
  updateCommentAdmin,
  deleteCommentAdmin,
  createBookAdmin,
  updateBookCharactersAdmin,
  isContextReviewConclusion,
  type BookUpdateInput,
  type BookCreateInput,
} from "./admin-books.service.js";
import { getBookUsage } from "./bookUsage.service.js";
import { ConflictError, NotFoundError, ValidationError } from "../../lib/errors.js";
import { editorialDraftBodySchema, editorialPublishSchema } from "./editorialDraft.schema.js";
import { publishEditorial } from './editorialPublish.service.js';
import { invalidateTrendingCache } from '../books/trending.service.js';
import { getEditorialDraft, saveEditorialDraft } from "./editorialDraft.service.js";
import { bookCharactersListSchema } from "../characters/characters.schema.js";
import {
  processAndUploadAnimatedCover,
  VideoProcessingError,
  type CropPosition,
  type VideoProcessingMode,
  type VideoAspectRatio,
} from "./video-processor.service.js";

const putBookCharactersBodySchema = z.object({
  items: bookCharactersListSchema,
});

const mergeBookBodySchema = z.object({
  targetId: z.number().int().positive(),
});

const editorialBookId = z.string().regex(/^[1-9]\d{0,9}$/, "Некорректный ID книги")
  .transform(Number).pipe(z.int().max(2_147_483_647));

function parsePositiveIntId(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

const handleError = (error: unknown, reply: {
  code: (code: number) => { send: (payload: unknown) => unknown };
}) => {
  if (error instanceof ConflictError) return reply.code(409).send(createApiError(ErrorCodes.CONFLICT, error.message));
  if (error instanceof AdminBookError) {
    const map: Record<string, number> = {
      book_not_found: 404,
      invalid_slug: 400,
      slug_exists: 409,
      invalid_merge: 400,
      already_merged: 409,
      editorial_conflict: 409,
      cannot_merge_published_into_draft: 409,
      google_empty: 404,
      invalid_comment_content: 400,
      book_from_tier_list: 409,
      create_failed: 500,
    };
    return reply.code(map[error.code] ?? 400).send(
      createApiError(error.code as ErrorCode, error.message),
    );
  }
  // ZodError от readingGuideSchema / readingProfileSchema / bookCharactersListSchema / mergeBookBodySchema
  if (error instanceof ZodError) {
    return reply.code(400).send(
      createApiError(
        ErrorCodes.VALIDATION_ERROR,
        error.issues[0]?.message ?? "Невалидная структура данных книги",
        error.issues,
      ),
    );
  }
  throw error;
};

function handleDraftError(error: unknown, reply: Parameters<typeof handleError>[1]) {
  if (error instanceof NotFoundError) {
    return reply.code(404).send(createApiError(ErrorCodes.BOOK_NOT_FOUND, error.message));
  }
  if (error instanceof ConflictError || error instanceof ValidationError) {
    const code = error instanceof ConflictError ? ErrorCodes.CONFLICT : ErrorCodes.VALIDATION_ERROR;
    return reply.code(error.statusCode).send(createApiError(code, error.message, error.details));
  }
  return handleError(error, reply);
}

const editorModeBody = z.strictObject({ enabled: z.boolean() });

function editorialUnavailable(reply: FastifyReply) {
  return reply.code(503).send(createApiError(ErrorCodes.SERVICE_UNAVAILABLE,
    'Редактор временно отключён. Сохранённые черновики останутся доступны после включения.'));
}

function legacyUnavailable(reply: FastifyReply) {
  return reply.code(409).send(createApiError(ErrorCodes.CONFLICT,
    'Для изменения книги откройте редактор заново из каталога.'));
}

export const adminBooksRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("preHandler", authMiddleware);
  fastify.addHook("preHandler", requireRole("admin"));

  const draftUrl = "/:id/editorial-draft";
  const draftDocs = { tags: ["Admin Books"], security: [{ bearerAuth: [] }] };
  fastify.put('/editorial-mode', {
    schema: { ...draftDocs, summary: 'Выбрать редактор книг для всех администраторов',
      description: 'Тело: { enabled: boolean }. Возвращает editorialEnabled и editorialLocked. 409 — режим закреплён на сервере.' },
  }, async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store');
    try {
      const { enabled } = editorModeBody.parse(request.body);
      const mode = await setBookEditorMode(enabled);
      request.log.info({ userId: request.user!.userId, enabled }, 'Изменён режим редактора книг');
      return reply.send(createSuccessResponse(mode));
    } catch (error) {
      return handleError(error, reply);
    }
  });

  fastify.get<{ Params: { id: string } }>(draftUrl, {
    schema: { ...draftDocs, summary: "Открыть черновик, последнюю редакцию или карточку каталога без записи",
      description: '503 — редактор временно отключён.' },
  }, async (request, reply) => {
    reply.header("Cache-Control", "private, no-store");
    if (!(await getBookEditorMode()).editorialEnabled) return editorialUnavailable(reply);
    try {
      const bookId = editorialBookId.parse(request.params.id);
      return reply.send(createSuccessResponse(await getEditorialDraft(bookId)));
    } catch (error) {
      return handleDraftError(error, reply);
    }
  });

  fastify.put<{ Params: { id: string } }>(draftUrl, {
    bodyLimit: 1024 * 1024,
    schema: { ...draftDocs, summary: "Сохранить редакторский черновик целиком",
      description: "expectedVersion — version из GET без преобразований (строка catalog:… для первого сохранения, далее число). payload — форма со schemaVersion: 1. При конфликте версий — 409 и currentVersion. Публичная книга не меняется. 503 — редактор временно отключён.",
    },
  }, async (request, reply) => {
    reply.header("Cache-Control", "private, no-store");
    if (!(await getBookEditorMode()).editorialEnabled) return editorialUnavailable(reply);
    try {
      const bookId = editorialBookId.parse(request.params.id);
      const input = editorialDraftBodySchema.parse(request.body);
      const result = await saveEditorialDraft(bookId, request.user!.userId, input);
      return reply.send(createSuccessResponse(result));
    } catch (error) {
      return handleDraftError(error, reply);
    }
  });

  // GET /api/admin/books — листинг с фильтрами
  fastify.get<{
    Querystring: {
      q?: string;
      status?: string;
      genre?: string;
      duplicatesOnly?: string;
      origin?: string;
      authorId?: string;
      seriesRole?: string;
      review?: string;
      sort?: string;
      offset?: string;
      limit?: string;
    };
  }>("/", async (request, reply) => {
    const origin = request.query.origin === "tier-list" || request.query.origin === "catalog"
      ? request.query.origin
      : undefined;
    const authorId = Number(request.query.authorId);
    const result = await listBooks({
      q: request.query.q,
      status: request.query.status,
      genre: request.query.genre,
      duplicatesOnly: request.query.duplicatesOnly === "true",
      origin,
      authorId: request.query.authorId && Number.isInteger(authorId) ? authorId : undefined,
      seriesRole: isSeriesRoleValue(request.query.seriesRole)
        ? request.query.seriesRole
        : undefined,
      review:
        request.query.review === "none" ||
        isContextReviewConclusion(request.query.review)
          ? request.query.review
          : undefined,
      sort: request.query.sort,
      offset: Number(request.query.offset ?? 0),
      limit: Number(request.query.limit ?? 50),
    });
    const mode = await getBookEditorMode();
    return reply.header('Cache-Control', 'private, no-store').send(createSuccessResponse({ ...result, ...mode }));
  });

  // POST /api/admin/books — создание новой книги (draft)
  fastify.post<{
    Body: BookCreateInput;
  }>("/", async (request, reply) => {
    try {
      const mode = await getBookEditorMode();
      const book = await createBookAdmin(request.body, request.user?.userId);
      return reply.code(201).send(createSuccessResponse({ ...book, ...mode }));
    } catch (error) {
      return handleError(error, reply);
    }
  });

  // GET /api/admin/books/top-views — топ книг по просмотрам
  fastify.get<{ Querystring: { limit?: string } }>("/top-views", async (request, reply) => {
    const result = await topBooksByViews(Number(request.query.limit ?? 10));
    return reply.send(createSuccessResponse({ items: result }));
  });

  // GET /api/admin/books/comments — модерация комментариев
  fastify.get<{
    Querystring: { bookId?: string; q?: string; offset?: string; limit?: string };
  }>("/comments", async (request, reply) => {
    const result = await listBookComments({
      bookId: request.query.bookId ? Number(request.query.bookId) : undefined,
      q: request.query.q,
      offset: Number(request.query.offset ?? 0),
      limit: Number(request.query.limit ?? 50),
    });
    return reply.send(createSuccessResponse(result));
  });

  // PATCH /api/admin/books/comments/:id — редактирование (admin)
  fastify.patch<{ Params: { id: string }; Body: { content: string } }>(
    "/comments/:id",
    async (request, reply) => {
      try {
        const comment = await updateCommentAdmin(Number(request.params.id), request.body.content);
        return reply.send(createSuccessResponse(comment));
      } catch (error) {
        return handleError(error, reply);
      }
    },
  );

  // DELETE /api/admin/books/comments/:id — удаление (cascade на replies)
  fastify.delete<{ Params: { id: string } }>("/comments/:id", async (request, reply) => {
    try {
      await deleteCommentAdmin(Number(request.params.id));
      return reply.send(createSuccessResponse({ success: true }));
    } catch (error) {
      return handleError(error, reply);
    }
  });

  // GET /api/admin/books/:id — полная книга
  fastify.get<{ Params: { id: string } }>("/:id", async (request, reply) => {
    const bookId = parsePositiveIntId(request.params.id);
    if (bookId === null) {
      return reply
        .code(400)
        .send(createApiError(ErrorCodes.VALIDATION_ERROR, "Некорректный ID книги"));
    }
    const book = await getBookAdmin(bookId);
    if (!book) {
      return reply.code(404).send(createApiError(ErrorCodes.NOT_FOUND, "Книга не найдена"));
    }
    const usage = await getBookUsage(bookId);
    return reply.send(createSuccessResponse({ ...book, usage }));
  });

  // PATCH /api/admin/books/:id — правка полей + slug (с историей)
  fastify.patch<{ Params: { id: string }; Body: BookUpdateInput }>(
    "/:id",
    async (request, reply) => {
      if ((await getBookEditorMode()).editorialEnabled) return legacyUnavailable(reply);
      try {
        const book = await updateBookAdmin(Number(request.params.id), request.body);
        return reply.send(createSuccessResponse(book));
      } catch (error) {
        return handleError(error, reply);
      }
    },
  );

  // PUT /api/admin/books/:id/characters — полная замена персонажей книги
  fastify.put<{ Params: { id: string }; Body: unknown }>(
    "/:id/characters",
    async (request, reply) => {
      if ((await getBookEditorMode()).editorialEnabled) return legacyUnavailable(reply);
      const bookId = parsePositiveIntId(request.params.id);
      if (bookId === null) {
        return reply
          .code(400)
          .send(createApiError(ErrorCodes.VALIDATION_ERROR, "Некорректный ID книги"));
      }
      try {
        const { items } = putBookCharactersBodySchema.parse(request.body);
        const saved = await updateBookCharactersAdmin(bookId, items);
        return reply.send(createSuccessResponse({ characters: saved }));
      } catch (error) {
        return handleError(error, reply);
      }
    },
  );

  // POST /upload-cover — загрузить обложку книги (base64 → S3/CDN)
  fastify.post<{ Body: { coverImageUrl: string } }>(
    "/upload-cover",
    async (request, reply) => {
      const { coverImageUrl } = request.body;

      if (!coverImageUrl || !coverImageUrl.startsWith("data:")) {
        return reply.code(400).send(createApiError(ErrorCodes.INVALID_FORMAT, "Invalid image format"));
      }

      const sizeError = validateImageSize(coverImageUrl);
      if (sizeError) {
        return reply.code(400).send(createApiError(ErrorCodes.VALIDATION_ERROR, sizeError));
      }

      try {
        const uploadResult = await uploadBase64WithOg(
          coverImageUrl,
          "tiermaker-pro/book-covers",
          640,
        );
        return reply.code(200).send({ data: { coverImageUrl: uploadResult.url, ogImageUrl: uploadResult.ogUrl } });
      } catch (error: unknown) {
        if (error && typeof error === 'object' && 'statusCode' in error) {
          const err = error as { statusCode: number; message: string };
          return reply.code(err.statusCode).send(createApiError(ErrorCodes.INTERNAL_ERROR, err.message));
        }
        fastify.log.error({ error: String(error) }, "Failed to upload book cover");
        return reply.code(500).send(createApiError(ErrorCodes.UPLOAD_FAILED, "Failed to upload image"));
      }
    },
  );

  // POST /upload-animated-cover — загрузка и сжатие видео (ffmpeg) + постер WebP
  fastify.post<{
    Body: {
      videoBase64: string;
      mode?: VideoProcessingMode;
      cropOffset?: number;
      cropPosition?: CropPosition;
      aspectRatio?: VideoAspectRatio;
    };
  }>(
    "/upload-animated-cover",
    async (request, reply) => {
      const { videoBase64, mode, cropOffset, cropPosition, aspectRatio } = request.body;

      if (!videoBase64 || typeof videoBase64 !== "string") {
        return reply.code(400).send(createApiError(ErrorCodes.INVALID_FORMAT, "Не переданы данные видео"));
      }

      // Проверяем префикс base64 видео
      const match = videoBase64.match(/^data:video\/([a-zA-Z0-9.-]+);base64,(.+)$/);
      const rawBase64 = match?.[2] ?? videoBase64.replace(/^data:[^;]+;base64,/, "");

      const videoBuffer = Buffer.from(rawBase64, "base64");
      if (videoBuffer.length === 0) {
        return reply.code(400).send(createApiError(ErrorCodes.INVALID_FORMAT, "Некорректный base64 для видео"));
      }

      try {
        const result = await processAndUploadAnimatedCover(videoBuffer, {
          folder: "tiermaker-pro/book-covers",
          mode,
          cropOffset,
          cropPosition,
          aspectRatio,
        });
        return reply.code(200).send(createSuccessResponse(result));
      } catch (error: unknown) {
        if (error instanceof VideoProcessingError) {
          return reply.code(400).send(createApiError(ErrorCodes.VALIDATION_ERROR, error.message));
        }
        fastify.log.error({ error: String(error) }, "Failed to process animated book cover");
        return reply.code(500).send(createApiError(ErrorCodes.UPLOAD_FAILED, "Не удалось обработать видео"));
      }
    },
  );

  // POST /api/admin/books/:id/publish — через publishBook() (инвариант полноты)
  fastify.post<{ Params: { id: string } }>("/:id/publish", {
    bodyLimit: 1024 * 1024,
    schema: { ...draftDocs, summary: 'Опубликовать книгу или её новую редакцию',
      description: 'expectedVersion и payload как в PUT. preview: true — только проверка, без записи. Ответ review требует подтверждения с token и решением по каждой паре. published содержит bookId, slug и version. 409 — конфликт версий или устаревшая форма, 422 — неполные данные, 503 — редактор временно отключён.' },
  }, async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store');
    try {
      const id = editorialBookId.parse(request.params.id);
      const { editorialEnabled } = await getBookEditorMode();
      if (request.body !== undefined) {
        if (!editorialEnabled) return editorialUnavailable(reply);
        const result = await publishEditorial(id, request.user!.userId, editorialPublishSchema.parse(request.body));
        if (result.status === 'invalid') return reply.code(422).send(createApiError(ErrorCodes.VALIDATION_ERROR, result.errors.join('; '), result.errors));
        if (result.status === 'published') invalidateTrendingCache();
        return reply.send(createSuccessResponse(result));
      }
      if (editorialEnabled) return legacyUnavailable(reply);
      const result = await publishBookById(id);
      return reply.send(createSuccessResponse(result));
    } catch (error) {
      if (error instanceof Error && error.name === "IncompleteBookError") {
        return reply.code(422).send(
          createApiError(ErrorCodes.VALIDATION_ERROR, error.message),
        );
      }
      return handleDraftError(error, reply);
    }
  });

  // POST /api/admin/books/:id/unpublish — возврат в draft
  fastify.post<{ Params: { id: string } }>("/:id/unpublish", async (request, reply) => {
    try {
      const { editorialEnabled } = await getBookEditorMode();
      const book = await unpublishBookById(Number(request.params.id), editorialEnabled);
      return reply.send(createSuccessResponse(book));
    } catch (error) {
      return handleError(error, reply);
    }
  });

  // POST /api/admin/books/:id/enrich — обогащение из Google Books
  fastify.post<{ Params: { id: string } }>("/:id/enrich", async (request, reply) => {
    if ((await getBookEditorMode()).editorialEnabled) return legacyUnavailable(reply);
    try {
      const result = await enrichBookFromGoogle(Number(request.params.id));
      return reply.send(createSuccessResponse(result));
    } catch (error) {
      return handleError(error, reply);
    }
  });

  // POST /api/admin/books/:id/merge — ручной merge { targetId } — канон
  fastify.post<{ Params: { id: string }; Body: unknown }>(
    "/:id/merge",
    async (request, reply) => {
      if ((await getBookEditorMode()).editorialEnabled) return legacyUnavailable(reply);
      const bookId = parsePositiveIntId(request.params.id);
      if (bookId === null) {
        return reply
          .code(400)
          .send(createApiError(ErrorCodes.VALIDATION_ERROR, "Некорректный ID книги"));
      }
      try {
        const { targetId } = mergeBookBodySchema.parse(request.body);
        const canon = await mergeBooksByIds(bookId, targetId);
        return reply.send(createSuccessResponse(canon));
      } catch (error) {
        return handleError(error, reply);
      }
    },
  );
};

export default adminBooksRoutes;

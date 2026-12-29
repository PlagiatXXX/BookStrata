/* eslint-disable @typescript-eslint/no-explicit-any */
// backend/src/modules/tier-lists/tierList.route.ts
import type { FastifyInstance, FastifyRequest } from "fastify";
import { eventBus } from "../../lib/event-emitter.js";
import { authMiddleware } from "../auth/auth.middleware.js";
import { createLogger } from "../../lib/logger.js";
import * as service from "./tierList.service.js";
import * as schema from "./tierList.schema.js";
import { SaveConflict } from './saveConflict.js';
import { uploadBase64, uploadFromUrl, uploadBase64WithOg, uploadFromUrlWithOg } from "../../lib/upload.js";
import { config } from "../../config/env.js";
import { assertImageAllowed } from "../../lib/nsfw-check.js";
import { validateImageSize } from "../../lib/validators.js";
import type {
  GetTierListsQuery,
  CreateTierListBody,
} from "./tierList.schema.js";
import {
  like,
  unlike,
  getLikesWithStatus,
} from "./likes/likes.service.js";
import {
  getFavoritesPreview,
  collectFavorites,
} from "./tierList.favorites.service.js";
import { addBooksToTierList } from "./tierList.service.js";
import { ErrorCodes, createApiError, createSuccessResponse } from "../../lib/api-response.js";
import { isStaff, requireRole } from "../../middleware/requireRole.js";
import { replacePlacementCover } from "./adminCover.service.js";

// Логгер для роутов тир-листов
const logger = createLogger("TierListsRoutes", { color: "cyan" });

/** Ограничение ширины обложек книг (640px) покрывает Retina 2x для карточек и модалок,
 *  избегая раздувания WebP до 1600px и экономит 80-90% трафика/VRAM при скролле */
const BOOK_COVER_MAX_WIDTH = 640;

// Опциональный middleware - ничего не делает, так как request.user
// уже заполняется глобальным плагином authPlugin, если токен верный.
// Оставляем для совместимости с текущими определениями роутов.
async function optionalAuthMiddleware(_request: FastifyRequest) {
  void _request;
  // Ничего не делаем
}

async function runWithConcurrency<T, R>(
  items: T[],
  fn: (item: T) => Promise<R>,
  concurrency: number,
): Promise<R[]> {
  const results: R[] = []
  for (let i = 0; i < items.length; i += concurrency) {
    const batch = items.slice(i, i + concurrency)
    const batchResults = await Promise.all(batch.map(fn))
    results.push(...batchResults)
  }
  return results
}

export async function adminTierListRoutes(fastify: FastifyInstance) {
  fastify.put('/:id/books/:bookId/cover', {
    preHandler: [authMiddleware, requireRole('admin')],
    schema: { tags: ['Tier Lists'], description: 'Заменить обложку книги в одном тир-листе (администратор)' },
  }, async (request, reply) => {
    const input = schema.adminBookCoverSchema.safeParse({ params: request.params, body: request.body });
    if (!input.success) {
      return reply.code(400).send(createApiError(ErrorCodes.INVALID_INPUT, 'Проверьте книгу и формат обложки'));
    }
    const { tierListId, coverImageUrl } = await replacePlacementCover(input.data);
    request.log.info({ adminId: request.user!.userId, tierListId, bookId: input.data.params.bookId },
      'Администратор заменил обложку книги в тир-листе');
    return createSuccessResponse({ coverImageUrl });
  });
}

export async function tierListRoutes(fastify: FastifyInstance) {
  // ========== ПОДБОРКА «МОИ ЛЮБИМЫЕ КНИГИ» ==========
  // Литеральные роуты регистрируем РАНЬШЕ параметрического /:id,
  // иначе Fastify схватит "favorites" как id тир-листа.

  // GET /api/tier-lists/favorites/preview?year=2026 - превью системной подборки
  fastify.get(
    "/favorites/preview",
    {
      preHandler: [authMiddleware],
      schema: schema.getFavoritesPreviewSchema,
    },
    async (request, reply) => {
      const userId = request.user!.userId;
      const { year } = schema.favoritesPreviewQuerySchema.parse(request.query);
      const preview = await getFavoritesPreview(userId, year);
      return reply.code(200).send({ data: preview });
    },
  );

  // POST /api/tier-lists/favorites/collect - собрать (или пересобрать) подборку;
  // пустой скоуп -> AppError 409 FAVORITES_EMPTY из сервиса (глобальный обработчик)
  fastify.post(
    "/favorites/collect",
    {
      preHandler: [authMiddleware],
      schema: schema.collectFavoritesSchema,
    },
    async (request, reply) => {
      const userId = request.user!.userId;
      const { year } = schema.collectFavoritesBodySchema.parse(request.body ?? {});
      const result = await collectFavorites(userId, year);
      return reply.code(200).send({ data: result });
    },
  );

  // ========== ЛАЙКИ ==========

  // GET /api/tier-lists/:id/likes - получить количество лайков и статус
  fastify.get<{ Params: { id: string } }>(
    "/:id/likes",
    async (request, reply) => {
      const { requestId } = request.context;
      const userId = request.user?.userId;
      const tierListId = request.params.id;

      const likes = await getLikesWithStatus(tierListId, userId);
      fastify.log.info({ requestId, userId, tierListId }, "Likes fetched");
      return reply.code(200).send({ data: likes });
    },
  );

  // POST /api/tier-lists/:id/like - поставить лайк
  fastify.post<{ Params: { id: string } }>(
    "/:id/like",
    {
      preHandler: [authMiddleware],
      config: {
        rateLimit: {
          max: 100,
          timeWindow: "1 minute",
        },
      },
    },
    async (request: any, reply) => {
      const { requestId } = request.context;
      const userId = request.user?.userId;
      const tierListId = request.params.id;

      await like(tierListId, userId);

      const likes = await getLikesWithStatus(tierListId, userId);
      fastify.log.info({ requestId, userId, tierListId }, "Tier list liked");
      return reply.code(200).send({ data: likes });
    },
  );

  // DELETE /api/tier-lists/:id/like - убрать лайк
  fastify.delete<{ Params: { id: string } }>(
    "/:id/like",
    {
      preHandler: [authMiddleware],
      config: {
        rateLimit: {
          max: 100,
          timeWindow: "1 minute",
        },
      },
    },
    async (request: any, reply) => {
      const { requestId } = request.context;
      const userId = request.user?.userId;
      const tierListId = request.params.id;

      await unlike(tierListId, userId);

      const likes = await getLikesWithStatus(tierListId, userId);
      fastify.log.info({ requestId, userId, tierListId }, "Tier list unliked");
      return reply.code(200).send({ data: likes });
    },
  );

  // GET /api/tier-lists/liked - получить лайкнутые тир-листы пользователя с пагинацией
  fastify.get<{ Querystring: GetTierListsQuery }>(
    "/liked",
    {
      preHandler: [authMiddleware],
      // Fastify принимает schema только в ключе schema:{} — спред на верхний
      // уровень опций молча игнорируется (регрессия 11.10.2026)
      schema: schema.getTierListsSchema,
    },
    async (request, reply) => {
      const userId = request.user!.userId;
      const tierLists = await service.getLikedTierLists(userId, request.query);
      return reply.send(tierLists);
    },
  );

  // ========== ОСНОВНЫЕ РОУТЫ ==========

  /**
   * @openapi
   * /api/tier-lists/public:
   *   get:
   *     summary: Получить публичные тир-листы
   *     description: Возвращает список публичных тир-листов с пагинацией и сортировкой
   *     tags: [Tier Lists]
   *     parameters:
   *       - in: query
   *         name: page
   *         schema:
   *           type: integer
   *           default: 1
   *         description: Номер страницы
   *       - in: query
   *         name: pageSize
   *         schema:
   *           type: integer
   *           default: 10
   *         description: Размер страницы
   *       - in: query
   *         name: sortBy
   *         schema:
   *           type: string
   *           enum: [updated_at, likes, created]
   *           default: updated_at
   *         description: Сортировка
   *     responses:
   *       200:
   *         description: Успешный ответ
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data:
   *                   type: array
   *                   items:
   *                     $ref: '#/definitions/TierListShort'
   *                 meta:
   *                   $ref: '#/definitions/PaginationMeta'
   */
  fastify.get<{ Querystring: GetTierListsQuery }>(
    "/public",
    {
      schema: schema.getPublicTierListsSchema,
    },
    async (request, reply) => {
      try {
        reply.header("Cache-Control", "public, max-age=30, s-maxage=120");
        logger.debug("GET /public вызван", { query: request.query });
        const tierLists = await service.getPublicTierLists(request.query, {
          includePrivate: isStaff(request.user),
        });
        logger.debug("Возвращаем публичные тир-листы", {
          dataLength: tierLists.data?.length,
          meta: tierLists.meta,
        });
        return reply.code(200).send({
          data: tierLists.data,
          meta: tierLists.meta,
          links: tierLists.links,
        });
      } catch (err) {
        logger.error(err as Error, { route: "GET /public" });
        throw err;
      }
    },
  );

  /**
   * @openapi
   * /api/tier-lists/:
   *   get:
   *     summary: Получить мои тир-листы
   *     description: Возвращает список тир-листов текущего пользователя с пагинацией
   *     tags: [Tier Lists]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: query
   *         name: page
   *         schema:
   *           type: integer
   *           default: 1
   *         description: Номер страницы
   *       - in: query
   *         name: pageSize
   *         schema:
   *           type: integer
   *           default: 10
   *         description: Размер страницы
   *     responses:
   *       200:
   *         description: Успешный ответ
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data:
   *                   type: array
   *                   items:
   *                     $ref: '#/definitions/TierListShort'
   *                 meta:
   *                   $ref: '#/definitions/PaginationMeta'
   *       401:
   *         description: Не авторизован
   */
  // GET / -> Получить список с пагинацией
  fastify.get<{ Querystring: GetTierListsQuery }>(
    "/",
    { preHandler: [authMiddleware], schema: schema.getTierListsSchema },
    async (request, reply) => {
      const userId = request.user!.userId;
      const tierLists = await service.getUserTierLists(userId, request.query);
      return reply.send(tierLists);
    },
  );

  /**
   * @openapi
   * /api/tier-lists/:
   *   post:
   *     summary: Создать новый тир-лист
   *     description: Создаёт новый пустой тир-лист с указанным названием
   *     tags: [Tier Lists]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               title:
   *                 type: string
   *                 minLength: 1
   *                 maxLength: 100
   *                 example: "Мои любимые книги 2024"
   *             required:
   *               - title
   *     responses:
   *       201:
   *         description: Тир-лист успешно создан
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/definitions/TierList'
   *       400:
   *         description: Ошибка валидации
   *       401:
   *         description: Не авторизован
   */
  // POST / -> Создать новый тир-лист
  fastify.post<{ Body: CreateTierListBody }>(
    "/",
    {
      preHandler: [authMiddleware],
      schema: schema.createTierListSchema,
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "1 hour",
        },
      },
    },
    async (request, reply) => {
      const userId = request.user!.userId;
      const tierList = await service.createTierList(userId, request.body.title, request.body.description, request.body.theme);
      const newAchievements = await eventBus.emit("tier-list:created", { userId });
      return reply.code(201).header("Location", `/api/tier-lists/${tierList.id}`).send({ data: { ...tierList, newAchievements } });
    },
  );

  // GET /:id -> Получить один тир-лист
  fastify.get<{ Params: { id: string } }>(
    "/:id",
    { preHandler: [optionalAuthMiddleware], schema: schema.getTierListByIdSchema },
    async (request, reply) => {
      const tierListId = request.params.id;
      let tierList: Awaited<ReturnType<typeof service.getFullTierList>>;
      try {
        tierList = await service.getFullTierList(tierListId, true);
      } catch {
        return reply.code(404).send(createApiError(ErrorCodes.TIER_LIST_NOT_FOUND, "Tier list not found"));
      }

      // 301 редирект UUID → slug (для SEO)
      if (service.isUuid(tierListId) && tierList.slug) {
        return reply.code(301).redirect(`/tier-lists/${tierList.slug}`);
      }

      const isOwner = request.user?.userId === tierList.userId;
      const staff = isStaff(request.user);
      if (!tierList.isPublic && !isOwner && !staff) {
        return reply.code(403).send(createApiError(ErrorCodes.ACCESS_DENIED, "Access denied"));
      }
      if (!tierList.isPublic && !isOwner && staff) {
        // Аудит-след: staff открыл чужой приватный список
        logger.info("Staff-доступ к приватному тир-листу", {
          viewerId: request.user?.userId,
          viewerRole: request.user?.role,
          tierListId: tierList.id,
          ownerId: tierList.userId,
        });
      }
      return reply.send(createSuccessResponse(tierList));
    },
  );

  // GET /:id/taste-match — совпадение вкусов с автором тир-листа
  fastify.get<{ Params: { id: string } }>(
    "/:id/taste-match",
    async (request, reply) => {
      const tierListIdOrSlug = request.params.id;
      const currentUserId = (request as any).user?.userId;

      try {
        const result = await service.getTierListTasteMatch(
          tierListIdOrSlug,
          currentUserId,
          { isStaffViewer: isStaff(request.user) },
        );
        return reply.code(200).send({ data: result });
      } catch (err: any) {
        if (err?.message?.includes("not found")) {
          return reply.code(404).send(
            createApiError(ErrorCodes.TIER_LIST_NOT_FOUND, "Tier list not found"),
          );
        }
        throw err;
      }
    },
  );

  // GET /:id/similar — похожие публичные тир-листы (по общим книгам)
  fastify.get<{ Params: { id: string }; Querystring: { limit?: string } }>(
    "/:id/similar",
    async (request, reply) => {
      const limitRaw = request.query.limit;
      const limit = Math.min(20, Math.max(1, parseInt(limitRaw || "4", 10) || 4));
      try {
        const data = await service.getSimilarTierLists(request.params.id, limit);
        return reply.code(200).send({ data });
      } catch (err: any) {
        if (err?.message?.includes("not found") || err?.message?.includes("Tier list not found")) {
          return reply.code(404).send(
            createApiError(ErrorCodes.TIER_LIST_NOT_FOUND, "Tier list not found"),
          );
        }
        throw err;
      }
    },
  );

  // PUT /:id -> Обновить тир-лист (название или тему)
  fastify.put<{ Params: { id: string }; Body: { title?: string; description?: string | null; theme?: string } }>(
    "/:id",
    { preHandler: [authMiddleware], schema: schema.updateTierListSchema },
    async (request, reply) => {
      const tierListId = request.params.id;
      const tierList = await service.getFullTierList(tierListId);
      if (tierList.userId !== request.user!.userId) {
        return reply
          .code(403)
          .send(createApiError(ErrorCodes.FORBIDDEN, "You can only edit your own tier lists"));
      }

      const updateData: Record<string, string | null> = {};
      if (request.body.title) updateData.title = request.body.title.trim();
      if (request.body.description !== undefined) {
        const trimmed = request.body.description === null ? null : request.body.description.trim();
        updateData.description = trimmed === "" ? null : trimmed;
      }
      if (request.body.theme) updateData.theme = request.body.theme;

      if (!Object.keys(updateData).length) {
        return reply.code(400).send(createApiError(ErrorCodes.VALIDATION_ERROR, "No fields to update"));
      }

      const updatedTierList = await service.prisma.tierList.update({
        where: { id: tierList.id },
        data: updateData,
      });
      return reply.code(200).send({ data: updatedTierList });
    },
  );

  // DELETE
  fastify.delete<{ Params: { id: string } }>(
    "/:id",
    { preHandler: [authMiddleware], schema: schema.deleteTierListSchema },
    async (request, reply) => {
      const tierListId = request.params.id;
      const tierList = await service.prisma.tierList.findUnique({
        where: service.getTierListWhereClause(tierListId),
        select: { id: true, userId: true },
      });
      if (!tierList) {
        return reply.code(404).send(createApiError(ErrorCodes.TIER_LIST_NOT_FOUND, "Tier list not found"));
      }
      if (tierList.userId !== request.user!.userId) {
        return reply
          .code(403)
          .send(createApiError(ErrorCodes.FORBIDDEN, "You can only delete your own tier lists"));
      }

      await service.deleteTierList(tierList.id);
      return reply
        .code(200)
        .send(createSuccessResponse({ message: "Tier list deleted successfully" }));
    },
  );

  // PUT /:id/placements -> Обновить позиции
  fastify.put<{
    Params: { id: string };
    Body: {
      placements: { bookId: number; tierId: number | null; rank: number }[];
    };
  }>(
    "/:id/placements",
    { preHandler: [authMiddleware], schema: schema.updatePlacementsSchema },
    async (request, reply) => {
      const tierListId = request.params.id;
      await service.assertOwner(tierListId, request.user!.userId);
      await service.updatePlacements(tierListId, request.body.placements);
      const newAchievements = await eventBus.emit("tier-list:book-added", {
        userId: request.user!.userId,
      });
      return reply
        .code(200)
        .send({ data: { message: "Placements updated", newAchievements } });
    },
  );

  // PUT /:id/tiers -> Сохранить тиры (diff)
  fastify.put<{
    Params: { id: string };
    Body: {
      added?: Array<{ title: string; color: string; rank: number }>;
      updated?: Array<{
        id: number;
        title: string;
        color: string;
        rank: number;
      }>;
      deletedIds?: number[];
    };
  }>("/:id/tiers", { preHandler: [authMiddleware] }, async (request, reply) => {
    const tierListId = request.params.id;
    await service.assertOwner(tierListId, request.user!.userId);
    const savedTiers = await service.saveTiers(tierListId, request.body);
    return reply.code(200).send({ data: savedTiers });
  });

  // POST /:id/books -> Добавить книги
  fastify.post<{
    Params: { id: string };
    Body: {
      books: {
        shelfBookId?: number;
        title: string;
        author?: string | null;
        coverImageUrl: string;
        description?: string | null;
        thoughts?: string | null;
        genre?: string | null;
        tags?: string[];
        externalId?: string | null;
        source?: "google_books" | "open_library" | "livelib" | null;
      }[];
    };
  }>(
    "/:id/books",
    { preHandler: [authMiddleware], schema: schema.addBooksSchema },
    async (request, reply) => {
      const tierListId = request.params.id;
      await service.assertOwner(tierListId, request.user!.userId);

      // === ОБРАБОТКА КАРТИНОК ПЕРЕД СОХРАНЕНИЕМ ===
      const processedBooks = await runWithConcurrency(
        request.body.books,
        async (book) => {
          if (book.shelfBookId != null) return book;
          const url = book.coverImageUrl;
          if (!url) return book;

          // data: → загрузка в хранилище (NSFW-проверка для книг не применяется)
          if (url.startsWith("data:")) {
            const sizeError = validateImageSize(url);
            if (sizeError) {
              fastify.log.warn({ book: book.title }, sizeError);
              return { ...book, coverImageUrl: "" };
            }
            try {
              const uploadResult = await uploadBase64WithOg(url, "tiermaker-pro/book-covers", BOOK_COVER_MAX_WIDTH);
              return { ...book, coverImageUrl: uploadResult.url, ogImageUrl: uploadResult.ogUrl };
            } catch (error) {
              fastify.log.error({ error: String(error) }, "Failed to upload base64 image");
              return { ...book, coverImageUrl: "" };
            }
          }

          // Внешний URL → uploadFromUrl (скачать и загрузить в собственное хранилище).
          // URL уже размещённые в нашем S3/CDN не перезаливаем повторно.
          const ourHosts = [
            config.S3_PUBLIC_HOST,
            config.CDN_PUBLIC_HOST,
            new URL(config.MEDIA_PUBLIC_URL).hostname,
          ];
          const isExternalUrl = url.startsWith("http") && !ourHosts.some((h) => url.includes(h));
          if (isExternalUrl) {
            try {
              const uploadResult = await uploadFromUrlWithOg(url, "tiermaker-pro/book-covers", BOOK_COVER_MAX_WIDTH);
              return { ...book, coverImageUrl: uploadResult.url, ogImageUrl: uploadResult.ogUrl };
            } catch (error) {
              fastify.log.error({ error: String(error) }, "Failed to upload external cover");
              return book;
            }
          }

          return book;
        },
        3,
      );

      // Передаем обработанные данные в сервис
      const results = await service.addBooksToTierList(
        tierListId,
        processedBooks,
      );
      if (!results.length) return reply.code(200).send({ data: { results, newAchievements: [] } });
      const newAchievements = await eventBus.emit("tier-list:book-added", {
        userId: request.user!.userId,
      });
      return reply.code(201).send({ data: { results, newAchievements } });
    },
  );

  // POST /:id/link-books — линковка существующих каталоговых книг к тир-листу по ID
  // Используется при добавлении книг с сайта (source='bookstrata')
  fastify.post<{
    Params: { id: string };
    Body: { bookIds: number[] };
  }>(
    "/:id/link-books",
    {
      preHandler: [authMiddleware],
      schema: {
        body: {
          type: "object",
          required: ["bookIds"],
          properties: {
            bookIds: {
              type: "array",
              items: { type: "number" },
              minItems: 1,
              maxItems: 50,
            },
          },
        },
      },
    },
    async (request, reply) => {
      const tierListId = request.params.id;
      await service.assertOwner(tierListId, request.user!.userId);

      const { bookIds } = request.body;
      const results = await service.linkBooksToTierList(tierListId, bookIds);
      if (!results.length) return reply.code(200).send(createSuccessResponse({ results, newAchievements: [] }));

      const newAchievements = await eventBus.emit("tier-list:book-added", {
        userId: request.user!.userId,
      });
      return reply.code(201).send(createSuccessResponse({ results, newAchievements }));
    },
  );

  // PUT /:id/books/:bookId -> Обновить книгу (Фаза 2.3: каталог vs вхождение)
  fastify.put<{
    Params: { id: string; bookId: string };
    Body: {
      title?: string;
      author?: string | null;
      description?: string | null;
      thoughts?: string | null;
      genre?: string | null;
      tags?: string[];
      coverImageUrl?: string;
    };
  }>(
    "/:id/books/:bookId",
    { preHandler: [authMiddleware], schema: schema.updateBookSchema },
    async (request, reply) => {
      const tierListId = request.params.id;
      const bookId = parseInt(request.params.bookId, 10);

      if (Number.isNaN(bookId)) {
        return reply.code(400).send(createApiError(ErrorCodes.INVALID_ID, "Invalid bookId"));
      }

      await service.assertOwner(tierListId, request.user!.userId);

      const { thoughts, coverImageUrl, ...catalogFields } = request.body;

      // 1. Личные данные вхождения (мысли, обложка) — всегда в BookPlacement.
      //    Глобальная Book (каталог) не трогается.
      if (thoughts !== undefined || coverImageUrl !== undefined) {
        await service.updateBookPlacement(tierListId, bookId, {
          thoughts,
          coverImageUrl,
        });
      }

      // 2. Каталоговые поля (title/author/genre/tags/description) — только для draft-книг,
      //    размещённых В ЭТОМ тир-листе (проверка BookPlacement внутри сервиса — защита
      //    от IDOR-правки чужих draft-книг по глобальному bookId). Для published-книг
      //    каталог-эталон из пользовательского редактора не перезаписывается (защита Фазы 2.3).
      const catalogPayload = Object.fromEntries(
        Object.entries(catalogFields).filter(([, v]) => v !== undefined),
      );
      if (Object.keys(catalogPayload).length > 0) {
        await service.updateBookCatalogIfPlaced(tierListId, bookId, catalogPayload);
      }

      const updated = await service.updateBookPlacement(tierListId, bookId, {});
      let newAchievements: unknown[] = [];
      if (request.body.thoughts) {
        newAchievements = await eventBus.emit("review:written", {
          userId: request.user!.userId,
        });
      }
      return reply.code(200).send({ data: { ...updated, newAchievements } });
    },
  );

  // DELETE /:id/books/:bookId -> Удалить книгу из листа
  fastify.delete<{ Params: { id: string; bookId: string } }>(
    "/:id/books/:bookId",
    { preHandler: [authMiddleware], schema: schema.deleteBookSchema },
    async (request, reply) => {
      const tierListId = request.params.id;
      const bookId = parseInt(request.params.bookId, 10);

      if (Number.isNaN(bookId)) {
        return reply.code(400).send(createApiError(ErrorCodes.INVALID_ID, "Invalid bookId"));
      }

      await service.assertOwner(tierListId, request.user!.userId);
      await service.removeBookFromTierList(tierListId, bookId);
      return reply.code(200).send({ data: { message: "Book removed" } });
    },
  );

  // PUT /:id/books/:bookId/cover -> Обновить обложку книги
  fastify.put<{
    Params: { id: string; bookId: string };
    Body: { coverImageUrl: string };
  }>(
    "/:id/books/:bookId/cover",
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const tierListId = request.params.id;
      const bookId = parseInt(request.params.bookId, 10);
      const { coverImageUrl } = request.body;

      if (Number.isNaN(bookId)) {
        return reply.code(400).send(createApiError(ErrorCodes.INVALID_ID, "Invalid bookId"));
      }

      await service.assertOwner(tierListId, request.user!.userId);

      // Проверяем, что это data URL
      if (!coverImageUrl || !coverImageUrl.startsWith("data:")) {
        return reply.code(400).send(createApiError(ErrorCodes.INVALID_FORMAT, "Invalid image format"));
      }

      // Проверяем размер изображения
      const sizeError = validateImageSize(coverImageUrl);
      if (sizeError) {
        return reply.code(400).send(createApiError(ErrorCodes.INVALID_INPUT, sizeError));
      }

      try {
        // Загружаем изображение в собственное хранилище
        const uploadResult = await uploadBase64WithOg(
          coverImageUrl,
          "tiermaker-pro/book-covers",
          BOOK_COVER_MAX_WIDTH,
        );

        // Обновляем обложку книги (личная обложка вхождения, Фаза 2.3 — каталог не трогаем)
        await service.updateBookPlacement(tierListId, bookId, {
          coverImageUrl: uploadResult.url,
        });

        fastify.log.info(
          { bookId, coverUrl: uploadResult.url },
          "Book cover updated",
        );
        return reply.code(200).send({ data: { coverImageUrl: uploadResult.url, ogImageUrl: uploadResult.ogUrl } });
      } catch (error: any) {
        if (error?.statusCode) {
          return reply.code(error.statusCode).send(createApiError(ErrorCodes.INTERNAL_ERROR, error.message));
        }

        fastify.log.error(
          { error: String(error) },
          "Failed to upload cover image",
        );
        return reply.code(500).send(createApiError(ErrorCodes.UPLOAD_FAILED, "Failed to upload image"));
      }
    },
  );

  // PUT /:id/cover -> Обновить обложку тир-листа
  fastify.put<{
    Params: { id: string };
    Body: { coverImageUrl: string };
  }>(
    "/:id/cover",
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const tierListId = request.params.id;
      const { coverImageUrl } = request.body;

      await service.assertOwner(tierListId, request.user!.userId);

      if (!coverImageUrl || !coverImageUrl.startsWith("data:")) {
        return reply.code(400).send(createApiError(ErrorCodes.INVALID_FORMAT, "Invalid image format"));
      }

      // Проверяем размер изображения
      const sizeError = validateImageSize(coverImageUrl);
      if (sizeError) {
        return reply.code(400).send(createApiError(ErrorCodes.INVALID_INPUT, sizeError));
      }

      const nsfwError = await assertImageAllowed(coverImageUrl);
      if (nsfwError) {
        return reply.code(400).send(createApiError(ErrorCodes.NSFW_CONTENT, nsfwError));
      }

      try {
        const uploadResult = await uploadBase64(
          coverImageUrl,
          "tiermaker-pro/tier-list-covers",
        );

        await service.updateTierListCover(tierListId, uploadResult.url);

        return reply.code(200).send({ data: { coverImageUrl: uploadResult.url } });
      } catch (error: any) {
        if (error?.statusCode) {
          return reply.code(error.statusCode).send(createApiError(ErrorCodes.INTERNAL_ERROR, error.message));
        }
        fastify.log.error({ error: String(error) }, "Failed to upload tier list cover");
        return reply.code(500).send(createApiError(ErrorCodes.UPLOAD_FAILED, "Failed to upload image"));
      }
    },
  );

  // POST /:id/books/search -> Добавить книгу по данным из внешнего источника
  fastify.post<{
    Params: { id: string };
    Body: {
      title: string;
      author?: string | null;
      coverUrl: string;
      externalId?: string | null;
      source?: "google_books" | "open_library" | "livelib" | null;
    };
  }>(
    "/:id/books/search",
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const tierListId = request.params.id;
      const { requestId, userId } = request.context;
      const { title, author, coverUrl, externalId, source } = request.body;

      // Проверяем права
      const tierList = await service.getFullTierList(tierListId);
      const currentUserId = (request as any).user?.userId;
      if (!currentUserId || tierList.userId !== currentUserId) {
        return reply.code(403).send({ message: "Forbidden" });
      }

      // Проверяем наличие обложки
      if (!coverUrl) {
        return reply.code(400).send(createApiError(ErrorCodes.INVALID_INPUT, "Book has no cover image"));
      }

      try {
        // Загружаем обложку в собственное хранилище
        const uploadResult = await uploadFromUrl(
          coverUrl,
          "tiermaker-pro/book-covers",
          BOOK_COVER_MAX_WIDTH,
        );

        // Используем единую функцию для добавления книги в тир-лист
        const results = await addBooksToTierList(tierListId, [
          {
            title,
            author: author || null,
            coverImageUrl: uploadResult.url,
            description: null,
            thoughts: null,
            externalId: externalId || null,
            source: source || null,
          },
        ]);
        if (!results.length) return reply.code(200).send({ data: { book: null, newAchievements: [] } });
        const createdBook = results[0]!.book;
        const newAchievements = await eventBus.emit("tier-list:book-added", {
          userId: currentUserId,
        });

        fastify.log.info(
          {
            requestId,
            userId,
            bookId: createdBook.id,
            tierListId,
            coverUrl: uploadResult.url,
          },
          "Book added from Open Library",
        );
        return reply.code(201).send({ data: { book: createdBook, newAchievements } });
      } catch (error) {
        fastify.log.error(
          { requestId, userId, error: String(error) },
          "Failed to add book from Open Library",
        );
        return reply.code(500).send(createApiError(ErrorCodes.INTERNAL_ERROR, "Failed to add book"));
      }
    },
  );

  // PUT /:id/public -> Переключить статус публичности
  fastify.put<{ Params: { id: string }; Body: { isPublic: boolean } }>(
    "/:id/public",
    { preHandler: [authMiddleware], schema: schema.togglePublicSchema },
    async (request, reply) => {
      const tierListId = request.params.id;
      await service.assertOwner(tierListId, request.user!.userId);

      const updatedTierList = await service.togglePublic(
        tierListId,
        request.body.isPublic,
      );
      return reply.code(200).send({ data: updatedTierList });
    },
  );

  // POST /:id/fork -> Создать копию тир-листа
  fastify.post<{ Params: { id: string } }>(
    "/:id/fork",
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const tierListId = request.params.id;
      const userId = request.user!.userId;

      try {
        const newTierList = await service.forkTierList(tierListId, userId);
        const newAchievements = await eventBus.emit("tier-list:forked", { userId });
        return reply.code(201).send({ data: { ...newTierList, newAchievements } });
      } catch (error: any) {
        const statusCode = error?.statusCode ?? 500;
        fastify.log.error(error);
        return reply.code(statusCode).send(createApiError(ErrorCodes.INTERNAL_ERROR, error?.message ?? "Failed to fork tier list"));
      }
    },
  );

  // PUT /:id/save-all -> Атомарное сохранение всего (тиры, книги, позиции)
  fastify.put<{
    Params: { id: string };
    Body: any;
  }>(
    "/:id/save-all",
    { preHandler: [authMiddleware], schema: schema.saveAllSchema },
    async (request, reply) => {
      const tierListId = request.params.id;
      await service.assertOwner(tierListId, request.user!.userId);

      const body = request.body as any;
      // Процессим картинки для новых книг, если они в base64
      if (body.newBooks?.length) {
        body.newBooks = await runWithConcurrency(
          body.newBooks,
          async (book: any) => {
            if (book.coverImageUrl && book.coverImageUrl.startsWith("data:")) {
              const sizeError = validateImageSize(book.coverImageUrl);
              if (sizeError) {
                fastify.log.warn({ book: book.title }, sizeError);
                return { ...book, coverImageUrl: "" };
              }
              try {
                const uploadResult = await uploadBase64WithOg(
                  book.coverImageUrl,
                  "tiermaker-pro/book-covers",
                  BOOK_COVER_MAX_WIDTH,
                );
                return { ...book, coverImageUrl: uploadResult.url, ogImageUrl: uploadResult.ogUrl };
              } catch {
                return { ...book, coverImageUrl: "" };
              }
            }
            return book;
          },
          3,
        );
      }

      let result;
      try {
        result = await service.saveAll(tierListId, request.user!.userId, body);
      } catch (error) {
        if (!(error instanceof SaveConflict)) throw error;
        return reply.code(409).send({ error: {
          code: 'TIER_SAVE_CONFLICT', message: error.message, conflict: error.conflict,
          uploads: body.newBooks?.map(({ tempId, coverImageUrl }: { tempId: string; coverImageUrl: string }) => ({ tempId, coverImageUrl })),
        } });
      }

      const newAchievements: unknown[] = [];
      if (body.newBooks?.length) {
        const achs = await eventBus.emit("tier-list:book-added", {
          userId: request.user!.userId,
        });
        newAchievements.push(...achs);
      }
      if (body.placements?.some((p: any) => p.thoughts)) {
        const achs = await eventBus.emit("review:written", {
          userId: request.user!.userId,
        });
        newAchievements.push(...achs);
      }

      return reply.code(200).send({ data: {
        message: "Saved successfully",
        newAchievements,
        ...result,
      } });
    },
  );
}

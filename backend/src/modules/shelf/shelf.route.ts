import type { FastifyInstance, FastifyRequest } from "fastify";
import { authMiddleware } from "../auth/auth.middleware.js";
import { createSuccessResponse } from "../../lib/api-response.js";
import {
  setShelfStatusSchema,
  importShelfSchema,
  removeShelfBooksSchema,
  reorderShelfSchema,
  updateReadingSessionSchema,
  createReadingSessionSchema,
  updatePlannedStartDateSchema,
} from "./shelf.schema.js";
import type {
  SetShelfStatusBody,
  ShelfImportBody,
  ShelfRemoveBooksBody,
  ReorderShelfBody,
  UpdateReadingSessionBody,
  UpdatePlannedStartDateBody,
} from "./shelf.schema.js";
import {
  getShelf,
  getShelfBooks,
  setShelfStatus,
  removeShelfStatus,
  removeShelfBooks,
  importShelf,
  resolveBookId,
  updateReadingSession,
  createReadingSession,
  deleteReadingSession,
  clearReadingSessions,
  updatePlannedStartDate,
  getShelfVisibility,
  setShelfVisibility,
  getPublicShelfByUsername,
  reorderShelf,
} from "./shelf.service.js";
import {
  buildPublicShelfSeoHtml,
  generatePublicShelfOgPng,
} from "./shelfOg.service.js";

/**
 * «Полка» — статусы книг пользователя (read / want_to_read).
 * Все маршруты требуют авторизации.
 */
const shelfVisibilityBodySchema = {
  type: "object",
  required: ["isPublic"],
  properties: { isPublic: { type: "boolean" } },
  additionalProperties: false,
} as const;

export async function shelfRoutes(fastify: FastifyInstance) {
  // GET /api/shelf/visibility — публична ли моя полка (страница /users/:username/shelf)
  fastify.get(
    "/visibility",
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const userId = (request as FastifyRequest).user!.userId;
      const visibility = await getShelfVisibility(userId);
      return reply.send(createSuccessResponse(visibility));
    },
  );

  // PATCH /api/shelf/visibility — открыть/закрыть полку для просмотра
  fastify.patch<{ Body: { isPublic: boolean } }>(
    "/visibility",
    {
      preHandler: [authMiddleware],
      schema: { body: shelfVisibilityBodySchema },
    },
    async (request, reply) => {
      const userId = (request as FastifyRequest).user!.userId;
      const visibility = await setShelfVisibility(
        userId,
        request.body.isPublic,
      );
      return reply.send(createSuccessResponse(visibility));
    },
  );

  // GET /api/shelf/public/:username — публичная полка (без авторизации).
  // Закрытая полка — 200 с isPublic:false (страница покажет «доступ закрыт»).
  fastify.get<{ Params: { username: string } }>(
    "/public/:username",
    async (request, reply) => {
      const shelf = await getPublicShelfByUsername(
        request.params.username,
        request.user ?? null,
      );
      return reply.send(createSuccessResponse(shelf));
    },
  );

  // GET /api/shelf/public/:username/og-image.png — OG-картинка публичной полки
  fastify.get<{ Params: { username: string } }>(
    "/public/:username/og-image.png",
    async (request, reply) => {
      const png = await generatePublicShelfOgPng(request.params.username);
      return reply
        .code(200)
        .header("Content-Type", "image/png")
        .header("Cache-Control", "public, max-age=3600")
        .send(png);
    },
  );

  // GET /api/shelf/public/:username/og-html — SEO-фолбэк для ботов:
  // SPA-каркас с OG-мета из БД (работает сразу, до prerender'а на деплое)
  fastify.get<{ Params: { username: string } }>(
    "/public/:username/og-html",
    async (request, reply) => {
      const { html, status } = await buildPublicShelfSeoHtml(
        request.params.username,
      );
      return reply
        .code(status)
        .header("Content-Type", "text/html; charset=utf-8")
        .header(
          "Cache-Control",
          "public, max-age=60, stale-while-revalidate=86400",
        )
        .send(html);
    },
  );

  // GET /api/shelf — вся полка текущего пользователя
  fastify.get("/", { preHandler: [authMiddleware] }, async (request, reply) => {
    const userId = (request as FastifyRequest).user!.userId;
    const shelf = await getShelf(userId);
    return reply.send(createSuccessResponse(shelf));
  });

  // GET /api/shelf/books — полка с данными книг (для страницы «Полка»)
  fastify.get(
    "/books",
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const userId = (request as FastifyRequest).user!.userId;
      const shelf = await getShelfBooks(userId);
      return reply.send(createSuccessResponse(shelf));
    },
  );

  // PUT /api/shelf/books/:bookId — установить/переключить статус
  // bookId — строка: число (id таблицы Book) или ключ книги коллекции
  // ("curated_..."). Для строкового ключа body.book содержит данные книги
  // для find-or-create.
  fastify.put<{ Body: SetShelfStatusBody; Params: { bookId: string } }>(
    "/books/:bookId",
    {
      preHandler: [authMiddleware],
      schema: setShelfStatusSchema,
    },
    async (request, reply) => {
      const userId = (request as FastifyRequest).user!.userId;
      const entry = await setShelfStatus(
        userId,
        request.params.bookId,
        request.body.status,
        request.body.book,
        request.body.reason,
      );
      return reply.send(createSuccessResponse(entry));
    },
  );

  fastify.patch<{
    Body: UpdateReadingSessionBody;
    Params: { bookId: string; sessionId: string };
  }>(
    "/books/:bookId/reading-sessions/:sessionId",
    {
      preHandler: [authMiddleware],
      schema: updateReadingSessionSchema,
    },
    async (request, reply) => {
      const userId = (request as FastifyRequest).user!.userId;
      const bookId = resolveBookId(request.params.bookId);
      const sessionId = Number(request.params.sessionId);
      if (bookId === null || !Number.isInteger(sessionId) || sessionId <= 0) {
        return reply.code(404).send();
      }
      await updateReadingSession(userId, bookId, sessionId, request.body);
      return reply.code(204).send();
    },
  );

  fastify.post<{
    Body: UpdateReadingSessionBody;
    Params: { bookId: string };
  }>(
    "/books/:bookId/reading-sessions",
    {
      preHandler: [authMiddleware],
      schema: createReadingSessionSchema,
    },
    async (request, reply) => {
      const userId = (request as FastifyRequest).user!.userId;
      const bookId = resolveBookId(request.params.bookId);
      if (bookId === null) return reply.code(404).send();
      const session = await createReadingSession(userId, bookId, request.body);
      return reply.code(201).send(createSuccessResponse(session));
    },
  );

  fastify.delete<{
    Params: { bookId: string; sessionId: string };
  }>(
    "/books/:bookId/reading-sessions/:sessionId",
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const userId = (request as FastifyRequest).user!.userId;
      const bookId = resolveBookId(request.params.bookId);
      const sessionId = Number(request.params.sessionId);
      if (bookId === null || !Number.isInteger(sessionId) || sessionId <= 0) {
        return reply.code(404).send();
      }
      await deleteReadingSession(userId, bookId, sessionId);
      return reply.code(204).send();
    },
  );

  fastify.delete<{ Params: { bookId: string } }>(
    "/books/:bookId/reading-sessions",
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const userId = (request as FastifyRequest).user!.userId;
      const bookId = resolveBookId(request.params.bookId);
      if (bookId === null) return reply.code(404).send();
      await clearReadingSessions(userId, bookId);
      return reply.code(204).send();
    },
  );

  fastify.patch<{
    Body: UpdatePlannedStartDateBody;
    Params: { bookId: string };
  }>(
    "/books/:bookId/planned-start-date",
    {
      preHandler: [authMiddleware],
      schema: updatePlannedStartDateSchema,
    },
    async (request, reply) => {
      const userId = (request as FastifyRequest).user!.userId;
      const bookId = resolveBookId(request.params.bookId);
      if (bookId === null) return reply.code(404).send();
      await updatePlannedStartDate(userId, bookId, request.body.plannedStartAt);
      return reply.code(204).send();
    },
  );

  // DELETE /api/shelf/books/:bookKey — снять отметку
  // Ключ строкой: числовой — id таблицы Book; строковый создаётся только
  // у гостей до входа и на сервере не встречается (импорт создаёт числовые),
  // поэтому для него достаточно найти запись по титулу/автору — или
  // проигнорировать, если книга ещё не синхронизирована.
  fastify.delete<{ Params: { bookKey: string } }>(
    "/books/:bookKey",
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const userId = (request as FastifyRequest).user!.userId;
      const bookId = resolveBookId(request.params.bookKey);
      if (bookId !== null) {
        await removeShelfStatus(userId, bookId);
      }
      return reply.code(204).send();
    },
  );

  // POST /api/shelf/remove — снять отметки с набора книг (секция/вся полка)
  fastify.post<{ Body: ShelfRemoveBooksBody }>(
    "/remove",
    {
      preHandler: [authMiddleware],
      schema: removeShelfBooksSchema,
    },
    async (request, reply) => {
      const userId = (request as FastifyRequest).user!.userId;
      const result = await removeShelfBooks(userId, request.body.bookKeys);
      return reply.send(createSuccessResponse(result));
    },
  );

  // PUT /api/shelf/reorder — переупорядочить полку после drag-and-drop
  fastify.put<{ Body: ReorderShelfBody }>(
    "/reorder",
    {
      preHandler: [authMiddleware],
      schema: reorderShelfSchema,
    },
    async (request, reply) => {
      const userId = (request as FastifyRequest).user!.userId;
      const updated = await reorderShelf(
        userId,
        request.body.bookIds,
        request.body.status,
        request.body.rowStartIds,
      );
      return reply.send(createSuccessResponse({ updated }));
    },
  );

  // POST /api/shelf/import — merge гостевой полки в аккаунт после входа
  fastify.post<{ Body: ShelfImportBody }>(
    "/import",
    {
      preHandler: [authMiddleware],
      schema: importShelfSchema,
    },
    async (request, reply) => {
      const userId = (request as FastifyRequest).user!.userId;
      const result = await importShelf(userId, request.body.items, {
        skipExisting: request.body.skipExisting,
      });
      return reply.send(createSuccessResponse(result));
    },
  );
}

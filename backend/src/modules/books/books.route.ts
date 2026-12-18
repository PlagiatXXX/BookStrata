// backend/src/modules/books/books.route.ts
import type { FastifyInstance } from "fastify";
import { searchBooks } from "./books.service.js";
import { searchCatalogBooks } from "./catalogSearch.service.js";
import { getTrendingBooks } from "./trending.service.js";
import { getMatchedBooks, getUserDnaMood, type UserMood } from "./readingMatch.service.js";
import { getBookPageData } from "./bookPage.service.js";
import {
  castGuestReadingVote,
  castUserReadingVote,
  claimGuestReadingVotes,
  getReadingStatusCounts,
  type ReadingVoteBucket,
} from "./bookReadingVotes.service.js";
import { toggleBookLike } from "./bookLike.service.js";
import {
  getBookComments,
  createBookComment,
  updateBookComment,
  deleteBookComment,
  toggleBookCommentLike,
  CommentNotFoundError,
  CommentForbiddenError,
  CannotLikeOwnCommentError,
} from "./bookComment.service.js";
import { linkBooksToTierList } from "../tier-lists/tierList.books.service.js";
import { assertOwner } from "../tier-lists/tierList.utils.js";
import { prisma } from "../../lib/prisma.js";
import { authMiddleware } from "../auth/auth.middleware.js";
import { ErrorCodes, createApiError, createSuccessResponse } from "../../lib/api-response.js";
import { isCategoryId, type CategoryId } from "./genreTaxonomy.js";

export async function booksRoutes(fastify: FastifyInstance) {
  // GET /api/books/trending — трендовые книги недели
  fastify.get("/trending", async (_request, reply) => {
    const books = await getTrendingBooks();
    reply.header("Cache-Control", "public, max-age=300, s-maxage=600");
    return reply.send(createSuccessResponse({ books }));
  });

  // GET /api/books/search?q=<query> — публичный поиск (Google Books + OpenLibrary fallback)
  fastify.get<{
    Querystring: { q: string; startIndex?: number };
  }>('/search',
    {
      schema: {
        querystring: {
          type: 'object',
          required: ['q'],
          properties: {
            q: { type: 'string', minLength: 2, description: 'Поисковый запрос' },
            startIndex: { type: 'number', minimum: 0, default: 0, description: 'Начальный индекс для пагинации' },
          },
        },
      },
    },
    async (request, reply) => {
      try {
        const { q, startIndex = 0 } = request.query;
        fastify.log.info({ query: q, startIndex }, 'Searching books');
        
        const books = await searchBooks(q, startIndex);
        
        fastify.log.info({ count: books.length }, 'Books search completed');
        
        return reply.code(200).send(createSuccessResponse({ books }));
      } catch (error) {
        if (error instanceof Error) {
          // Не настроенный ключ — это наша проблема, серверная ошибка
          if (error.message.includes('Google Books API key')) {
            fastify.log.error(error, 'Google Books API key not configured');
            return reply.code(500).send(createApiError(ErrorCodes.EXTERNAL_SERVICE_ERROR, 'Google Books API не настроен на сервере'));
          }
          // Прочие ошибки (сеть, парсинг и т.п.) — логируем как warn, отдаём 502 (Bad Gateway)
          fastify.log.warn(error, 'Books search failed (upstream issue)');
          return reply.code(502).send(createApiError(ErrorCodes.SERVICE_UNAVAILABLE, 'Сервис поиска временно недоступен, попробуйте позже'));
        }
        throw error;
      }
    }
  );

  // GET /api/books/catalog-search — публичный поиск по каталогу книг
  fastify.get<{
    Querystring: { q: string; limit?: number };
  }>("/catalog-search",
    {
      schema: {
        querystring: {
          type: "object",
          required: ["q"],
          properties: {
            q: { type: "string", minLength: 2, description: "Поисковый запрос" },
            limit: { type: "number", minimum: 1, maximum: 20, default: 10 },
          },
        },
      },
    },
    async (request, reply) => {
      const { q, limit = 10 } = request.query;
      const books = await searchCatalogBooks(q, limit);
      return reply.code(200).send(createSuccessResponse({ books }));
    }
  );

  // GET /api/books/site-search — поиск по каталогу BookStrata в формате OpenLibraryBook
  // Используется фронтендом для combined search (site + external) с приоритетом site
  fastify.get<{
    Querystring: { q: string; limit?: number };
  }>("/site-search",
    {
      schema: {
        querystring: {
          type: "object",
          required: ["q"],
          properties: {
            q: { type: "string", minLength: 2, description: "Поисковый запрос" },
            limit: { type: "number", minimum: 1, maximum: 20, default: 10 },
          },
        },
      },
    },
    async (request, reply) => {
      const { q, limit = 10 } = request.query;
      const catalogBooks = await searchCatalogBooks(q, limit);
      // Преобразуем в формат OpenLibraryBook для совместимости с фронтендом
      const books = catalogBooks.map((b) => ({
        openLibraryKey: `site-${b.id}`,
        source: "bookstrata" as const,
        externalId: String(b.id),
        slug: b.slug,
        title: b.title,
        author: b.author || "",
        coverUrl: b.coverImageUrl,
        coverUrlLarge: b.coverImageUrl,
      }));
      return reply.code(200).send(createSuccessResponse({ books }));
    }
  );

  // POST /reading-votes/claim-guest — перенос гостевых голосов в аккаунт после входа.
  // Если у аккаунта уже есть голос за книгу — гостевой остаётся отдельным.
  fastify.post<{ Body: { guestToken: string } }>(
    "/reading-votes/claim-guest",
    {
      preHandler: [authMiddleware],
      config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
      schema: {
        body: {
          type: "object",
          required: ["guestToken"],
          additionalProperties: false,
          properties: {
            guestToken: {
              type: "string",
              minLength: 8,
              maxLength: 128,
              pattern: "^[A-Za-z0-9_-]+$",
            },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = (request as { user?: { userId?: number } }).user?.userId;
      if (!userId) {
        return reply
          .code(401)
          .send(createApiError(ErrorCodes.UNAUTHORIZED, "Unauthorized"));
      }
      const result = await claimGuestReadingVotes(
        userId,
        request.body.guestToken,
      );
      return reply.send(createSuccessResponse(result));
    },
  );

  // POST /:slug/reading-status — накопительный голос за статус чтения.
  // Гость передаёт guestToken (постоянный анонимный id браузера), авторизованный — без него.
  fastify.post<{
    Params: { slug: string };
    Body: { status: string; guestToken?: string };
  }>(
    "/:slug/reading-status",
    {
      config: { rateLimit: { max: 30, timeWindow: "1 minute" } },
      schema: {
        body: {
          type: "object",
          required: ["status"],
          additionalProperties: false,
          properties: {
            status: {
              type: "string",
              enum: ["want_to_read", "reading", "read"],
            },
            guestToken: {
              type: "string",
              minLength: 8,
              maxLength: 128,
              pattern: "^[A-Za-z0-9_-]+$",
            },
          },
        },
      },
    },
    async (request, reply) => {
      const { slug } = request.params;
      const userId = (request as { user?: { userId?: number } }).user?.userId;
      const guestToken = request.body.guestToken?.trim();

      if (!userId && !guestToken) {
        return reply
          .code(400)
          .send(
            createApiError(
              ErrorCodes.VALIDATION_ERROR,
              "guestToken обязателен для гостя",
            ),
          );
      }

      // bookRef — slug или числовой id (гостевая полка может быть ключом по id)
      const isNumericRef = /^\d+$/.test(slug);
      const book = isNumericRef
        ? await prisma.book.findUnique({
            where: { id: Number(slug) },
            select: { id: true, status: true },
          })
        : await prisma.book.findUnique({
            where: { slug },
            select: { id: true, status: true },
          });
      if (!book || book.status !== "published") {
        return reply
          .code(404)
          .send(createApiError(ErrorCodes.NOT_FOUND, "Книга не найдена"));
      }

      // Статус уже провалидирован JSON-схемой (enum из трёх bucket'ов).
      const status = request.body.status as ReadingVoteBucket;

      reply.header("Cache-Control", "no-store");

      if (userId) {
        await castUserReadingVote(book.id, userId, status);
        const counts = await getReadingStatusCounts(book.id);
        return reply.send(createSuccessResponse({ counts }));
      }

      const counts = await castGuestReadingVote(book.id, guestToken!, status);
      return reply.send(createSuccessResponse({ counts }));
    },
  );

  // GET /match — топ-N книг под настроение (Book Match recommendations).
  // ВАЖНО: регистрируется до /:slug, иначе slug-роут перехватит путь.
  fastify.get<{
    Querystring: {
      storyFocus?: number;
      emotionalWeight?: number;
      pace?: number;
      darkness?: number;
      scope?: number;
      complexity?: number;
      limit?: number;
      exclude?: string;
      excludeIds?: string;
      genres?: string;
    };
  }>("/match",
    {
      schema: {
        querystring: {
          type: "object",
          properties: {
            storyFocus: { type: "number", minimum: 0, maximum: 100 },
            emotionalWeight: { type: "number", minimum: 0, maximum: 100 },
            pace: { type: "number", minimum: 0, maximum: 100 },
            darkness: { type: "number", minimum: 0, maximum: 100 },
            scope: { type: "number", minimum: 0, maximum: 100 },
            complexity: { type: "number", minimum: 0, maximum: 100 },
            limit: { type: "number", minimum: 1, maximum: 10, default: 3 },
            exclude: { type: "string" },
            excludeIds: { type: "string" },
            genres: { type: "string" }, // "fantasy,horror"
          },
        },
      },
    },
    async (request, reply) => {
      const {
        storyFocus,
        emotionalWeight,
        pace,
        darkness,
        scope,
        complexity,
        limit = 3,
        exclude,
        excludeIds,
        genres,
      } = request.query;

      const excludedBookIds = (excludeIds ?? "")
        .split(",")
        .map((id) => Number.parseInt(id.trim(), 10))
        .filter((id) => Number.isInteger(id) && id > 0);

      const genreList = (genres ?? "")
        .split(",")
        .map((g) => g.trim())
        .filter((g): g is CategoryId => g !== "" && isCategoryId(g));

      const hasAxes =
        storyFocus !== undefined ||
        emotionalWeight !== undefined ||
        pace !== undefined ||
        darkness !== undefined ||
        scope !== undefined ||
        complexity !== undefined;

      const userId = (request as { user?: { userId?: number } }).user?.userId;
      let dnaMood: UserMood | null = null;
      if (userId && !hasAxes && genreList.length === 0) {
        dnaMood = await getUserDnaMood(userId);
      }

      if (!hasAxes && genreList.length === 0 && !dnaMood) {
        return reply.code(400).send(
          createApiError(ErrorCodes.VALIDATION_ERROR, "Укажите хотя бы один параметр настроения или жанры"),
        );
      }

      const queryMood: UserMood = {
        storyFocus,
        emotionalWeight,
        pace,
        darkness,
        scope,
        complexity,
      };

      const books = await getMatchedBooks(
        queryMood,
        {
          limit,
          excludeSlug: exclude,
          excludeIds: excludedBookIds,
          genres: genreList,
          dnaMood: dnaMood ?? undefined,
        },
      );
      return reply.send(createSuccessResponse({ books }));
    },
  );

  // GET /:slug — публичная страница книги (только published-книги; draft → 404)
  fastify.get(
    "/:slug",
    async (request, reply) => {
      const { slug } = request.params as { slug: string };
      // request.user ставится глобальным auth-плагином опционально (гость = undefined)
      const userId = (request as { user?: { userId?: number } }).user?.userId;
      const page = await getBookPageData(slug, userId);
      if (!page) {
        return reply.code(404).send(createApiError(ErrorCodes.NOT_FOUND, "Книга не найдена"));
      }
      // Устаревший slug (slugHistory) или поглощённая книга (mergedIntoId) → 301
      if ("redirectTo" in page) {
        return reply.redirect(page.redirectTo, 301);
      }
      // Ответ содержит актуальные правки админки (цикл, герои) и персональный userLike,
      // поэтому не кешируем на минуты в браузере/прокси.
      reply.header("Cache-Control", userId ? "private, no-store" : "no-cache");
      return reply.send(createSuccessResponse(page));
    },
  );

  // POST /:slug/like — лайк/анлайк книги (требует auth)
  fastify.post<{ Params: { slug: string } }>(
    "/:slug/like",
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const { slug } = request.params;
      const userId = (request as { user?: { userId?: number } }).user?.userId;
      if (!userId) {
        return reply.code(401).send(createApiError(ErrorCodes.UNAUTHORIZED, "Unauthorized"));
      }
      try {
        const result = await toggleBookLike(slug, userId);
        return reply.send(createSuccessResponse(result));
      } catch (error) {
        if (error instanceof Error && error.message === "book_not_found") {
          return reply.code(404).send(createApiError(ErrorCodes.NOT_FOUND, "Книга не найдена"));
        }
        throw error;
      }
    },
  );

  // POST /:slug/tier-lists — добавить книгу в тир-лист пользователя (требует auth)
  fastify.post<{ Params: { slug: string }; Body: { tierListId: string } }>(
    "/:slug/tier-lists",
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const { slug } = request.params;
      const { tierListId } = request.body;
      const userId = (request as { user?: { userId?: number } }).user?.userId;
      if (!userId) {
        return reply.code(401).send(createApiError(ErrorCodes.UNAUTHORIZED, "Unauthorized"));
      }
      if (!tierListId) {
        return reply.code(400).send(createApiError(ErrorCodes.VALIDATION_ERROR, "tierListId обязателен"));
      }

      try {
        // Книга должна существовать и быть published
        const book = await prisma.book.findUnique({
          where: { slug },
          select: {
            id: true,
            status: true,
          },
        });
        if (!book || book.status !== "published") {
          return reply.code(404).send(createApiError(ErrorCodes.NOT_FOUND, "Книга не найдена"));
        }

        // Проверка владельца тир-листа
        try {
          await assertOwner(tierListId, userId);
        } catch {
          return reply.code(403).send(createApiError(ErrorCodes.FORBIDDEN, "Можно добавлять только в свои тир-листы"));
        }

        const [placement] = await linkBooksToTierList(tierListId, [book.id]);
        return reply.code(placement ? 201 : 200).send(createSuccessResponse({ placement: placement ?? null }));
      } catch (error) {
        if (error instanceof Error && (error.message.includes("not found") || error.message.includes("book_not_found"))) {
          return reply.code(404).send(createApiError(ErrorCodes.NOT_FOUND, "Книга не найдена"));
        }
        throw error;
      }
    },
  );

  // GET /:slug/comments — список комментариев (пагинация, newest first). Публичный.
  fastify.get<{ Params: { slug: string }; Querystring: { offset?: string; limit?: string } }>(
    "/:slug/comments",
    async (request, reply) => {
      const { slug } = request.params;
      const offset = Number(request.query.offset ?? 0);
      const limit = Number(request.query.limit ?? 10);
      try {
        const result = await getBookComments(slug, offset, limit);
        reply.header("Cache-Control", "public, max-age=60, s-maxage=300");
        return reply.send(createSuccessResponse(result));
      } catch (error) {
        if (error instanceof Error && error.message === "book_not_found") {
          return reply.code(404).send(createApiError(ErrorCodes.NOT_FOUND, "Книга не найдена"));
        }
        throw error;
      }
    },
  );

  // POST /:slug/comments — создать комментарий (auth)
  fastify.post<{ Params: { slug: string }; Body: { content: string; parentId?: number } }>(
    "/:slug/comments",
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const { slug } = request.params;
      const { content, parentId } = request.body;
      const userId = (request as { user?: { userId?: number } }).user?.userId;
      if (!userId) {
        return reply.code(401).send(createApiError(ErrorCodes.UNAUTHORIZED, "Unauthorized"));
      }
      try {
        const comment = await createBookComment(slug, userId, content, parentId);
        return reply.code(201).send(createSuccessResponse({ comment }));
      } catch (error) {
        if (error instanceof Error && error.message === "book_not_found") {
          return reply.code(404).send(createApiError(ErrorCodes.NOT_FOUND, "Книга не найдена"));
        }
        if (error instanceof Error && error.message === "parent_comment_not_found") {
          return reply.code(400).send(createApiError(ErrorCodes.INVALID_INPUT, "Комментарий-родитель не найден"));
        }
        if (error instanceof Error && error.message === "invalid_comment_content") {
          return reply.code(400).send(createApiError(ErrorCodes.VALIDATION_ERROR, "Комментарий должен быть от 1 до 2000 символов"));
        }
        throw error;
      }
    },
  );

  // PATCH /:slug/comments/:commentId — редактирование (свой или admin)
  fastify.patch<{ Params: { slug: string; commentId: string }; Body: { content: string } }>(
    "/:slug/comments/:commentId",
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const commentId = Number(request.params.commentId);
      const { content } = request.body;
      const user = (request as { user?: { userId?: number; role?: string } }).user;
      if (!user?.userId) {
        return reply.code(401).send(createApiError(ErrorCodes.UNAUTHORIZED, "Unauthorized"));
      }
      try {
        const comment = await updateBookComment(commentId, user.userId, user.role ?? "user", content);
        return reply.send(createSuccessResponse({ comment }));
      } catch (error) {
        if (error instanceof CommentNotFoundError) {
          return reply.code(404).send(createApiError(ErrorCodes.NOT_FOUND, "Комментарий не найден"));
        }
        if (error instanceof CommentForbiddenError) {
          return reply.code(403).send(createApiError(ErrorCodes.FORBIDDEN, "Недостаточно прав"));
        }
        if (error instanceof Error && error.message === "invalid_comment_content") {
          return reply.code(400).send(createApiError(ErrorCodes.VALIDATION_ERROR, "Комментарий должен быть от 1 до 2000 символов"));
        }
        throw error;
      }
    },
  );

  // DELETE /:slug/comments/:commentId — удаление (свой или admin/moderator)
  fastify.delete<{ Params: { slug: string; commentId: string } }>(
    "/:slug/comments/:commentId",
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const commentId = Number(request.params.commentId);
      const user = (request as { user?: { userId?: number; role?: string } }).user;
      if (!user?.userId) {
        return reply.code(401).send(createApiError(ErrorCodes.UNAUTHORIZED, "Unauthorized"));
      }
      try {
        const result = await deleteBookComment(commentId, user.userId, user.role ?? "user");
        return reply.send(createSuccessResponse(result));
      } catch (error) {
        if (error instanceof CommentNotFoundError) {
          return reply.code(404).send(createApiError(ErrorCodes.NOT_FOUND, "Комментарий не найден"));
        }
        if (error instanceof CommentForbiddenError) {
          return reply.code(403).send(createApiError(ErrorCodes.FORBIDDEN, "Недостаточно прав"));
        }
        throw error;
      }
    },
  );

  // POST /:slug/comments/:commentId/like — лайк/анлайк комментария (auth)
  fastify.post<{ Params: { slug: string; commentId: string } }>(
    "/:slug/comments/:commentId/like",
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const commentId = Number(request.params.commentId);
      const userId = (request as { user?: { userId?: number } }).user?.userId;
      if (!userId) {
        return reply.code(401).send(createApiError(ErrorCodes.UNAUTHORIZED, "Unauthorized"));
      }
      try {
        const result = await toggleBookCommentLike(commentId, userId);
        return reply.send(createSuccessResponse(result));
      } catch (error) {
        if (error instanceof CommentNotFoundError) {
          return reply.code(404).send(createApiError(ErrorCodes.NOT_FOUND, "Комментарий не найден"));
        }
        if (error instanceof CannotLikeOwnCommentError) {
          return reply.code(400).send(createApiError(ErrorCodes.INVALID_INPUT, "Нельзя лайкнуть свой комментарий"));
        }
        throw error;
      }
    },
  );
}

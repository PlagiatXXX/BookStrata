import type { FastifyInstance } from "fastify";
import { fetchUserBooks } from "./livelib.service.js";
import { authMiddleware } from "../auth/auth.middleware.js";
import { prisma } from "../../lib/prisma.js";
import {
  ErrorCodes,
  createApiError,
  createSuccessResponse,
} from "../../lib/api-response.js";

interface LiveLibImportQuery {
  username: string;
  forceRefresh?: boolean;
}

export async function livelibRoutes(fastify: FastifyInstance) {
  // POST /api/books/livelib-import — получить книги пользователя LiveLib
  fastify.post<{
    Body: LiveLibImportQuery;
  }>(
    "/livelib-import",
    {
      preHandler: [authMiddleware],
      config: {
        rateLimit: {
          max: 3,
          timeWindow: "10 minutes",
        },
      },
      schema: {
        body: {
          type: "object",
          required: ["username"],
          properties: {
            username: {
              type: "string",
              minLength: 1,
              maxLength: 64,
              pattern: "^[^/\\s?&#]+$",
              description: "LiveLib username",
            },
            forceRefresh: {
              type: "boolean",
              description: "Сбросить кэш и загрузить заново",
            },
          },
        },
      },
    },
    async (request, reply) => {
      const { username, forceRefresh } = request.body;
      const startedAt = Date.now();
      const trimmedUsername = username.trim();

      try {
        const { books, truncated, pagesFetched } = await fetchUserBooks(
          username,
          forceRefresh,
        );
        const readCount = books.filter(
          (b) => b.shelfStatus !== "want_to_read",
        ).length;
        const wishCount = books.length - readCount;
        try {
          await Promise.all([
            prisma.user.update({
              where: { id: request.user!.userId },
              data: { livelibUsername: trimmedUsername },
              select: { id: true },
            }),
            prisma.livelibImport.create({
              data: {
                userId: request.user!.userId,
                username: trimmedUsername,
                booksCount: books.length,
                readCount,
                wishCount,
                pagesFetched,
                truncated,
                durationMs: Date.now() - startedAt,
              },
            }),
          ]);
        } catch (metaErr) {
          fastify.log.warn(metaErr, "Не удалось сохранить метаданные импорта LiveLib");
        }
        return reply
          .code(200)
          .send(createSuccessResponse({ books, username, truncated }));
      } catch (error) {
        if (error instanceof Error) {
          if (
            error.message.includes("не найден") ||
            error.message.includes("not found")
          ) {
            return reply
              .code(404)
              .send(
                createApiError(
                  ErrorCodes.NOT_FOUND,
                  "Пользователь не найден на LiveLib",
                ),
              );
          }
          if (error.message.includes("слишком часто")) {
            return reply
              .code(429)
              .send(
                createApiError(ErrorCodes.RATE_LIMIT_EXCEEDED, error.message),
              );
          }
          fastify.log.warn(error, "LiveLib import failed");
          return reply
            .code(502)
            .send(
              createApiError(
                ErrorCodes.SERVICE_UNAVAILABLE,
                "Не удалось загрузить книги из LiveLib. Попробуйте позже.",
              ),
            );
        }
        throw error;
      }
    },
  );
}

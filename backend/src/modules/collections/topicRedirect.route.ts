// backend/src/modules/collections/topicRedirect.route.ts
// Публичный GET /topics/:categoryId[/:tropeId] (без /api префикса).
// nginx проксирует сюда, когда на диске нет пререндер-файла топика:
//   1) пререндер-файл есть → готовый HTML (обычно отдаёт сам nginx),
//   2) у категории есть опубликованные коллекции → SEO-фолбэк,
//   3) тропа тонкая/неизвестная или коллекций нет → честный 404 noindex.
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import {
  buildTopicNotFoundHtml,
  buildTopicSeoFallbackHtml,
  getPrerenderedTopicPage,
  hasPublishedCollections,
  isSafeTopicSegment,
  tropeHasEnoughBooks,
} from "./topicRedirect.service.js";

const HTML = "text/html; charset=utf-8";

export async function topicRedirectRoutes(fastify: FastifyInstance) {
  fastify.get(
    "/topics/:categoryId",
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { categoryId } = request.params as { categoryId: string };
      if (!isSafeTopicSegment(categoryId)) {
        return reply.code(404).type(HTML).send(buildTopicNotFoundHtml());
      }

      const prerendered = getPrerenderedTopicPage(categoryId);
      if (prerendered) {
        return reply.type(HTML).send(prerendered);
      }

      if (!(await hasPublishedCollections(categoryId))) {
        return reply.code(404).type(HTML).send(buildTopicNotFoundHtml());
      }

      return reply.type(HTML).send(buildTopicSeoFallbackHtml(categoryId));
    },
  );

  fastify.get(
    "/topics/:categoryId/:tropeId",
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { categoryId, tropeId } = request.params as {
        categoryId: string;
        tropeId: string;
      };
      if (!isSafeTopicSegment(categoryId) || !isSafeTopicSegment(tropeId)) {
        return reply.code(404).type(HTML).send(buildTopicNotFoundHtml());
      }

      const prerendered = getPrerenderedTopicPage(categoryId, tropeId);
      if (prerendered) {
        return reply.type(HTML).send(prerendered);
      }

      if (!(await hasPublishedCollections(categoryId))) {
        return reply.code(404).type(HTML).send(buildTopicNotFoundHtml());
      }
      if (!(await tropeHasEnoughBooks(categoryId, tropeId))) {
        return reply.code(404).type(HTML).send(buildTopicNotFoundHtml());
      }

      return reply.type(HTML).send(buildTopicSeoFallbackHtml(categoryId, tropeId));
    },
  );
}

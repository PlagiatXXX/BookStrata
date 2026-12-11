import type { FastifyInstance } from "fastify";
import * as service from "./collection.service.js";
import { getTopicData, EMPTY_TOPIC_INSIGHTS } from "./topic.service.js";
import { createApiError, ErrorCodes } from "../../lib/api-response.js";

export async function topicRoutes(fastify: FastifyInstance) {
  // GET / — список категорий с количеством коллекций
  fastify.get("/", async (_request, reply) => {
    const stats = await service.getCategoryStats();
    return reply.code(200).send({ data: stats });
  });

  // GET /:categoryId — коллекции по категории + агрегаты жанра (books/insights/stats).
  // Поля data/meta не меняются — фронт и пререндер работают как раньше;
  // новые поля опциональны на фронте.
  fastify.get("/:categoryId", async (request, reply) => {
    const { categoryId } = request.params as { categoryId: string };
    // Ошибка агрегатов не должна ронять хаб: отдаём ответ без новых полей
    // (страница покажется в «старом» виде), ошибку логируем.
    const topicData = getTopicData(categoryId).catch((err) => {
      request.log.error({ err, categoryId }, "getTopicData failed — отдаём хаб без агрегатов");
      return { books: [], insights: EMPTY_TOPIC_INSIGHTS };
    });

    const [result, agg] = await Promise.all([
      service.getCollections({
        categoryId,
        isPublished: true,
        pageSize: 100,
        summary: true,
      }),
      topicData,
    ]);

    if (result.data.length === 0) {
      return reply
        .code(404)
        .send(createApiError(ErrorCodes.NOT_FOUND, "Категория не найдена или в ней нет подборок"));
    }

    return reply.code(200).send({
      ...result,
      books: agg.books,
      insights: agg.insights,
      stats: { collections: result.meta.totalItems, books: agg.books.length },
    });
  });
}

export default topicRoutes;

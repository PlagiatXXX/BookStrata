import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { getSeriesBySlug } from "./series.service.js";
import {
  buildSeriesHubFallbackHtml,
  buildSeriesNotFoundHtml,
  buildSeriesSeoFallbackHtml,
  getPrerenderedSeriesHubPage,
  getPrerenderedSeriesPage,
  isSafeSeriesSlug,
} from "./seriesRedirect.service.js";

const HTML = "text/html; charset=utf-8";

export async function seriesRedirectRoutes(fastify: FastifyInstance) {
  fastify.get("/series", async (_request: FastifyRequest, reply: FastifyReply) => {
    const prerendered = getPrerenderedSeriesHubPage();
    if (prerendered) {
      return reply.type(HTML).send(prerendered);
    }
    return reply.type(HTML).send(buildSeriesHubFallbackHtml());
  });

  fastify.get("/series/:slug", async (request: FastifyRequest, reply: FastifyReply) => {
    const { slug } = request.params as { slug: string };
    if (!isSafeSeriesSlug(slug)) {
      return reply.code(404).type(HTML).send(buildSeriesNotFoundHtml());
    }

    const series = await getSeriesBySlug(slug);
    if (!series) {
      return reply.code(404).type(HTML).send(buildSeriesNotFoundHtml());
    }

    const prerendered = getPrerenderedSeriesPage(series.slug);
    if (prerendered) {
      return reply.type(HTML).send(prerendered);
    }

    return reply.type(HTML).send(buildSeriesSeoFallbackHtml(series));
  });
}

import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { createApiError, createSuccessResponse, ErrorCodes } from '../../lib/api-response.js';
import { requireRole } from '../../middleware/requireRole.js';
import { authMiddleware } from '../auth/auth.middleware.js';
import { MAX_CSV_BYTES, RegistryInputError } from './registryCsv.js';
import {
  decideRegistryMatch, getRegistrySummary, importRegistry, listRegistryMatches,
  RegistryConflictError, syncPendingBooks,
} from './registry.service.js';

const decision = z.enum(['pending', 'confirmed', 'dismissed']);
const filters = z.strictObject({
  decision: decision.optional(),
  confidence: z.enum(['high', 'medium', 'low']).optional(),
  offset: z.coerce.number().int().min(0).max(2147483647).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
const params = z.object({ id: z.coerce.number().int().positive().max(2147483647) });
const body = z.strictObject({ decision, version: z.number().int().positive().max(2147483647) });
const docs = { tags: ['Реестр Минюста'], security: [{ bearerAuth: [] }] };

export const registryRoutes: FastifyPluginAsync = async app => {
  app.addHook('onRequest', async (_, reply) => { reply.header('Cache-Control', 'private, no-store'); });
  app.addHook('onRequest', authMiddleware);
  app.addHook('onRequest', requireRole('admin'));
  app.addContentTypeParser('text/csv', { parseAs: 'buffer', bodyLimit: MAX_CSV_BYTES },
    (_request, buffer, done) => done(null, buffer));

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof RegistryInputError) {
      return reply.code(400).send(createApiError(ErrorCodes.INVALID_FORMAT, error.message));
    }
    if (error instanceof RegistryConflictError) {
      return reply.code(409).send(createApiError(ErrorCodes.CONFLICT, error.message));
    }
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 413) return reply.code(413).send(createApiError(ErrorCodes.LIMIT_EXCEEDED, 'Максимальный размер CSV — 6 МБ.'));
    if (status === 415) return reply.code(415).send(createApiError(ErrorCodes.INVALID_FORMAT, 'Ожидается файл CSV.'));
    if (error instanceof z.ZodError || status === 400) {
      return reply.code(400).send(createApiError(ErrorCodes.INVALID_INPUT, 'Проверьте параметры запроса.'));
    }
    request.log.error({ name: error instanceof Error ? error.name : 'Error' }, 'Ошибка обработки реестра');
    return reply.code(500).send(createApiError(ErrorCodes.INTERNAL_ERROR, 'Не удалось обработать запрос к реестру.'));
  });

  app.get('/summary', { schema: { ...docs, summary: 'Последние 10 сверок и внутренние уведомления' } },
    async () => createSuccessResponse(await getRegistrySummary()));

  app.post('/import', {
    bodyLimit: MAX_CSV_BYTES,
    schema: { ...docs, summary: 'Загрузить CSV и сверить каталог', consumes: ['text/csv'] },
  }, async (request, reply) => {
    if (!Buffer.isBuffer(request.body)) return reply.code(415).send(createApiError(ErrorCodes.INVALID_FORMAT, 'Ожидается файл CSV.'));
    return createSuccessResponse(await importRegistry(request.body));
  });

  app.get('/matches', { schema: { ...docs, summary: 'Совпадения по уровню и решению', description: 'Фильтры: confidence, decision; пагинация: offset, limit (1–100).' } },
    async request => createSuccessResponse(await listRegistryMatches(filters.parse(request.query))));

  app.patch('/matches/:id', { schema: { ...docs, summary: 'Изменить решение по совпадению', description: 'Тело: decision, version. 409 — данные изменились или идёт сверка.' } },
    async request => {
      const { id } = params.parse(request.params);
      const { decision, version } = body.parse(request.body);
      await decideRegistryMatch(id, decision, version);
      return createSuccessResponse({ ok: true });
    });

  let running: Promise<void> | undefined;
  const timer = setInterval(() => {
    if (running) return;
    running = syncPendingBooks()
      .catch(() => app.log.error('Не удалось проверить очередь книг Минюста. Задачи останутся в очереди.'))
      .finally(() => { running = undefined; });
  }, 15_000);
  timer.unref();
  app.addHook('onClose', async () => {
    clearInterval(timer);
    await running;
  });
};

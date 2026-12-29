import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registryRoutes } from './registry.route.js';
import { MAX_CSV_BYTES, RegistryInputError } from './registryCsv.js';
import * as service from './registry.service.js';

vi.mock('./registry.service.js', () => ({
  getRegistrySummary: vi.fn(), importRegistry: vi.fn(), decideRegistryMatch: vi.fn(),
  syncPendingBooks: vi.fn(), listRegistryMatches: vi.fn(), RegistryConflictError: class extends Error {},
}));

const base = '/api/admin/minjust';
const admin = { role: 'admin' };
const upload = { method: 'POST', url: `${base}/import`, headers: { ...admin, 'content-type': 'text/csv' } } as const;
let app: FastifyInstance;
beforeEach(async () => {
  vi.resetAllMocks();
  app = Fastify();
  app.addHook('onRequest', async request => {
    if (request.headers.role) request.user = { userId: 1, role: request.headers.role } as typeof request.user;
  });
  app.post('/other', async () => ({}));
  app.register(registryRoutes, { prefix: base });
});
afterEach(async () => {
  await app.close();
  vi.useRealTimers();
});

describe('доступ к реестру', () => {
  it.each([['GET', '/summary'], ['GET', '/matches'], ['POST', '/import'], ['PATCH', '/matches/3']] as const)(
    '%s %s — только admin, до чтения тела', async (method, path) => {
      const url = base + path;
      expect((await app.inject({method,url})).statusCode).toBe(401);
      expect((await app.inject({method,url,headers:{role:'moderator'}})).statusCode).toBe(403);
    });
  it('возвращает сводку без кэширования и ограничивает выборку', async () => {
    const summary = {history:[],pendingHigh:0,flaggedBookIds:[]};
    vi.mocked(service.getRegistrySummary).mockResolvedValue(summary);
    const response = await app.inject({url:`${base}/summary`, headers:admin});
    expect(response.json().data).toEqual(summary);
    expect(response.headers['cache-control']).toContain('no-store');
    await app.inject({url:`${base}/matches?confidence=medium&decision=confirmed&offset=30`, headers:admin});
    expect(service.listRegistryMatches).toHaveBeenCalledWith({confidence:'medium',decision:'confirmed',offset:30,limit:20});
    for (const query of ['offset=-1','limit=500','decision=unknown','confidence=0']) {
      expect((await app.inject({url:`${base}/matches?${query}`,headers:admin})).statusCode).toBe(400);
    }
  });
  it('принимает решение с версией, сообщает о конфликте', async () => {
    const patch = {method:'PATCH',url:`${base}/matches/3`,headers:admin} as const;
    expect((await app.inject({...patch,payload:{decision:'pending'}})).statusCode).toBe(400);
    const payload = {decision:'dismissed',version:1};
    expect((await app.inject({...patch,payload})).json().data).toEqual({ok:true});
    expect(service.decideRegistryMatch).toHaveBeenCalledWith(3,'dismissed',1);
    vi.mocked(service.decideRegistryMatch).mockRejectedValue(new service.RegistryConflictError('Изменено'));
    expect((await app.inject({...patch,payload})).statusCode).toBe(409);
  });
  it('читает только text/csv как исходные байты, лимит действует до сервиса', async () => {
    const payload = Buffer.alloc(1100000, 0xf1);
    expect((await app.inject({...upload,payload})).statusCode).toBe(200);
    expect(vi.mocked(service.importRegistry).mock.calls[0]?.[0].equals(payload)).toBe(true);
    expect((await app.inject({...upload,payload:Buffer.alloc(MAX_CSV_BYTES+1)})).statusCode).toBe(413);
    expect((await app.inject({...upload,headers:admin,payload:{}})).statusCode).toBe(415);
    expect((await app.inject({...upload,url:'/other',payload:'a'})).statusCode).toBe(415);
    expect(service.importRegistry).toHaveBeenCalledTimes(1);
  });
  it('возвращает понятные ошибки CSV и скрывает внутренние подробности', async () => {
    vi.mocked(service.importRegistry).mockRejectedValueOnce(new RegistryInputError('Неверная строка'))
      .mockRejectedValueOnce(new Error('данные файла'));
    const result = await app.inject({...upload,payload:'данные файла'});
    expect(result.statusCode).toBe(400);
    expect(result.json().error.message).toBe('Неверная строка');
    const error = await app.inject({...upload,payload:'данные файла'});
    expect(error.statusCode).toBe(500);
    expect(error.body).not.toContain('данные файла');
  });
  it('проверяет очередь раз в 15 секунд без наложений и останавливается при закрытии', async () => {
    vi.useFakeTimers({toFake:['setInterval','clearInterval']});
    let finish!: () => void;
    vi.mocked(service.syncPendingBooks).mockResolvedValue(undefined)
      .mockReturnValueOnce(new Promise<void>(resolve => {finish = resolve;}));
    await app.ready();
    await vi.advanceTimersByTimeAsync(14999);
    expect(service.syncPendingBooks).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(15001);
    expect(service.syncPendingBooks).toHaveBeenCalledTimes(1);
    finish();
    await vi.advanceTimersByTimeAsync(15000);
    await app.close();
    await vi.advanceTimersByTimeAsync(30000);
    expect(service.syncPendingBooks).toHaveBeenCalledTimes(2);
  });
});

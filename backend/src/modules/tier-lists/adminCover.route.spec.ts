import Fastify from 'fastify';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminTierListRoutes } from './tierList.route.js';

const io = vi.hoisted(() => ({
  findFirst: vi.fn(), updateMany: vi.fn(), upload: vi.fn(), clean: vi.fn(), check: vi.fn(),
}));
vi.mock('../../lib/prisma.js', () => ({ prisma: { bookPlacement: { findFirst: io.findFirst, updateMany: io.updateMany } } }));
vi.mock('../../lib/upload.js', () => ({ uploadBase64: io.upload }));
vi.mock('../../lib/storage/file-cleanup.js', () => ({ deleteIfOrphaned: io.clean }));
vi.mock('../../lib/nsfw-check.js', () => ({ assertImageAllowed: io.check }));

const app = Fastify({ bodyLimit: 8 * 1024 * 1024 });
const id = '712bc967-f7c9-43ca-9ede-1b0350edac2a';
const nextCover = '/uploads/new.webp';
const url = '/api/admin/tier-lists/list-slug/books/27/cover';
let image: string;

beforeAll(async () => {
  const png = await sharp({ create: { width: 2, height: 3, channels: 3, background: 'blue' } }).png().toBuffer();
  image = `data:image/png;base64,${png.toString('base64')}`;
  app.addHook('preHandler', async request => {
    const role = request.headers['x-role'];
    if (role === 'user' || role === 'admin' || role === 'moderator') {
      request.user = { userId: 12, username: 'visitor', role };
    }
  });
  await app.register(adminTierListRoutes, { prefix: '/api/admin/tier-lists' });
});
afterAll(() => app.close());

beforeEach(() => {
  vi.resetAllMocks();
  io.findFirst.mockResolvedValue({ tierListId: id, coverImageUrl: '/old.jpg' });
  io.updateMany.mockResolvedValue({ count: 1 });
  io.upload.mockResolvedValue({ url: nextCover });
  io.check.mockResolvedValue(null);
});

function replace(payload: Record<string, unknown> = {}, role = 'admin', path = url) {
  return app.inject({ method: 'PUT', url: path, headers: { 'x-role': role },
    payload: { coverImageUrl: image, expectedCoverImageUrl: '/old.jpg', ...payload } });
}

describe('Административная замена обложки в одном тир-листе', () => {
  it.each([['', 401], ['user', 403], ['moderator', 403]] as const)('роль «%s» не может заменить обложку', async (role, status) => {
    expect((await replace({}, role)).statusCode).toBe(status);
    expect(io.findFirst).not.toHaveBeenCalled();
    expect(io.upload).not.toHaveBeenCalled();
  });

  it('разрешает slug, но меняет только обложку выбранной пары (тир-лист, книга)', async () => {
    const res = await replace();
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ data: { coverImageUrl: nextCover } });
    expect(io.findFirst.mock.calls[0][0].where).toEqual({ bookId: 27, tierList: { slug: 'list-slug' } });
    expect(io.check).toHaveBeenCalledWith(image);
    expect(io.upload).toHaveBeenCalledWith(image, 'tiermaker-pro/book-covers', 640);
    expect(io.updateMany).toHaveBeenCalledExactlyOnceWith({
      where: { tierListId: id, bookId: 27, coverImageUrl: '/old.jpg' }, data: { coverImageUrl: nextCover },
    });
    expect(io.clean).toHaveBeenCalledWith('/old.jpg');
  });

  it('при отсутствии личной обложки сравнивает с null, а не с обложкой каталога', async () => {
    io.findFirst.mockResolvedValue({ tierListId: id, coverImageUrl: null });
    const res = await replace({ expectedCoverImageUrl: null }, 'admin', url.replace('list-slug', id));
    expect(res.statusCode).toBe(200);
    expect(io.findFirst.mock.calls[0][0].where).toEqual({ bookId: 27, tierList: { id } });
    expect(io.updateMany.mock.calls[0][0].where).toEqual({ tierListId: id, bookId: 27, coverImageUrl: null });
  });

  it.each([
    { coverImageUrl: 'https://example.org/cover.jpg' }, { coverImageUrl: 'data:image/jpeg;base64,YWJj' },
    { coverImageUrl: 'data:text/plain;base64,YWJj' }, { expectedCoverImageUrl: undefined }, { thoughts: 'чужой текст' },
  ])('отклоняет недопустимые данные %j', async payload => {
    expect((await replace(payload)).statusCode).toBe(400);
    expect(io.upload).not.toHaveBeenCalled();
    expect(io.updateMany).not.toHaveBeenCalled();
  });

  it('не принимает частично числовой ID книги', async () => {
    expect((await replace({}, 'admin', url.replace('27', '27abc'))).statusCode).toBe(400);
    expect(io.findFirst).not.toHaveBeenCalled();
  });

  it('не загружает файл больше 5 МБ', async () => {
    expect((await replace({ coverImageUrl: 'data:image/png;base64,' + 'A'.repeat(7_000_000) })).statusCode).toBe(400);
    expect(io.check).not.toHaveBeenCalled();
    expect(io.upload).not.toHaveBeenCalled();
  });

  it('не сохраняет изображение, отклонённое проверкой', async () => {
    io.check.mockResolvedValue('Изображение отклонено');
    expect((await replace()).statusCode).toBe(400);
    expect(io.upload).not.toHaveBeenCalled();
  });

  it('не создаёт отсутствующее вхождение и не загружает файл', async () => {
    io.findFirst.mockResolvedValue(null);
    expect((await replace()).statusCode).toBe(404);
    expect(io.findFirst).toHaveBeenCalledOnce();
    expect(io.upload).not.toHaveBeenCalled();
  });

  it('не затирает правку владельца после открытия окна', async () => {
    io.findFirst.mockResolvedValue({ tierListId: id, coverImageUrl: '/owner.webp' });
    expect((await replace()).statusCode).toBe(409);
    expect(io.upload).not.toHaveBeenCalled();
  });

  it('при изменении во время загрузки чистит только новый файл', async () => {
    io.updateMany.mockResolvedValue({ count: 0 });
    expect((await replace()).statusCode).toBe(409);
    expect(io.clean).toHaveBeenCalledExactlyOnceWith(nextCover);
  });

  it('при сбое записи не удаляет старую обложку', async () => {
    io.updateMany.mockRejectedValue(new Error('write failed'));
    expect((await replace()).statusCode).toBe(500);
    expect(io.clean).toHaveBeenCalledExactlyOnceWith(nextCover);
  });
});

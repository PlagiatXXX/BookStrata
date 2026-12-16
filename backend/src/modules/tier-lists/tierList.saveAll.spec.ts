import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as service from './tierList.save.service.js';
import { prisma } from '../../lib/prisma.js';

const mocks = vi.hoisted(() => ({
  resolveSharedBook: vi.fn(),
  findOrCreateMany: vi.fn(),
}));

vi.mock('../books/sharedBook.service.js', () => ({
  resolveSharedBook: mocks.resolveSharedBook,
}));

vi.mock('../authors/authors.service.js', () => ({
  createAuthorService: () => ({ findOrCreateMany: mocks.findOrCreateMany }),
}));

vi.mock('../../lib/prisma.js', () => ({
  prisma: {
    $transaction: vi.fn((cb) => cb(prisma)),
    tier: {
      deleteMany: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      create: vi.fn().mockResolvedValue({ id: 101 }),
      count: vi.fn().mockResolvedValue(1),
    },
    book: {
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockResolvedValue({ id: 201 }),
      deleteMany: vi.fn(),
    },
    $queryRaw: vi.fn().mockResolvedValue([]),
    bookPlacement: {
      deleteMany: vi.fn(),
      createMany: vi.fn(),
      update: vi.fn(),
      groupBy: vi.fn().mockResolvedValue([]),
      findMany: vi.fn().mockResolvedValue([]),
    },
    tierList: {
      update: vi.fn(),
      findMany: vi.fn().mockResolvedValue([{ id: 123 }]),
      findUnique: vi.fn().mockResolvedValue({ id: "123" }),
    },
  },
}));

describe('tierList.service.saveAll', () => {
  const userId = 1;
  const tierListId = "123";

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolveSharedBook.mockReset().mockResolvedValue({ id: 201 });
    mocks.findOrCreateMany.mockResolvedValue(new Map());
    vi.mocked(prisma.bookPlacement.findMany).mockResolvedValue([]);
    (prisma.book.findMany as any).mockImplementation(async (args: any) =>
      args.where?.id?.in?.map((id: number) => ({ id })) ?? [],
    );
  });

  it('should save all changes in a transaction', async () => {
    const payload = {
      tiers: {
        added: [{ tempId: 'tier-1', title: 'New Tier', color: '#ff0000', rank: 5 }],
        updated: [{ id: 10, title: 'Updated Tier', color: '#00ff00', rank: 0 }],
        deletedIds: [11],
      },
      newBooks: [
        { tempId: 'local-1', title: 'New Book', coverImageUrl: 'url' }
      ],
      placements: [
        { bookId: 'local-1', tierId: 'tier-1', rank: 0 },
        { bookId: 200, tierId: 10, rank: 1 }
      ]
    };

    const result = await service.saveAll(tierListId, userId, payload);

    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.tier.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [11] }, tierListId }
    });
    expect(prisma.tier.updateMany).toHaveBeenCalled();
    expect(prisma.tier.create).toHaveBeenCalled();
    expect(mocks.resolveSharedBook).toHaveBeenCalledWith(prisma, userId, expect.objectContaining({
      title: 'New Book', authorId: null,
    }));
    expect(prisma.bookPlacement.findMany).toHaveBeenCalledWith({
      where: { tierListId },
      select: { bookId: true, thoughts: true, coverImageUrl: true },
    });
    expect(prisma.bookPlacement.createMany).toHaveBeenCalledWith({
      data: [
        { tierListId, bookId: 201, tierId: 101, rank: 0, coverImageUrl: 'url' },
        { tierListId, bookId: 200, tierId: 10, rank: 1 }
      ]
    });
    expect(prisma.bookPlacement.deleteMany).not.toHaveBeenCalled();

    expect(result.tierReplacements).toContainEqual({ tempId: 'tier-1', realId: '101' });
    expect(result.bookReplacements).toContainEqual({ tempId: 'local-1', realId: '201' });
  });

  it('передаёт authorId в общий каталог, сохраняет личную обложку и очищенные мысли во вхождении', async () => {
    mocks.findOrCreateMany.mockResolvedValue(new Map([['Толстой', { id: 5 }]]));
    mocks.resolveSharedBook.mockResolvedValue({ id: 300 });

    const payload = {
      newBooks: [
        { tempId: 'local-1', title: 'Война и мир', author: 'Толстой', coverImageUrl: 'url',
          thoughts: 'мысли<script>foo()</script>', description: 'описание', genre: 'роман' },
      ],
      placements: [
        { bookId: 'local-1', tierId: null, rank: 0 },
      ],
    };

    const result = await service.saveAll(tierListId, userId, payload);

    expect(mocks.resolveSharedBook).toHaveBeenCalledWith(prisma, userId, expect.objectContaining({
      title: 'Война и мир', author: 'Толстой', authorId: 5, description: 'описание', genre: 'роман',
    }));
    expect(prisma.bookPlacement.createMany).toHaveBeenCalledWith({
      data: [{ tierListId, bookId: 300, tierId: null, rank: 0, coverImageUrl: 'url', thoughts: 'мысли' }],
    });
    expect(prisma.book.create).not.toHaveBeenCalled();
    expect(result.bookReplacements).toContainEqual({ tempId: 'local-1', realId: '300', thoughts: 'мысли' });
  });

  it('placement на каталоговую (published) книгу не детачится (единый каталог, 19.08)', async () => {
    (prisma.bookPlacement.findMany as any).mockResolvedValue([
      { bookId: 200, thoughts: 'мои мысли', coverImageUrl: 'cov' },
    ]);

    const payload = {
      placements: [{ bookId: 200, tierId: null, rank: 0 }],
    };

    await service.saveAll(tierListId, userId, payload);

    // Никаких личных копий: каталоговая книга в листе легальна
    expect(prisma.book.create).not.toHaveBeenCalled();
    // Вхождение обновлено, не пересоздано
    expect(prisma.bookPlacement.update).toHaveBeenCalled();
    expect(prisma.bookPlacement.deleteMany).not.toHaveBeenCalled();
  });

  it('при наличии призрачной книги (missingIds) новые книги из newBooks всё равно сохраняются в BookPlacement', async () => {
    (prisma.bookPlacement.findMany as any).mockResolvedValue([]);
    // В БД есть книга 200, но книга 999 удалена (призрак в клиентском состоянии)
    (prisma.book.findMany as any).mockImplementation((args: any) => {
      if (args.where?.id?.in) {
        return Promise.resolve([{ id: 200 }]);
      }
      return Promise.resolve([]);
    });
    mocks.resolveSharedBook.mockResolvedValue({ id: 3076 });

    const payload = {
      newBooks: [
        { tempId: 'local-new', title: 'Изображение 68', coverImageUrl: 'url' },
      ],
      placements: [
        { bookId: 200, tierId: 10, rank: 0 },
        { bookId: 999, tierId: 10, rank: 1 },
        { bookId: 'local-new', tierId: null, rank: 0 },
      ],
    };

    const result = await service.saveAll(tierListId, userId, payload);

    expect(result.bookReplacements).toContainEqual({
      tempId: 'local-new',
      realId: '3076',
    });
    expect(result.missingBookIds).toEqual([999]);
    // Призрак 999 пропущен, а живая 200 и новая 3076 обязательно созданы
    expect(prisma.bookPlacement.createMany).toHaveBeenCalledWith({
      data: [
        { tierListId, bookId: 200, tierId: 10, rank: 0 },
        { tierListId, bookId: 3076, tierId: null, rank: 0, coverImageUrl: 'url' },
      ],
    });
  });

  it('запрашивает решение для пары временных книг даже при смене ID после отката', async () => {
    const payload = {
      newBooks: ['a','b'].map(tempId => ({ tempId, title: 'Избранное', author: 'Автор', coverImageUrl: '' })),
      placements: ['a','b'].map((bookId, rank) => ({ bookId, tierId: null, rank })),
    };
    let id = 300;
    mocks.resolveSharedBook.mockImplementation(async (_, __, input) => {
      if (input.tempId === 'a') return { id, created: true };
      return { id: input.confirmMatch?.({ id, title: input.title }) === false ? 400 : id };
    });
    const error = await service.saveAll(tierListId, userId, payload).catch(e => e);
    expect(error.conflict).toMatchObject({ kind: 'identity', left: 'a', right: 'b' });
    expect(prisma.bookPlacement.createMany).not.toHaveBeenCalled();
    id++;
    const result = await service.saveAll(tierListId, userId, { ...payload, decisions: [{ key: error.conflict.key, choice: 'separate' }] });
    expect(result.bookReplacements.map(r => r.realId)).toEqual(['301','400']);
  });

  it('привязывает выбранную книгу каталога по ID без поиска по названию и сохраняет заметку', async () => {
    const result = await service.saveAll(tierListId, userId, {
      newBooks: [{ tempId: 't', catalogId: 71, title: 'Избранное', thoughts: 'важно', coverImageUrl: '' }],
      placements: [{ bookId: 't', tierId: null, rank: 0 }],
    });
    expect(result.bookReplacements[0].realId).toBe('71');
    expect(mocks.resolveSharedBook).not.toHaveBeenCalled();
    expect(prisma.bookPlacement.createMany).toHaveBeenCalledWith({ data: [expect.objectContaining({ bookId: 71, thoughts: 'важно' })] });
  });

  it('повтор не дописывает ту же заметку, редактор получает выбранную обложку', async () => {
    (prisma.bookPlacement.findMany as any).mockResolvedValue([{ bookId: 201, thoughts: 'А\n\n—\n\nБ', coverImageUrl: 'old' }]);
    const payload = { newBooks: [{ tempId: 't', title: 'Дюна', coverImageUrl: 'new', thoughts: 'Б' }], placements: [{ bookId: 't', tierId: null, rank: 0 }] };
    const error = await service.saveAll(tierListId, userId, payload).catch(e => e);
    const result = await service.saveAll(tierListId, userId, { ...payload, decisions: [{ key: error.conflict.key, choice: 'right' }] });
    expect(result.bookReplacements[0]).toMatchObject({ thoughts: 'А\n\n—\n\nБ', coverImageUrl: 'new' });
    expect(prisma.bookPlacement.update).toHaveBeenCalledWith(expect.objectContaining({ data: { rank: 0, tierId: null, coverImageUrl: 'new' } }));
  });

  it('останавливает сохранение одной книги в разных тирах', async () => {
    vi.mocked(prisma.tier.count).mockResolvedValueOnce(2);
    await expect(service.saveAll(tierListId, userId, {
      placements: [10,11].map(tierId => ({ bookId: 201, tierId, rank: 0 })),
    })).rejects.toMatchObject({ conflict: { kind: 'tier' } });
    expect(prisma.bookPlacement.createMany).not.toHaveBeenCalled();
  });

  it('объединяет заметки и оставляет книгу в тире независимо от порядка', async () => {
    const result = await service.saveAll(tierListId, userId, {
      newBooks: ['А','Б','А'].map((thoughts,i) => ({ tempId: `b${i}`, title: 'Дюна', thoughts, coverImageUrl: '' })),
      placements: [null,10,null].map((tierId,i) => ({ bookId: `b${i}`, tierId, rank: 0 })),
    });
    expect(result.savedCounts).toEqual({ total: 1, ranked: 1 });
    expect(prisma.bookPlacement.createMany).toHaveBeenCalledWith({ data: [expect.objectContaining({ tierId: 10, thoughts: 'А\n\n—\n\nБ' })] });
  });

  it('разрешает дубли последовательно и возвращает оба tempId для одного вхождения', async () => {
    let resolved = false;
    mocks.resolveSharedBook.mockImplementationOnce(async () => {
      await Promise.resolve();
      resolved = true;
      return { id: 300 };
    }).mockImplementationOnce(async () => {
      expect(resolved).toBe(true);
      return { id: 300 };
    });

    const payload = {
      newBooks: [
        { tempId: 'local-dup-1', title: 'Дюна', author: 'Фрэнк Герберт', coverImageUrl: 'url' },
        { tempId: 'local-dup-2', title: 'Дюна', author: 'Фрэнк Герберт', coverImageUrl: 'url' },
      ],
      placements: [
        { bookId: 'local-dup-1', tierId: 10, rank: 0 },
        { bookId: 'local-dup-2', tierId: null, rank: 0 },
      ],
    };

    const result = await service.saveAll(tierListId, userId, payload);

    expect(result.bookReplacements).toEqual([
      { tempId: 'local-dup-1', realId: '300', coverImageUrl: 'url' },
      { tempId: 'local-dup-2', realId: '300', coverImageUrl: 'url' },
    ]);
    expect(prisma.bookPlacement.createMany).toHaveBeenCalledWith({
      data: [{ tierListId, bookId: 300, tierId: 10, rank: 0, coverImageUrl: 'url' }],
    });
  });

  it('при удалении последнего вхождения удаляет только связь в текущем листе', async () => {
    await service.saveAll(tierListId, userId, { deletedBookIds: [200] });

    expect(prisma.bookPlacement.deleteMany).toHaveBeenCalledWith({
      where: { tierListId, bookId: { in: [200] } },
    });
    expect(prisma.book.deleteMany).not.toHaveBeenCalled();
    expect(prisma.bookPlacement.groupBy).not.toHaveBeenCalled();
  });

  it('распознаёт временный ID без дефиса при совпадении с числовой ссылкой на ту же книгу', async () => {
    await service.saveAll(tierListId, userId, {
      newBooks: [{ tempId: 'local1', title: 'Дюна', coverImageUrl: 'cov' }],
      placements: [
        { bookId: 'local1', tierId: null, rank: 0 },
        { bookId: 201, tierId: null, rank: 1 },
      ],
    });

    expect(prisma.book.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { in: [201] }, mergedIntoId: null },
    }));
    expect(prisma.bookPlacement.createMany).toHaveBeenCalledWith({
      data: [{ tierListId, bookId: 201, tierId: null, rank: 0, coverImageUrl: 'cov' }],
    });
  });

  it('устаревший снимок после объединения ремапится на канон и не удаляет перенесённое размещение', async () => {
    (prisma.book.findMany as any).mockImplementation((args: any) => {
      // active-книг нет: 3394 уже склеена
      if (args.where?.mergedIntoId === null) return Promise.resolve([]);
      const ids: number[] = args.where?.id?.in ?? [];
      return Promise.resolve(ids.map((id) =>
        id === 3394 ? { id, mergedIntoId: 3422 } : { id, mergedIntoId: null },
      ));
    });
    (prisma.bookPlacement.findMany as any).mockResolvedValue([{ bookId: 3422 }]);

    const result = await service.saveAll(tierListId, userId, {
      placements: [{ bookId: 3394, tierId: null, rank: 0 }],
    });

    expect(prisma.bookPlacement.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { tierListId_bookId: { tierListId, bookId: 3422 } },
    }));
    expect(prisma.bookPlacement.createMany).not.toHaveBeenCalled();
    expect(prisma.bookPlacement.deleteMany).not.toHaveBeenCalled();
    expect(result.missingBookIds).toBeUndefined();
  });

  it('ремапит старый bookId на канон, которого ещё нет в листе', async () => {
    (prisma.book.findMany as any).mockImplementation((args: any) => {
      if (args.where?.mergedIntoId === null) return Promise.resolve([]);
      const ids: number[] = args.where?.id?.in ?? [];
      return Promise.resolve(ids.map((id) =>
        id === 3394 ? { id, mergedIntoId: 3422 } : { id, mergedIntoId: null },
      ));
    });
    (prisma.bookPlacement.findMany as any).mockResolvedValue([]);

    await service.saveAll(tierListId, userId, {
      placements: [{ bookId: 3394, tierId: 10, rank: 0 }],
    });

    expect(prisma.bookPlacement.createMany).toHaveBeenCalledWith({
      data: [{ tierListId, bookId: 3422, tierId: 10, rank: 0 }],
    });
  });

  it('пропускает отсутствующие книги и возвращает их ID как недоступные', async () => {
    (prisma.book.findMany as any).mockResolvedValue([]);
    const result = await service.saveAll(tierListId, userId, {
      placements: [{ bookId: 999, tierId: null, rank: 0 }],
    });

    expect(prisma.book.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { in: [999] }, mergedIntoId: null },
    }));
    expect(result.missingBookIds).toEqual([999]);
    expect(prisma.bookPlacement.createMany).not.toHaveBeenCalled();
  });

  it('при повторном добавлении удалённой книги в том же запросе сохраняет существующие личные данные', async () => {
    (prisma.bookPlacement.findMany as any).mockResolvedValue([
      { bookId: 201, thoughts: 'мои мысли', coverImageUrl: 'cov' },
    ]);
    const payload = {
      deletedBookIds: [201],
      newBooks: [{ tempId: 'local-1', title: 'Дюна', coverImageUrl: 'new', thoughts: 'новые' }],
      placements: [{ bookId: 'local-1', tierId: null, rank: 3 }],
    };
    const error = await service.saveAll(tierListId, userId, payload).catch(e => e);
    expect(error.conflict).toMatchObject({ kind: 'cover', covers: ['cov', 'new'] });
    await service.saveAll(tierListId, userId, { ...payload, decisions: [{ key: error.conflict.key, choice: 'left' }] });

    expect(prisma.bookPlacement.update).toHaveBeenCalledWith({
      where: { tierListId_bookId: { tierListId, bookId: 201 } },
      data: { tierId: null, rank: 3, thoughts: 'мои мысли\n\n—\n\nновые' },
    });
    expect(prisma.bookPlacement.createMany).not.toHaveBeenCalled();
    expect(prisma.bookPlacement.deleteMany).not.toHaveBeenCalled();
  });
});

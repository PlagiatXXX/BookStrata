import { describe, it, expect, vi, beforeEach } from "vitest";

const completeBook = {
  id: 1,
  title: "Война и мир",
  author: "Лев Толстой",
  authorId: 10,
  coverImageUrl: "/cover.jpg",
  description: "Роман-эпопея",
  genre: "Классика",
  tags: ["роман"],
  status: "draft",
  publishedAt: null,
  publishedYear: 1869,
};

vi.mock("../../lib/prisma.js", () => ({
  prisma: {
    $transaction: vi.fn((fn: (tx: any) => Promise<unknown>) => fn({ book: mockBookTx })),
    book: {},
  },
}));

const mockBookTx = {
  findUnique: vi.fn(),
  update: vi.fn(),
};

import { publishBook, publishBookTx, unpublishBook, IncompleteBookError } from "./bookPublish.service.js";
import { prisma } from '../../lib/prisma.js';

describe("publishBook", () => {
  it('защищает служебное имя, но не блокирует поддерживаемую каталогом старую роль', async () => {
    const { checkEditorialPublication } = await import('./bookPublish.service.js');
    const { editorialPayloadSchema } = await import('../admin-books/editorialDraft.schema.js');
    const data = editorialPayloadSchema.parse({ schemaVersion: 1, book: { title: 'Книга' }, cover: {}, progress: {
      passport: 'processed', guide: 'processed', dna: 'processed', chain: 'processed', insights: 'processed', characters: 'processed', review: 'processed' },
      characters: [{ key: '77', name: 'Крис', role: 'antagonist', description: 'Герой', privateAliases: ['Тайное  имя'], aliases: ['Тайное имя'] }] });
    const errors = checkEditorialPublication(1, data).errors.join(' ');
    expect(errors).not.toMatch(/Крис.*роль.*Персонажи/i);
    expect(errors).toMatch(/служебное имя/i);
  });

  it('разделяет технические ошибки и редакционные замечания независимо от отметки готовности', async () => {
    const { checkEditorialPublication } = await import('./bookPublish.service.js');
    const { editorialPayloadSchema } = await import('../admin-books/editorialDraft.schema.js');
    const data = editorialPayloadSchema.parse({ schemaVersion: 1, book: { title: '  ' }, cover: {}, progress: {
      passport: 'processed', guide: 'processed', dna: 'processed', chain: 'processed', insights: 'processed', characters: 'processed', review: 'processed' } });
    const result = checkEditorialPublication(1, data);
    expect(result.errors.join(' ')).toMatch(/адрес/i);
    expect(result.errors.join(' ')).not.toMatch(/автор|источник|независимая проверка|год|теги|ISBN|рейтинг/i);
    expect(result.warnings.join(' ')).toMatch(/автор/i);
    expect(result.warnings.join(' ')).toMatch(/источник/i);
    expect(result.warnings.join(' ')).toMatch(/№7/);
  });
  beforeEach(() => vi.clearAllMocks());

  it("публикует полную книгу и проставляет publishedAt", async () => {
    mockBookTx.findUnique.mockResolvedValue(completeBook);
    mockBookTx.update.mockResolvedValue({ ...completeBook, status: "published", publishedAt: new Date() });

    await publishBook(1);

    expect(mockBookTx.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: expect.objectContaining({ status: "published" }),
    });
    // publishedAt проставлен только если не было
    const data = mockBookTx.update.mock.calls[0][0].data;
    expect(data.publishedAt).toBeInstanceOf(Date);
  });

  it("НЕ перезаписывает publishedAt при повторной публикации", async () => {
    const firstPublishedAt = new Date("2026-08-01T10:00:00Z");
    mockBookTx.findUnique.mockResolvedValue({ ...completeBook, status: "draft", publishedAt: firstPublishedAt });

    await publishBook(1);

    const data = mockBookTx.update.mock.calls[0][0].data;
    expect(data.publishedAt).toBe(firstPublishedAt);
  });

  it('публикует неполную карточку при явном решении редактора', async () => {
    mockBookTx.findUnique.mockResolvedValue({ ...completeBook, publishedYear: null, description: null, tags: [] });
    await prisma.$transaction(tx => publishBookTx(tx, 1, 'editor'));
    expect(mockBookTx.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { status: 'published', publishedAt: expect.any(Date) } });
  });

  it("сохраняет строгую проверку полноты при автоматической публикации", async () => {
    mockBookTx.findUnique.mockResolvedValue({
      ...completeBook,
      description: null,
      publishedYear: null,
      tags: [],
    });

    await expect(publishBook(1)).rejects.toThrow(IncompleteBookError);
    try {
      await publishBook(1);
    } catch (e) {
      expect((e as IncompleteBookError).missingFields).toEqual(["tags", "description", "publishedYear"]);
    }
    expect(mockBookTx.update).not.toHaveBeenCalled();
  });

  it("бросает ошибку, если книга не найдена", async () => {
    mockBookTx.findUnique.mockResolvedValue(null);
    await expect(publishBook(999)).rejects.toThrow("book_not_found");
  });
});

describe("unpublishBook", () => {
  beforeEach(() => vi.clearAllMocks());

  it("переводит в draft и сохраняет publishedAt", async () => {
    const publishedAt = new Date("2026-08-01T10:00:00Z");
    mockBookTx.findUnique.mockResolvedValue({ ...completeBook, status: "published", publishedAt });

    await unpublishBook(1, true);

    expect(mockBookTx.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { status: "draft" },
    });
  });
});

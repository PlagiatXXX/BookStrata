// backend/src/modules/admin-books/admin-books.tags.spec.ts
// Ревью 25.12, замечание №23: дубликаты тегов в админке ломают косинусную
// меру сходства в §8, поэтому в базу пишется множество.
import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    book: { findUnique: vi.fn(), update: vi.fn() },
    bookSlugHistory: { findUnique: vi.fn(), delete: vi.fn(), create: vi.fn() },
    series: { findUnique: vi.fn() },
    $transaction: vi.fn(async (cb: (tx: unknown) => unknown) =>
      cb({
        $queryRaw: vi.fn().mockResolvedValue([]),
        book: { update: (...args: unknown[]) => mockPrisma.book.update(...args) },
      }),
    ),
  },
}));

vi.mock("../../lib/prisma.js", () => ({ prisma: mockPrisma }));
vi.mock("../books/trending.service.js", () => ({
  invalidateTrendingCache: vi.fn(),
}));

import { updateBookAdmin } from "./admin-books.service.js";

const book = {
  id: 1,
  slug: "dune",
  title: "Дюна",
  status: "draft",
  tags: [],
  coverImageUrl: null,
  ogImageUrl: null,
  animatedCoverUrl: null,
  rating: null,
};

describe("updateBookAdmin: теги как множество (§23)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.book.findUnique.mockResolvedValue(book);
    mockPrisma.book.update.mockResolvedValue(book);
  });

  it("убирает повторы, пробелы и пустые значения", async () => {
    await updateBookAdmin(1, {
      tags: ["  роман ", "роман", "", "  ", "эпос"],
    });

    expect(mockPrisma.book.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { tags: ["роман", "эпос"] },
    });
  });

  it("не создаёт лишних ключей, если тегов нет", async () => {
    await updateBookAdmin(1, { tags: [] });

    expect(mockPrisma.book.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { tags: [] },
    });
  });
});

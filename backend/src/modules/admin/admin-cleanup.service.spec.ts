import type { PrismaClient } from "@prisma/client";
import { expect, it, vi } from "vitest";
import { cleanupLoadTestUsers } from "./admin-cleanup.service.js";

it("удаляет нагрузочных пользователей и их данные, сохраняя книги без размещений", async () => {
  const prisma = {
    user: { findMany: vi.fn().mockResolvedValue([{ id: 17, username: "load_17" }]) },
    template: { deleteMany: vi.fn().mockResolvedValue({ count: 2 }) },
    feedback: { deleteMany: vi.fn() },
    discussion: { deleteMany: vi.fn() },
    discussionMessage: { deleteMany: vi.fn() },
    $executeRawUnsafe: vi.fn().mockResolvedValue(1),
    book: { deleteMany: vi.fn().mockResolvedValue({ count: 3 }), delete: vi.fn() },
  };

  const result = await cleanupLoadTestUsers(prisma as unknown as PrismaClient);

  expect(prisma.template.deleteMany).toHaveBeenCalledWith({ where: { authorId: { in: [17] } } });
  expect(prisma.book.deleteMany).not.toHaveBeenCalled();
  expect(prisma.book.delete).not.toHaveBeenCalled();
  expect(result).toEqual({ deleted: 1, orphanedBooks: 0, usernames: ["load_17"], templatesDeleted: 2 });
});

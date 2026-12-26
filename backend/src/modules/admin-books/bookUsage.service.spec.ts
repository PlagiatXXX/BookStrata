import Fastify, { type FastifyRequest } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { adminBooksRoutes } from "./admin-books.route.js";

const { findUnique, getBookAdmin, listBooks } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  getBookAdmin: vi.fn(),
  listBooks: vi.fn(),
}));

vi.mock("../../lib/prisma.js", () => ({
  prisma: { book: { findUnique }, bookEditorSetting: { findUnique: vi.fn().mockResolvedValue(null) } },
}));
vi.mock("./admin-books.service.js", () => ({
  getBookAdmin,
  listBooks,
  isSeriesRoleValue: (value: unknown) => typeof value === "string",
  isContextReviewConclusion: (value: unknown) => typeof value === "string",
}));
vi.mock("../auth/auth.middleware.js", () => ({
  authMiddleware: async (request: FastifyRequest) => {
    const role = request.headers.authorization;
    if (role) Object.assign(request, { user: { userId: 1, username: "test", role } });
  },
}));

describe("Использование книги в админской карточке", () => {
  const app = Fastify();
  const url = "/api/admin/books/42";
  const headers = { authorization: "admin" };

  beforeAll(async () => {
    await app.register(adminBooksRoutes, { prefix: "/api/admin/books" });
  });
  afterAll(() => app.close());
  beforeEach(() => {
    vi.clearAllMocks();
    getBookAdmin.mockResolvedValue({ id: 42, title: "Дюна" });
  });

  it("считает владельцев без повторов внутри группы и на пересечении групп", async () => {
    findUnique.mockResolvedValueOnce({
      createdBy: { id: 9, username: "reader" },
      statuses: [{ userId: 1 }, { userId: 2 }],
      placements: [2, 2, 3, 4].map((userId) => ({ tierList: { userId } })),
      _count: { ratings: 7 },
    });

    const res = await app.inject({ url, headers });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toEqual({
      id: 42,
      title: "Дюна",
      usage: {
        createdBy: { id: 9, username: "reader" },
        shelfUsers: 2,
        tierListUsers: 3,
        uniqueUsers: 4,
        ratings: 7,
      },
    });
    expect(findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 42 } }));
  });

  it("не подставляет владельца личной книги вместо неизвестного создателя", async () => {
    findUnique.mockResolvedValueOnce({
      userId: 5,
      user: { id: 5, username: "owner" },
      createdBy: null,
      statuses: [],
      placements: [],
      _count: { ratings: 0 },
    });
    const res = await app.inject({ url, headers });
    expect(res.json().data.usage).toEqual({
      createdBy: null, shelfUsers: 0, tierListUsers: 0, uniqueUsers: 0, ratings: 0,
    });
  });

  it.each(["user", "moderator"])("закрывает доступ для роли %s", async (role) => {
    const res = await app.inject({ url, headers: { authorization: role } });
    expect(res.statusCode).toBe(403);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("пропускает статистику при запросе списка и отсутствующей книги", async () => {
    listBooks.mockResolvedValueOnce({ items: [{ id: 42 }], total: 1 });
    const list = await app.inject({ url: "/api/admin/books", headers });
    expect(list.statusCode).toBe(200);
    expect(list.json().data.items).toEqual([{ id: 42 }]);
    getBookAdmin.mockResolvedValueOnce(null);
    expect((await app.inject({ url, headers })).statusCode).toBe(404);
    expect(findUnique).not.toHaveBeenCalled();
  });
});

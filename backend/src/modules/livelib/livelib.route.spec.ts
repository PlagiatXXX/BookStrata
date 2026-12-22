import { describe, it, expect, vi, beforeEach } from "vitest";
import Fastify from "fastify";
import rateLimit from "@fastify/rate-limit";

vi.mock("../../lib/prisma.js", () => ({
  prisma: {
    user: { update: vi.fn() },
    livelibImport: { create: vi.fn() },
  },
}));
vi.mock("../auth/auth.middleware.js", () => ({
  authMiddleware: vi.fn((req: { user?: { userId: number } }, _reply: unknown, done: () => void) => {
    req.user = { userId: 42 };
    done();
  }),
}));
vi.mock("./livelib.service.js", () => ({
  fetchUserBooks: vi.fn(),
}));

import { livelibRoutes } from "./livelib.route.js";
import { fetchUserBooks } from "./livelib.service.js";
import { prisma } from "../../lib/prisma.js";

const book = (status: "read" | "want_to_read", i: number) => ({
  openLibraryKey: `livelib:/book/${i}`,
  title: `Книга ${i}`,
  author: "Автор",
  coverUrl: null,
  coverUrlLarge: null,
  shelfStatus: status,
});

describe("POST /api/books/livelib-import", () => {
  let app: ReturnType<typeof Fastify>;

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.mocked(prisma.user.update).mockResolvedValue({} as never);
    vi.mocked(prisma.livelibImport.create).mockResolvedValue({} as never);
    app = Fastify({ logger: false });
    await app.register(rateLimit, {
      global: true,
      max: 1000,
      timeWindow: "1 minute",
    });
    await app.register(livelibRoutes, { prefix: "/api/books" });
    await app.ready();
  });

  it("сохраняет ник в профиль и пишет лог импорта", async () => {
    vi.mocked(fetchUserBooks).mockResolvedValueOnce({
      books: [book("read", 1), book("read", 2), book("want_to_read", 3)],
      truncated: false,
      pagesFetched: 4,
    });

    const res = await app.inject({
      method: "POST",
      url: "/api/books/livelib-import",
      payload: { username: "xlilrina" },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().data.username).toBe("xlilrina");
    expect(res.json().data.books).toHaveLength(3);
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 42 },
      data: { livelibUsername: "xlilrina" },
      select: { id: true },
    });
    expect(prisma.livelibImport.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 42,
        username: "xlilrina",
        booksCount: 3,
        readCount: 2,
        wishCount: 1,
        pagesFetched: 4,
        truncated: false,
      }),
    });
  });

  it("ошибка сохранения метаданных не ломает ответ импорта", async () => {
    vi.mocked(fetchUserBooks).mockResolvedValueOnce({
      books: [book("read", 1)],
      truncated: true,
      pagesFetched: 1,
    });
    vi.mocked(prisma.user.update).mockRejectedValueOnce(new Error("db down"));

    const res = await app.inject({
      method: "POST",
      url: "/api/books/livelib-import",
      payload: { username: "xlilrina" },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().data.truncated).toBe(true);
  });

  it("ограничивает импорт пятью запросами за 10 минут", async () => {
    vi.mocked(fetchUserBooks).mockResolvedValue({
      books: [book("read", 1)],
      truncated: false,
      pagesFetched: 1,
    });

    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await app.inject({
        method: "POST",
        url: "/api/books/livelib-import",
        payload: { username: "xlilrina" },
      });
      statuses.push(res.statusCode);
    }

    expect(statuses.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
    expect(statuses[5]).toBe(429);
  });
});

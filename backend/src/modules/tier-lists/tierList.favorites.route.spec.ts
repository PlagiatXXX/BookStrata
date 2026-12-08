import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import Fastify from "fastify";
import { ZodError } from "zod";
import { AppError } from "../../lib/errors.js";
import { ErrorCodes, createApiError, type ErrorCode } from "../../lib/api-response.js";

// Мокаем тяжёлые/внешние зависимости роута (как в tierList.private-access.spec.ts)
vi.mock("./tierList.service.js", () => ({
  getFullTierList: vi.fn(),
  getPublicTierLists: vi.fn(),
  getUserTierLists: vi.fn(),
  getLikedTierLists: vi.fn(),
  getTierListWhereClause: vi.fn(),
  isUuid: vi.fn(() => false),
  addBooksToTierList: vi.fn(),
}));

vi.mock("./tierList.favorites.service.js", () => ({
  getFavoritesPreview: vi.fn(),
  collectFavorites: vi.fn(),
}));

vi.mock("./likes/likes.service.js", () => ({
  like: vi.fn(),
  unlike: vi.fn(),
  getLikesWithStatus: vi.fn(),
}));

vi.mock("../../lib/upload.js", () => ({
  uploadBase64: vi.fn(),
  uploadFromUrl: vi.fn(),
  uploadBase64WithOg: vi.fn(),
  uploadFromUrlWithOg: vi.fn(),
}));

vi.mock("../../lib/nsfw-check.js", () => ({
  assertImageAllowed: vi.fn(),
}));

vi.mock("../../lib/event-emitter.js", () => ({
  eventBus: {
    emit: vi.fn().mockResolvedValue([]),
    on: vi.fn(),
  },
}));

import * as favoritesService from "./tierList.favorites.service.js";

const USER_ID = 7;

describe("Роуты подборки «Мои любимые книги» (/favorites)", () => {
  let app: ReturnType<typeof Fastify>;

  async function createApp() {
    const instance = Fastify({ logger: false });

    // Подделка auth: request.user из токена (как делает глобальный authPlugin)
    instance.addHook("preHandler", (request: any, _reply: any, done: any) => {
      if (request.headers.authorization === "Bearer user-token") {
        request.user = { userId: USER_ID, username: "user", role: "user" };
      }
      done();
    });

    // Тот же формат ошибок, что в глобальном setErrorHandler (server.ts)
    instance.setErrorHandler((error, _req, reply) => {
      if (error instanceof AppError) {
        return reply
          .code(error.statusCode)
          .send(createApiError(error.code as ErrorCode, error.message));
      }
      if (error instanceof ZodError) {
        return reply
          .code(400)
          .send(createApiError(ErrorCodes.VALIDATION_ERROR, error.issues[0]?.message ?? "Ошибка валидации"));
      }
      return reply.code(500).send({ error: { code: "internal_error", message: error.message } });
    });

    const { tierListRoutes } = await import("./tierList.route.js");
    await instance.register(tierListRoutes, { prefix: "/api/tier-lists" });
    await instance.ready();
    return instance;
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    app = await createApp();
  });

  afterEach(async () => {
    await app.close();
  });

  describe("GET /api/tier-lists/favorites/preview", () => {
    it("без токена — 401", async () => {
      const res = await app.inject({ method: "GET", url: "/api/tier-lists/favorites/preview" });
      expect(res.statusCode).toBe(401);
      expect(favoritesService.getFavoritesPreview).not.toHaveBeenCalled();
    });

    it("с токеном возвращает форму превью и передаёт year", async () => {
      vi.mocked(favoritesService.getFavoritesPreview).mockResolvedValue({
        totalBooks: 3,
        totalLists: 2,
        covers: ["https://cdn/1.webp", "https://cdn/2.webp"],
        years: [2026, 2025],
        existingListId: null,
      });

      const res = await app.inject({
        method: "GET",
        url: "/api/tier-lists/favorites/preview?year=2026",
        headers: { authorization: "Bearer user-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().data).toEqual({
        totalBooks: 3,
        totalLists: 2,
        covers: ["https://cdn/1.webp", "https://cdn/2.webp"],
        years: [2026, 2025],
        existingListId: null,
      });
      expect(favoritesService.getFavoritesPreview).toHaveBeenCalledWith(USER_ID, 2026);
    });

    it("без year в query передаёт undefined", async () => {
      vi.mocked(favoritesService.getFavoritesPreview).mockResolvedValue({
        totalBooks: 0,
        totalLists: 0,
        covers: [],
        years: [],
        existingListId: null,
      });

      const res = await app.inject({
        method: "GET",
        url: "/api/tier-lists/favorites/preview",
        headers: { authorization: "Bearer user-token" },
      });

      expect(res.statusCode).toBe(200);
      expect(favoritesService.getFavoritesPreview).toHaveBeenCalledWith(USER_ID, undefined);
    });

    it("year вне диапазона 2000–2100 — 400", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/tier-lists/favorites/preview?year=1999",
        headers: { authorization: "Bearer user-token" },
      });

      expect(res.statusCode).toBe(400);
      expect(favoritesService.getFavoritesPreview).not.toHaveBeenCalled();
    });
  });

  describe("POST /api/tier-lists/favorites/collect", () => {
    it("без токена — 401", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/tier-lists/favorites/collect",
        payload: {},
      });
      expect(res.statusCode).toBe(401);
      expect(favoritesService.collectFavorites).not.toHaveBeenCalled();
    });

    it("при пустом скоупе — 409 с кодом FAVORITES_EMPTY", async () => {
      vi.mocked(favoritesService.collectFavorites).mockRejectedValue(
        new AppError(
          409,
          ErrorCodes.FAVORITES_EMPTY,
          "Нет книг из верхних тиров тир-листов за выбранный период",
        ),
      );

      const res = await app.inject({
        method: "POST",
        url: "/api/tier-lists/favorites/collect",
        headers: { authorization: "Bearer user-token" },
        payload: {},
      });

      expect(res.statusCode).toBe(409);
      expect(res.json().error.code).toBe(ErrorCodes.FAVORITES_EMPTY);
    });

    it("создаёт лист (created=true), повторный collect обновляет тот же id (created=false)", async () => {
      vi.mocked(favoritesService.collectFavorites)
        .mockResolvedValueOnce({ id: "fav-1", slug: "moi-lyubimye-knigi", created: true, booksCount: 5 })
        .mockResolvedValueOnce({ id: "fav-1", slug: "moi-lyubimye-knigi", created: false, booksCount: 6 });

      const createdRes = await app.inject({
        method: "POST",
        url: "/api/tier-lists/favorites/collect",
        headers: { authorization: "Bearer user-token" },
        payload: {},
      });
      expect(createdRes.statusCode).toBe(200);
      expect(createdRes.json().data).toEqual({
        id: "fav-1",
        slug: "moi-lyubimye-knigi",
        created: true,
        booksCount: 5,
      });
      expect(favoritesService.collectFavorites).toHaveBeenCalledWith(USER_ID, undefined);

      const updatedRes = await app.inject({
        method: "POST",
        url: "/api/tier-lists/favorites/collect",
        headers: { authorization: "Bearer user-token" },
        payload: {},
      });
      expect(updatedRes.statusCode).toBe(200);
      expect(updatedRes.json().data.id).toBe("fav-1");
      expect(updatedRes.json().data.created).toBe(false);
      expect(updatedRes.json().data.booksCount).toBe(6);
    });

    it("передаёт year из body в сервис", async () => {
      vi.mocked(favoritesService.collectFavorites).mockResolvedValue({
        id: "fav-2026",
        slug: "lyubimoe-za-2026",
        created: true,
        booksCount: 2,
      });

      const res = await app.inject({
        method: "POST",
        url: "/api/tier-lists/favorites/collect",
        headers: { authorization: "Bearer user-token" },
        payload: { year: 2026 },
      });

      expect(res.statusCode).toBe(200);
      expect(favoritesService.collectFavorites).toHaveBeenCalledWith(USER_ID, 2026);
    });
  });
});

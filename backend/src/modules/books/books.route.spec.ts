// backend/src/modules/books/books.route.spec.ts
// Регресс-тест авторизованных эндпоинтов книг: request.user, который ставит
// глобальный authPlugin, имеет форму { userId, username, role } — роуты должны
// читать user.userId (а не user.id). До 13.08.2026 здесь был user?.id → все
// авторизованные эндпоинты книг отдавали 401 даже с валидным токеном.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import Fastify from "fastify";

const mocks = vi.hoisted(() => ({
  prisma: {
    book: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
  },
  searchBooks: vi.fn(),
  getBookPageData: vi.fn(),
  toggleBookLike: vi.fn(),
  getBookComments: vi.fn(),
  createBookComment: vi.fn(),
  updateBookComment: vi.fn(),
  deleteBookComment: vi.fn(),
  toggleBookCommentLike: vi.fn(),
  linkBooksToTierList: vi.fn(),
  assertOwner: vi.fn(),
  searchCatalogBooks: vi.fn(),
  castGuestReadingVote: vi.fn(),
  castUserReadingVote: vi.fn(),
  getReadingStatusCounts: vi.fn(),
  claimGuestReadingVotes: vi.fn(),
}));

vi.mock("../../lib/prisma.js", () => ({ prisma: mocks.prisma }));
vi.mock("./books.service.js", () => ({ searchBooks: mocks.searchBooks }));
vi.mock("./bookPage.service.js", () => ({ getBookPageData: mocks.getBookPageData }));
vi.mock("./bookLike.service.js", () => ({ toggleBookLike: mocks.toggleBookLike }));
vi.mock("./bookComment.service.js", () => ({
  getBookComments: mocks.getBookComments,
  createBookComment: mocks.createBookComment,
  updateBookComment: mocks.updateBookComment,
  deleteBookComment: mocks.deleteBookComment,
  toggleBookCommentLike: mocks.toggleBookCommentLike,
}));
vi.mock("../tier-lists/tierList.books.service.js", () => ({
  linkBooksToTierList: mocks.linkBooksToTierList,
}));
vi.mock("./catalogSearch.service.js", () => ({
  searchCatalogBooks: mocks.searchCatalogBooks,
}));
vi.mock("./bookReadingVotes.service.js", () => ({
  castGuestReadingVote: mocks.castGuestReadingVote,
  castUserReadingVote: mocks.castUserReadingVote,
  getReadingStatusCounts: mocks.getReadingStatusCounts,
  claimGuestReadingVotes: mocks.claimGuestReadingVotes,
}));
vi.mock("../tier-lists/tierList.utils.js", () => ({
  assertOwner: mocks.assertOwner,
}));
vi.mock("../auth/auth.middleware.js", () => ({
  authMiddleware: vi.fn((request: any, _reply: any, done: any) => {
    // Повторяем поведение реального authPlugin: request.user = { userId, ... }
    if (request.headers.authorization === "Bearer valid-token") {
      request.user = { userId: 7, username: "reader", role: "user" };
    }
    done();
  }),
}));

import { booksRoutes } from "./books.route.js";

async function buildApp() {
  const app = Fastify();
  // Имитация глобального authPlugin: ставит request.user для любого запроса
  // с валидным токеном (важно для публичного GET /:slug → userLike).
  app.addHook("onRequest", (request: any, _reply: any, done: any) => {
    if (request.headers.authorization === "Bearer valid-token") {
      request.user = { userId: 7, username: "reader", role: "user" };
    }
    done();
  });
  await app.register(booksRoutes, { prefix: "/api/books" });
  await app.ready();
  return app;
}

describe("books.route.ts — request.user.userId (регресс user?.id → 401)", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    mocks.prisma.book.findUnique.mockResolvedValue({
      id: 1,
      title: "Анна Каренина",
      author: "Лев Толстой",
      coverImageUrl: "/c.jpg",
      externalId: null,
      source: "local",
      status: "published",
    });
    mocks.toggleBookLike.mockResolvedValue({ liked: true, likesCount: 6 });
    mocks.getReadingStatusCounts.mockResolvedValue({
      wantToRead: 1,
      reading: 2,
      read: 3,
    });
    app = await buildApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it("POST /:slug/like с валидным токеном проходит и передаёт userId=7", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/books/anna-karenina-lev-tolstoj/like",
      headers: { authorization: "Bearer valid-token" },
    });

    expect(res.statusCode).toBe(200);
    expect(mocks.toggleBookLike).toHaveBeenCalledWith("anna-karenina-lev-tolstoj", 7);
  });

  it("POST /:slug/like без токена → 401, сервис не вызван", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/books/anna-karenina-lev-tolstoj/like",
    });

    expect(res.statusCode).toBe(401);
    expect(mocks.toggleBookLike).not.toHaveBeenCalled();
  });

  it("POST /:slug/comments с токеном создаёт комментарий от userId=7", async () => {
    mocks.createBookComment.mockResolvedValue({ id: 5, content: "Шедевр" });

    const res = await app.inject({
      method: "POST",
      url: "/api/books/anna-karenina-lev-tolstoj/comments",
      headers: { authorization: "Bearer valid-token" },
      payload: { content: "Шедевр" },
    });

    expect(res.statusCode).toBe(201);
    expect(mocks.createBookComment).toHaveBeenCalledWith(
      "anna-karenina-lev-tolstoj", 7, "Шедевр", undefined,
    );
  });

  it("PATCH /:slug/comments/:id — правка от userId=7 с ролью", async () => {
    mocks.updateBookComment.mockResolvedValue({ id: 5, content: "Исправлено" });

    const res = await app.inject({
      method: "PATCH",
      url: "/api/books/anna-karenina-lev-tolstoj/comments/5",
      headers: { authorization: "Bearer valid-token" },
      payload: { content: "Исправлено" },
    });

    expect(res.statusCode).toBe(200);
    expect(mocks.updateBookComment).toHaveBeenCalledWith(5, 7, "user", "Исправлено");
  });

  it("DELETE /:slug/comments/:id — удаление от userId=7", async () => {
    mocks.deleteBookComment.mockResolvedValue({ success: true });

    const res = await app.inject({
      method: "DELETE",
      url: "/api/books/anna-karenina-lev-tolstoj/comments/5",
      headers: { authorization: "Bearer valid-token" },
    });

    expect(res.statusCode).toBe(200);
    expect(mocks.deleteBookComment).toHaveBeenCalledWith(5, 7, "user");
  });

  it("POST /:slug/comments/:id/like — лайк комментария от userId=7", async () => {
    mocks.toggleBookCommentLike.mockResolvedValue({ liked: true, likesCount: 1 });

    const res = await app.inject({
      method: "POST",
      url: "/api/books/anna-karenina-lev-tolstoj/comments/5/like",
      headers: { authorization: "Bearer valid-token" },
    });

    expect(res.statusCode).toBe(200);
    expect(mocks.toggleBookCommentLike).toHaveBeenCalledWith(5, 7);
  });

  it("GET /:slug с токеном передаёт userId=7 в getBookPageData (userLike)", async () => {
    mocks.getBookPageData.mockResolvedValue({ book: { id: 1 }, userLike: true });

    const res = await app.inject({
      method: "GET",
      url: "/api/books/anna-karenina-lev-tolstoj",
      headers: { authorization: "Bearer valid-token" },
    });

    expect(res.statusCode).toBe(200);
    expect(mocks.getBookPageData).toHaveBeenCalledWith("anna-karenina-lev-tolstoj", 7);
  });

  it("POST /:slug/tier-lists с токеном добавляет в лист от userId=7", async () => {
    mocks.assertOwner.mockResolvedValue(undefined);
    mocks.linkBooksToTierList.mockResolvedValue([{ id: "p1" }]);

    const res = await app.inject({
      method: "POST",
      url: "/api/books/anna-karenina-lev-tolstoj/tier-lists",
      headers: { authorization: "Bearer valid-token" },
      payload: { tierListId: "tl-1" },
    });

    expect(res.statusCode).toBe(201);
    expect(mocks.assertOwner).toHaveBeenCalledWith("tl-1", 7);
    expect(mocks.linkBooksToTierList).toHaveBeenCalledWith("tl-1", [1]);
  });

  it("сообщает о повторном добавлении со страницы книги", async () => {
    mocks.assertOwner.mockResolvedValue(undefined);
    mocks.linkBooksToTierList.mockResolvedValue([]);
    const res = await app.inject({
      method: "POST", url: "/api/books/anna-karenina-lev-tolstoj/tier-lists",
      headers: { authorization: "Bearer valid-token" }, payload: { tierListId: "tl-1" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toEqual({ placement: null });
  });

  it("POST /:slug/reading-status — гость голосует по guestToken", async () => {
    mocks.castGuestReadingVote.mockResolvedValue({
      wantToRead: 1,
      reading: 2,
      read: 3,
    });

    const res = await app.inject({
      method: "POST",
      url: "/api/books/anna-karenina-lev-tolstoj/reading-status",
      payload: { status: "reading", guestToken: "guest-token-123" },
    });

    expect(res.statusCode).toBe(200);
    expect(mocks.castGuestReadingVote).toHaveBeenCalledWith(
      1,
      "guest-token-123",
      "reading",
    );
    expect(res.json().data).toEqual({
      counts: { wantToRead: 1, reading: 2, read: 3 },
    });
  });

  it("POST /:slug/reading-status — принимает числовой id книги как ссылку", async () => {
    mocks.castGuestReadingVote.mockResolvedValue({
      wantToRead: 1,
      reading: 2,
      read: 3,
    });

    const res = await app.inject({
      method: "POST",
      url: "/api/books/42/reading-status",
      payload: { status: "want_to_read", guestToken: "guest-token-123" },
    });

    expect(res.statusCode).toBe(200);
    expect(mocks.prisma.book.findUnique).toHaveBeenCalledWith({
      where: { id: 42 },
      select: { id: true, status: true },
    });
    expect(mocks.castGuestReadingVote).toHaveBeenCalledWith(
      1,
      "guest-token-123",
      "want_to_read",
    );
  });

  it("POST /:slug/reading-status — гость без guestToken → 400", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/books/anna-karenina-lev-tolstoj/reading-status",
      payload: { status: "read" },
    });

    expect(res.statusCode).toBe(400);
    expect(mocks.castGuestReadingVote).not.toHaveBeenCalled();
  });

  it("POST /:slug/reading-status — невалидный статус → 400", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/books/anna-karenina-lev-tolstoj/reading-status",
      payload: { status: "anhol", guestToken: "guest-token-123" },
    });

    expect(res.statusCode).toBe(400);
    expect(mocks.castGuestReadingVote).not.toHaveBeenCalled();
  });

  it("POST /:slug/reading-status — авторизованный двигает голос пользователя", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/books/anna-karenina-lev-tolstoj/reading-status",
      headers: { authorization: "Bearer valid-token" },
      payload: { status: "read" },
    });

    expect(res.statusCode).toBe(200);
    expect(mocks.castUserReadingVote).toHaveBeenCalledWith(1, 7, "read");
    expect(mocks.getReadingStatusCounts).toHaveBeenCalledWith(1);
    expect(res.json().data).toEqual({
      counts: { wantToRead: 1, reading: 2, read: 3 },
    });
  });

  it("POST /:slug/reading-status — черновик/неизвестная книга → 404", async () => {
    mocks.prisma.book.findUnique.mockResolvedValueOnce({
      id: 1,
      status: "draft",
    });

    const res = await app.inject({
      method: "POST",
      url: "/api/books/anna-karenina-lev-tolstoj/reading-status",
      payload: { status: "read", guestToken: "guest-token-123" },
    });

    expect(res.statusCode).toBe(404);
    expect(mocks.castGuestReadingVote).not.toHaveBeenCalled();
  });

  it("POST /reading-votes/claim-guest — переносит гостевой голос в аккаунт", async () => {
    mocks.claimGuestReadingVotes.mockResolvedValue({ moved: 1 });

    const res = await app.inject({
      method: "POST",
      url: "/api/books/reading-votes/claim-guest",
      headers: { authorization: "Bearer valid-token" },
      payload: { guestToken: "guest-token-123" },
    });

    expect(res.statusCode).toBe(200);
    expect(mocks.claimGuestReadingVotes).toHaveBeenCalledWith(
      7,
      "guest-token-123",
    );
    expect(res.json().data).toEqual({ moved: 1 });
  });

  it("POST /reading-votes/claim-guest — без токена → 401", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/books/reading-votes/claim-guest",
      payload: { guestToken: "guest-token-123" },
    });

    expect(res.statusCode).toBe(401);
    expect(mocks.claimGuestReadingVotes).not.toHaveBeenCalled();
  });

  it("GET /catalog-search — публичный поиск каталога", async () => {
    mocks.searchCatalogBooks.mockResolvedValue([
      { id: 1, title: "Дюна", author: "Герберт", slug: "dune", coverImageUrl: "/c/dune.jpg", rating: 9.0 },
    ]);

    const res = await app.inject({ method: "GET", url: "/api/books/catalog-search?q=Дюна" });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.books).toHaveLength(1);
    expect(res.json().data.books[0].title).toBe("Дюна");
  });

  it("GET /catalog-search — отклоняет короткий запрос", async () => {
    const res = await app.inject({ method: "GET", url: "/api/books/catalog-search?q=a" });
    expect(res.statusCode).toBe(400);
  });
});

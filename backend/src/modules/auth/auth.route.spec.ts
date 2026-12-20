// backend/src/modules/auth/auth.route.spec.ts
// CSRF defense-in-depth на /api/auth/refresh:
//   - запрос с чужого Origin/Referer → 403, refresh не выполняется,
//   - запрос со своего Origin (config.CLIENT_URL) + валидная cookie → 200,
//   - запрос без Origin/Referer (curl, prerender, server-to-server) → пропускается,
//   - без cookie → штатный 401.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import Fastify from "fastify";
import cookie from "@fastify/cookie";

const mocks = vi.hoisted(() => ({
  config: {
    NODE_ENV: "test",
    JWT_SECRET: "test-secret",
    CLIENT_URL: "https://bookstrata.ru",
    RATE_LIMIT_REGISTER_MAX: 300,
    RATE_LIMIT_LOGIN_MAX: 20,
    RATE_LIMIT_REFRESH_MAX: 60,
  },
  authService: {
    register: vi.fn(),
    login: vi.fn(),
  },
  tokenService: {
    validateToken: vi.fn(),
    validateRefreshToken: vi.fn(),
    generateTokenPair: vi.fn(),
    logout: vi.fn(),
  },
  passwordResetService: {
    requestPasswordReset: vi.fn(),
    confirmPasswordReset: vi.fn(),
  },
  oauthService: {
    oauthVk: vi.fn(),
    oauthGoogle: vi.fn(),
  },
  authMiddleware: vi.fn(),
  prisma: {},
}));

vi.mock("../../lib/prisma.js", () => ({ prisma: mocks.prisma }));
vi.mock("../../config/env.js", () => ({ config: mocks.config }));
vi.mock("./auth.service.js", () => mocks.authService);
vi.mock("./token.service.js", () => mocks.tokenService);
vi.mock("./password-reset.service.js", () => mocks.passwordResetService);
vi.mock("./oauth.service.js", () => mocks.oauthService);
vi.mock("./auth.middleware.js", () => ({ authMiddleware: mocks.authMiddleware }));

import { authRoutes } from "./auth.route.js";

describe("POST /api/auth/refresh — Origin/Referer check (CSRF defense-in-depth)", () => {
  let app: ReturnType<typeof Fastify>;

  async function createApp() {
    const instance = Fastify({ logger: false });
    await instance.register(cookie, { secret: "test-secret" });
    await instance.register(authRoutes, { prefix: "/api/auth" });
    await instance.ready();
    return instance;
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    mocks.tokenService.validateRefreshToken.mockResolvedValue({
      userId: 1,
      username: "testuser",
      role: "user",
    });
    mocks.tokenService.generateTokenPair.mockResolvedValue({
      accessToken: "new-access-token",
      refreshToken: "new-refresh-token",
    });
    app = await createApp();
  });

  afterEach(async () => {
    await app.close();
    vi.resetAllMocks();
  });

  it("чужой Origin → 403, refresh-токен не валидируется", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      headers: { origin: "https://evil.example.com" },
    });

    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe("forbidden");
    expect(mocks.tokenService.validateRefreshToken).not.toHaveBeenCalled();
  });

  it("чужой Referer → 403, refresh-токен не валидируется", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      headers: { referer: "https://evil.example.com/hack-page" },
    });

    expect(res.statusCode).toBe(403);
    expect(mocks.tokenService.validateRefreshToken).not.toHaveBeenCalled();
  });

  it("чужой Origin срабатывает даже при наличии валидной cookie", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      headers: { origin: "https://evil.example.com", cookie: "refreshToken=valid-token" },
    });

    expect(res.statusCode).toBe(403);
    expect(mocks.tokenService.validateRefreshToken).not.toHaveBeenCalled();
  });

  it("свой Origin + валидная cookie → 200 с новым accessToken", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      headers: { origin: "https://bookstrata.ru", cookie: "refreshToken=valid-token" },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().data.accessToken).toBe("new-access-token");
    expect(mocks.tokenService.validateRefreshToken).toHaveBeenCalledWith("valid-token");
    expect(mocks.tokenService.generateTokenPair).toHaveBeenCalledWith({
      userId: 1,
      username: "testuser",
      role: "user",
    });
  });

  it("свой Origin с траiling slash (нормализация через new URL) → 200", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      headers: { origin: "https://bookstrata.ru/", cookie: "refreshToken=valid-token" },
    });

    expect(res.statusCode).toBe(200);
  });

  it("без Origin и Referer (server-to-server, prerender) → запрос пропускается", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      headers: { cookie: "refreshToken=valid-token" },
    });

    expect(res.statusCode).toBe(200);
    expect(mocks.tokenService.validateRefreshToken).toHaveBeenCalledWith("valid-token");
  });

  it("свой Origin без cookie → штатный 401 (токен не найден)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      headers: { origin: "https://bookstrata.ru" },
    });

    expect(res.statusCode).toBe(401);
  });
});

// Регрессия 11.10.2026: response-схема register[201] объявляла поля accessToken/userId/username
// на верхнем уровне, а реальный ответ оборачивается в { data: ... } (createSuccessResponse).
// Fastify сериализовал ответ по схеме и вырезал всё → фронт получал {} (nginx: 201, body=2 байта),
// accessToken терялся, и пользователь после регистрации отскакивал на /auth.
describe("Response envelope — схемы сериализации не теряют данные", () => {
  let app: ReturnType<typeof Fastify>;

  async function createApp() {
    const instance = Fastify({ logger: false });
    await instance.register(cookie, { secret: "test-secret" });
    await instance.register(authRoutes, { prefix: "/api/auth" });
    await instance.ready();
    return instance;
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    app = await createApp();
  });

  afterEach(async () => {
    await app.close();
    vi.resetAllMocks();
  });

  it("POST /register — 201 отдаёт data.accessToken/data.userId/data.username, а не пустой объект", async () => {
    mocks.authService.register.mockResolvedValue({
      userId: 58,
      username: "vlp",
      accessToken: "access-token-abc",
      refreshToken: "refresh-token-abc",
    });

    const res = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        username: "vlp",
        email: "vlp@studioroom.ru",
        password: "password123",
        acceptedTerms: true,
      },
    });

    expect(res.statusCode).toBe(201);
    expect(res.json().data).toBeDefined();
    expect(res.json().data.accessToken).toBe("access-token-abc");
    expect(res.json().data.userId).toBe(58);
    expect(res.json().data.username).toBe("vlp");
  });

  it("auth failure logs exclude submitted email and username", async () => {
    const warn = vi.spyOn(app.log, "warn");
    const submittedEmail = "private-user@example.test";
    const submittedUsername = "private_username";

    mocks.authService.register.mockRejectedValue(new Error("Пользователь уже зарегистрирован"));
    await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        username: submittedUsername,
        email: submittedEmail,
        password: "password123",
        acceptedTerms: true,
      },
    });

    mocks.authService.login.mockRejectedValue(new Error("Неверное имя пользователя или пароль"));
    await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: submittedUsername, password: "password123" },
    });

    expect(warn).toHaveBeenCalledTimes(2);
    const serializedLogs = JSON.stringify(warn.mock.calls);
    expect(serializedLogs).not.toContain(submittedEmail);
    expect(serializedLogs).not.toContain(submittedUsername);
    expect(serializedLogs).toContain("registration_conflict");
    expect(serializedLogs).toContain("login_failed");
  });

  it("POST /validate — 200 отдаёт data.valid/data.userId/data.username, а не пустой объект", async () => {
    mocks.tokenService.validateToken.mockReturnValue({
      userId: 58,
      username: "vlp",
      role: "user",
    });

    const res = await app.inject({
      method: "POST",
      url: "/api/auth/validate",
      payload: { token: "header.payload.signature" },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().data).toBeDefined();
    expect(res.json().data.valid).toBe(true);
    expect(res.json().data.userId).toBe(58);
    expect(res.json().data.username).toBe("vlp");
  });
});

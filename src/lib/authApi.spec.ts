import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("./config", () => ({ API_BASE_URL: "http://api.test" }));
vi.mock("./analyticsIdentity", () => ({
  getAnonymousId: () => "anon-front-1",
}));
vi.mock("./logger", () => ({
  createLogger: () => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  }),
}));

import { apiRegister, apiLogin } from "./authApi";

describe("authApi: связка anonymousId", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: { accessToken: "a", refreshToken: "r", userId: 1, username: "u" },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  function bodyOfCall(index: number): Record<string, unknown> {
    const call = fetchMock.mock.calls[index]!;
    return JSON.parse((call[1] as { body: string }).body);
  }

  it("apiRegister отправляет anonymousId гостя в теле запроса", async () => {
    await apiRegister({
      username: "newuser",
      email: "new@example.com",
      password: "password123",
      acceptedTerms: true,
    });

    expect(bodyOfCall(0).anonymousId).toBe("anon-front-1");
  });

  it("apiLogin отправляет anonymousId гостя в теле запроса", async () => {
    await apiLogin({ username: "existinguser", password: "password123" });

    expect(bodyOfCall(0).anonymousId).toBe("anon-front-1");
  });
});

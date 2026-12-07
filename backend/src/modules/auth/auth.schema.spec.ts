import { describe, it, expect } from "vitest";
import { loginBodySchema, registerBodySchema } from "./auth.schema.js";

describe("loginBodySchema", () => {
  it("принимает email длиной больше 30 символов в поле username (вход по email)", () => {
    const email = `${"a".repeat(40)}@example.com`;

    expect(() =>
      loginBodySchema.parse({ username: email, password: "password123" }),
    ).not.toThrow();
  });

  it("отклоняет пустой username", () => {
    expect(() =>
      loginBodySchema.parse({ username: "", password: "password123" }),
    ).toThrow();
  });

  it("отклоняет username длиннее 255 символов", () => {
    expect(() =>
      loginBodySchema.parse({ username: "a".repeat(256), password: "password123" }),
    ).toThrow();
  });

  it("сохраняет anonymousId в результате парсинга для связки в аналитике", () => {
    const parsed = loginBodySchema.parse({
      username: "existinguser",
      password: "password123",
      anonymousId: "anon-guest-2",
    });
    expect(parsed.anonymousId).toBe("anon-guest-2");
  });
});

describe("registerBodySchema", () => {
  it("принимает пароль из 6 символов", () => {
    expect(() =>
      registerBodySchema.parse({
        username: "validuser",
        email: "valid@example.com",
        password: "123456",
        acceptedTerms: true,
      }),
    ).not.toThrow();
  });

  it("отклоняет пароль короче 6 символов", () => {
    expect(() =>
      registerBodySchema.parse({
        username: "validuser",
        email: "valid@example.com",
        password: "12345",
        acceptedTerms: true,
      }),
    ).toThrow("минимум 6 символов");
  });

  it("сохраняет anonymousId в результате парсинга для связки в аналитике", () => {
    const parsed = registerBodySchema.parse({
      username: "validuser",
      email: "valid@example.com",
      password: "123456",
      acceptedTerms: true,
      anonymousId: "anon-guest-1",
    });
    expect(parsed.anonymousId).toBe("anon-guest-1");
  });

  it("отклоняет anonymousId длиннее 128 символов", () => {
    expect(() =>
      registerBodySchema.parse({
        username: "validuser",
        email: "valid@example.com",
        password: "123456",
        acceptedTerms: true,
        anonymousId: "a".repeat(129),
      }),
    ).toThrow();
  });
});

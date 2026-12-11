import type { FastifyRequest } from "fastify";
import { createHash, timingSafeEqual } from "node:crypto";
import { config } from "../config/env.js";

/** Constant-time сравнение секретов (хеши выравнивают длины для timingSafeEqual) */
function secretsEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/**
 * Проверяет, является ли запрос внутренним запросом от пререндера.
 * Пререндер передаёт специальный секрет в заголовке x-prerender-secret,
 * чтобы обходить глобальный rate-limit при генерации статических страниц.
 */
export function isPrerenderRequest(req: FastifyRequest): boolean {
  const secret = req.headers["x-prerender-secret"];
  const expected = config.PRERENDER_SECRET;
  if (!expected || typeof secret !== "string") return false;
  return secretsEqual(secret, expected);
}

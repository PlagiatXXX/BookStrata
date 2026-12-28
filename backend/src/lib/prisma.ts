import { PrismaClient } from "@prisma/client";
import { config } from "../config/env.js";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const DEFAULT_SLOW_QUERY_THRESHOLD_MS = 500;
const IGNORED_DEV_QUERIES = new Set([
  "BEGIN",
  "COMMIT",
  "ROLLBACK",
  "DEALLOCATE ALL",
  "SELECT 1",
]);

function getSlowQueryThresholdMs(): number {
  const rawValue = config.PRISMA_SLOW_QUERY_THRESHOLD_MS;

  if (rawValue === undefined || rawValue < 0) {
    return DEFAULT_SLOW_QUERY_THRESHOLD_MS;
  }

  return rawValue;
}

function shouldLogSlowQuery(query: string, duration: number): boolean {
  if (duration < getSlowQueryThresholdMs()) {
    return false;
  }

  const normalizedQuery = query.trim().toUpperCase();
  return !IGNORED_DEV_QUERIES.has(normalizedQuery);
}

/**
 * Health check — проверяет доступность БД.
 * Возвращает true, если БД доступна, иначе false.
 */
export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

/**
 * Ждёт доступности БД с таймаутом (для старта сервера).
 * @param maxWaitMs — максимальное время ожидания (мс)
 * @returns true, если БД доступна
 */
export async function waitForDatabase(maxWaitMs = 30000): Promise<boolean> {
  const startTime = Date.now();
  const checkInterval = 2000;

  while (Date.now() - startTime < maxWaitMs) {
    const isConnected = await checkDatabaseConnection();
    if (isConnected) {
      console.log("[Prisma] Соединение с БД установлено");
      return true;
    }
    console.log(
      `[Prisma] БД недоступна. Повторная попытка через ${checkInterval}мс...`,
    );
    await new Promise((resolve) => setTimeout(resolve, checkInterval));
  }

  console.error(`[Prisma] Не удалось подключиться к БД за ${maxWaitMs}мс`);
  return false;
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log:
      config.NODE_ENV === "development"
        ? [
            { emit: "event", level: "query" },
            { emit: "stdout", level: "error" },
            { emit: "stdout", level: "warn" },
          ]
        : [{ emit: "stdout", level: "error" }],
  });
// Логирование медленных запросов в dev (>100мс)
if (config.NODE_ENV === "development") {
  // @ts-expect-error — типы Prisma для $on('query') требуют generic-конфига логов
  prisma.$on("query", (e: { duration: number; query: string }) => {
    if (shouldLogSlowQuery(e.query, e.duration)) {
      console.warn(
        `🐌 SLOW QUERY (${e.duration}ms): ${e.query.substring(0, 200)}`,
      );
    }
  });
}
if (config.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export default prisma;

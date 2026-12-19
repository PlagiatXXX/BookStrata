/**
 * Замер listPublicSeries / listSeries на bench-данных тестовой БД.
 * 2 прогревочных + 10 измеряемых запусков; median/p95 полного времени функции.
 * Только чтение. Гард: имя БД должно содержать test/bench.
 */
import { listPublicSeries, listSeries } from "../src/modules/series/series.service.js";
import { prisma } from "../src/lib/prisma.js";

function assertTestDb() {
  let parsed: URL;
  try {
    parsed = new URL(process.env.DATABASE_URL ?? "");
  } catch {
    throw new Error("bench-series-catalog: DATABASE_URL отсутствует или имеет неверный формат.");
  }

  const pathSegments = parsed.pathname.split("/").filter(Boolean);
  const dbName = decodeURIComponent(pathSegments[pathSegments.length - 1] ?? "");
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!/(test|bench)/i.test(dbName)) {
    throw new Error(`bench-series-catalog: отказ — имя БД "${dbName}" не содержит test/bench.`);
  }
  if (!["localhost", "127.0.0.1", "::1"].includes(hostname)) {
    throw new Error("bench-series-catalog: отказ — разрешён только локальный PostgreSQL host.");
  }
}

const pct = (sorted: number[], p: number) =>
  sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]!;

async function measure<T>(label: string, fn: () => Promise<T>) {
  await fn(); await fn(); // прогрев (JIT, пул соединений, кэш страниц)
  const runs: number[] = [];
  let sample: T | undefined;
  for (let i = 0; i < 10; i++) {
    const t0 = performance.now();
    sample = await fn();
    runs.push(performance.now() - t0);
  }
  const sorted = [...runs].sort((a, b) => a - b);
  const items = (sample as { items?: unknown[] })?.items;
  console.log(JSON.stringify({
    label,
    itemsOnPage: Array.isArray(items) ? items.length : null,
    medianMs: +pct(sorted, 50).toFixed(2),
    p95Ms: +pct(sorted, 95).toFixed(2),
    minMs: +sorted[0]!.toFixed(2),
    maxMs: +sorted[sorted.length - 1]!.toFixed(2),
    runsMs: runs.map((r) => +r.toFixed(2)),
  }));
}

async function main() {
  assertTestDb();
  await measure("listPublicSeries default(page1,limit48)", () =>
    listPublicSeries({ page: 1, limit: 48 }));
  await measure("listPublicSeries genre=Фэнтези(page1,limit48)", () =>
    listPublicSeries({ page: 1, limit: 48, genre: "Фэнтези" }));
  await measure("listSeries _count(page1,limit48)", () =>
    listSeries({ page: 1, limit: 48 }));
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());

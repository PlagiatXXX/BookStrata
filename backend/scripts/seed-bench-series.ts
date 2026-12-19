/**
 * Синтетические данные для benchmark запросов циклов (Series):
 *  - getSeriesBySlug: книги цикла (published, userId=null, mergedIntoId=null)
 *    ORDER BY seriesOrder ASC NULLS LAST, publishedYear ASC NULLS LAST, id ASC
 *  - listPublicSeries: все циклы с published-книгами (пагинация в приложении)
 *  - listSeries: _count.books
 *
 * Идемпотентно: удаляет только свои записи (slug LIKE 'bench-%').
 * Гард: отказывается работать с БД, чьё имя не содержит test/bench.
 *
 * Запуск (тестовая БД, порт 5433):
 *   DATABASE_URL=...bookstrata_test npx tsx scripts/seed-bench-series.ts [--scale=1|10|20] [--clean]
 *   npx tsx scripts/seed-bench-series.ts --clean   — только удалить bench-данные
 *
 * --scale умножает все объёмы с сохранением распределения baseline:
 * 1 ≈ 305 циклов/5.7 тыс. книг, 10 ≈ 3050/56 тыс., 20 ≈ 6100/113 тыс.
 */
import { PrismaClient, type BookCatalogStatus } from "@prisma/client";

const prisma = new PrismaClient();
const PREFIX = "bench-";
const cleanOnly = process.argv.includes("--clean");
const scaleArg = process.argv.find((a) => a.startsWith("--scale="));
const SCALE = scaleArg ? Number(scaleArg.split("=")[1]) : 1;
if (![1, 10, 20].includes(SCALE)) {
  throw new Error(`seed-bench-series: --scale должен быть одним из 1, 10, 20 (получено: ${scaleArg ?? ""})`);
}

// Детерминированный ГПСЧ — повторный запуск даёт те же данные
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261219);
const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)]!;

const GENRES = ["Фэнтези", "Фантастика", "Детектив", "Роман", "Триллер", "Приключения"];
const AUTHORS = ["Bench Автор А", "Bench Автор Б", "Bench Автор В", "Bench Автор Г"];
const ROLES = ["main", "main", "main", "sequel", "prequel", "spin_off", "side_story", "standalone"] as const;

function assertTestDb() {
  let parsed: URL;
  try {
    parsed = new URL(process.env.DATABASE_URL ?? "");
  } catch {
    throw new Error("seed-bench-series: DATABASE_URL отсутствует или имеет неверный формат.");
  }

  const pathSegments = parsed.pathname.split("/").filter(Boolean);
  const dbName = decodeURIComponent(pathSegments[pathSegments.length - 1] ?? "");
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!/(test|bench)/i.test(dbName)) {
    throw new Error(`seed-bench-series: отказ — имя БД "${dbName}" не содержит test/bench. Данные только для тестовой БД.`);
  }
  if (!["localhost", "127.0.0.1", "::1"].includes(hostname)) {
    throw new Error("seed-bench-series: отказ — разрешён только локальный PostgreSQL host.");
  }
}

async function cleanBenchData() {
  const books = await prisma.book.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  const series = await prisma.series.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  console.log(`clean: удалено книг=${books.count} циклов=${series.count}`);
}

interface BookRow {
  title: string; author: string; seriesId: number; seriesOrder: number | null;
  coverImageUrl: string; description: string | null; genre: string; tags: string[];
  slug: string; status: BookCatalogStatus; publishedAt: Date | null;
  publishedYear: number | null; pageCount: number; ageRating: string;
  rating: number | null; seriesRole: (typeof ROLES)[number]; mergedIntoId: number | null;
}

async function main() {
  assertTestDb();
  await cleanBenchData();
  if (cleanOnly) return;

  // --- Циклы: распределение размеров ближе к реальному каталогу ---
  // 240 обычных (2–12 книг), 50 крупных (20–60), 10 гигантских (100–150), 5 пустых/тонких
  const sizePlan: number[] = [
    ...Array.from({ length: 240 * SCALE }, () => int(2, 12)),
    ...Array.from({ length: 50 * SCALE }, () => int(20, 60)),
    ...Array.from({ length: 10 * SCALE }, () => int(100, 150)),
    ...Array.from({ length: SCALE }, () => [0, 1, 1, 2, 2]).flat(),
  ];
  const seriesCount = sizePlan.length;

  const seriesRows = sizePlan.map((_, i) => ({
    name: `Bench Цикл ${i + 1}`,
    slug: `${PREFIX}series-${i + 1}`,
    description: `Синтетический цикл №${i + 1} для benchmark`,
  }));

  // Вставляем циклами по 100, затем одним запросом читаем id по slug
  for (let i = 0; i < seriesRows.length; i += 100) {
    await prisma.series.createMany({ data: seriesRows.slice(i, i + 100) });
  }
  const allSeries = await prisma.series.findMany({
    where: { slug: { startsWith: PREFIX } },
    select: { id: true, slug: true },
  });
  const seriesIds: number[] = [];
  for (const row of seriesRows) {
    const found = allSeries.find((s) => s.slug === row.slug);
    if (!found) throw new Error(`Не найден созданный цикл ${row.slug}`);
    seriesIds.push(found.id);
  }

  // --- Книги ---
  const books: BookRow[] = [];

  sizePlan.forEach((publishedCount, sIdx) => {
    const seriesId = seriesIds[sIdx]!;
    const genre = pick(GENRES);
    const author = pick(AUTHORS);
    const baseYear = int(1990, 2010);

    for (let k = 1; k <= publishedCount; k++) {
      books.push({
        title: `Bench Книга ${sIdx + 1}.${k}`,
        author,
        seriesId,
        seriesOrder: rand() < 0.1 ? null : (rand() < 0.1 ? k + 0.5 : k),
        coverImageUrl: "",
        description: rand() < 0.7 ? `Описание книги ${k} цикла ${sIdx + 1}.`.repeat(3) : null,
        genre,
        tags: ["bench"],
        slug: `${PREFIX}book-${sIdx + 1}-${k}`,
        status: "published",
        publishedAt: new Date(),
        publishedYear: rand() < 0.05 ? null : baseYear + k,
        pageCount: int(200, 600),
        ageRating: pick(["12+", "16+", "18+"] as const),
        rating: Math.round((6 + rand() * 4) * 10) / 10,
        seriesRole: pick(ROLES),
        mergedIntoId: null,
      });
    }
    // Шум внутри цикла: draft-книги (не должны попадать в публичные выборки)
    const drafts = int(0, 3);
    for (let d = 1; d <= drafts; d++) {
      books.push({
        title: `Bench Черновик ${sIdx + 1}.${d}`,
        author, seriesId, seriesOrder: null, coverImageUrl: "",
        description: null, genre, tags: ["bench"],
        slug: `${PREFIX}draft-${sIdx + 1}-${d}`,
        status: "draft", publishedAt: null,
        publishedYear: null, pageCount: 300, ageRating: "16+",
        rating: null, seriesRole: "main", mergedIntoId: null,
      });
    }
  });

  // Standalone опубликованные книги без цикла (шум для seqscan/фильтров)
  const standaloneCount = 500 * SCALE;
  for (let i = 1; i <= standaloneCount; i++) {
    books.push({
      title: `Bench Standalone ${i}`,
      author: pick(AUTHORS),
      seriesId: -1, // placeholder, заменим на null ниже через отдельный payload
      seriesOrder: null, coverImageUrl: "", description: null,
      genre: pick(GENRES), tags: ["bench"],
      slug: `${PREFIX}standalone-${i}`,
      status: "published", publishedAt: new Date(),
      publishedYear: int(1995, 2024), pageCount: int(150, 700), ageRating: "12+",
      rating: Math.round((5 + rand() * 5) * 10) / 10,
      seriesRole: "standalone", mergedIntoId: null,
    });
  }
  const payload = books.map((b) => ({ ...b, seriesId: b.seriesId < 0 ? null : b.seriesId }));
  for (let i = 0; i < payload.length; i += 500) {
    await prisma.book.createMany({ data: payload.slice(i, i + 500) });
  }

  // Merged-копии: по 3 на первые SCALE циклов (доля merged сохраняется при росте объёма):
  // published, но mergedIntoId != null → вне каталога
  let mergedCreated = 0;
  for (let s = 0; s < Math.min(SCALE, seriesIds.length); s++) {
    const targets = await prisma.book.findMany({
      where: { slug: { startsWith: `${PREFIX}book-${s + 1}-` }, status: "published" },
      select: { id: true },
      take: 3,
    });
    if (targets.length === 0) continue;
    const res = await prisma.book.createMany({
      data: targets.map((t, i) => ({
        title: `Bench Merged copy ${s + 1}.${i + 1}`,
        author: AUTHORS[0], seriesId: seriesIds[s], seriesOrder: 1,
        coverImageUrl: "", description: null, genre: GENRES[0], tags: ["bench"],
        slug: `${PREFIX}merged-${s + 1}-${i + 1}`,
        status: "published" as BookCatalogStatus, publishedAt: new Date(),
        publishedYear: 2001, pageCount: 300, ageRating: "16+",
        rating: 7.5, seriesRole: "main" as const, mergedIntoId: t.id,
      })),
    });
    mergedCreated += res.count;
  }
  console.log(`merged-копий добавлено: ${mergedCreated}`);

  const [totalBooks, publishedInSeries, drafts] = await Promise.all([
    prisma.book.count({ where: { slug: { startsWith: PREFIX } } }),
    prisma.book.count({ where: { slug: { startsWith: PREFIX }, status: "published", seriesId: { not: null } } }),
    prisma.book.count({ where: { slug: { startsWith: PREFIX }, status: "draft" } }),
  ]);
  console.log(`Готово (scale=${SCALE}): циклов=${seriesCount} книг=${totalBooks} (published в циклах=${publishedInSeries}, draft=${drafts})`);
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());

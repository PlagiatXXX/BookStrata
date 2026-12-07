/**
 * Экспорт username'ов публичных полок для prerender'а.
 *
 * Генерирует src/data/user-shelf-routes.json — файл, который prerender.mjs
 * использует для списка пререндер-роутов /users/:username/shelf
 * (по образцу export-author-routes.ts). Без пререндера мессенджеры
 * и поисковики видят общий SPA-каркас без OG-тегов полки.
 *
 * Экспортируются только пользователи с публичной полкой
 * (shelf_is_public = true) и хотя бы одной книгой на полке.
 *
 * Запуск:
 *   cd backend && npx tsx scripts/export-user-shelf-routes.ts
 *
 * Когда запускать:
 *   - Перед деплоем (вызывается deploy-server.sh автоматически)
 */

import { PrismaClient } from "@prisma/client";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Путь к корню проекта (backend/ → BookStrata/)
const ROOT = (() => {
  const candidates = [
    path.resolve(__dirname, "../.."),
    "/app",
    process.cwd(),
    path.resolve(process.cwd(), ".."),
  ];
  for (const c of candidates) {
    if (fs.existsSync(path.join(c, "src", "data"))) return c;
  }
  return path.resolve(__dirname, "../..");
})();
const OUTPUT_FILE = path.resolve(ROOT, "src/data/user-shelf-routes.json");

const prisma = new PrismaClient();

interface UserShelfRoute {
  username: string;
}

async function main() {
  console.log("🔍 Подключаюсь к БД...");
  const users = await prisma.user.findMany({
    where: {
      shelfIsPublic: true,
      bookStatuses: { some: {} },
    },
    orderBy: { username: "asc" },
    select: {
      username: true,
    },
  });
  console.log(`  Найдено публичных полок с книгами: ${users.length}`);

  const routes: UserShelfRoute[] = users
    .filter((user) => !!user.username)
    .map((user) => ({ username: user.username }));

  routes.sort((a, b) => a.username.localeCompare(b.username));

  fs.writeFileSync(
    OUTPUT_FILE,
    JSON.stringify(routes, null, 2) + "\n",
    "utf-8",
  );
  console.log(`\n✅ Файл записан: ${OUTPUT_FILE}`);
  console.log(`   Полок экспортировано: ${routes.length}`);

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error("❌ Ошибка:", err);
  process.exit(1);
});

/**
 * Снимает хвостовые суффиксы «(копия)»/«(copy)» с названий существующих тир-листов.
 *
 * Запуск:
 *   npx tsx scripts/cleanup-copy-suffix.ts          # dry-run: только показывает изменения
 *   npx tsx scripts/cleanup-copy-suffix.ts --apply  # применяет изменения в БД
 *
 * slug не меняется, чтобы не ломать существующие URL.
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";

// Дублирует backend/src/modules/tier-lists/tierListSeoFilter.ts (в Docker-образе нет /app/src).
const REPEATED_COPY_SUFFIX_RE = /(?:\s*\((?:копия|copy)\))+\s*$/i;

function stripCopySuffix(title: string): string {
  const stripped = title.trim().replace(REPEATED_COPY_SUFFIX_RE, "").trim();
  return stripped.length > 0 ? stripped : title;
}

const prisma = new PrismaClient();
const apply = process.argv.includes("--apply");

async function main() {
  const candidates = await prisma.tierList.findMany({
    where: {
      OR: [
        { title: { contains: "(копия)", mode: "insensitive" } },
        { title: { contains: "(copy)", mode: "insensitive" } },
      ],
    },
    select: { id: true, title: true },
  });

  const toUpdate = candidates
    .map((tl) => ({ id: tl.id, from: tl.title, to: stripCopySuffix(tl.title) }))
    .filter((item) => item.to !== item.from);

  if (toUpdate.length === 0) {
    console.log("✅ Тиров с суффиксом «(копия)» не найдено.");
    return;
  }

  for (const item of toUpdate) {
    console.log(
      `${apply ? "✏️" : "🔍"} #${item.id}: "${item.from}" → "${item.to}"`,
    );
  }

  if (!apply) {
    console.log(
      `\nDry-run: найдено ${toUpdate.length}. Для применения запустите с --apply.`,
    );
    return;
  }

  await prisma.$transaction(
    toUpdate.map((item) =>
      prisma.tierList.update({
        where: { id: item.id },
        data: { title: item.to },
      }),
    ),
  );
  console.log(`\n✅ Обновлено названий: ${toUpdate.length}`);
}

main()
  .catch((err) => {
    console.error("❌ Ошибка очистки:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

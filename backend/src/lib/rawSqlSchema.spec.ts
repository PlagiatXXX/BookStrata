// backend/src/lib/rawSqlSchema.spec.ts
// Регрессия ревью 24.12: сырой SQL не проверяется типами Prisma, а моками
// ошибку в именах таблиц/колонок не видно. Тест читает prisma/schema.prisma
// и сверяет с ним идентификаторы из сырых запросов.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const backendRoot = join(here, "..", "..");
const schema = readFileSync(join(backendRoot, "prisma", "schema.prisma"), "utf8");

interface SchemaModel {
  table: string;
  columns: Map<string, string>; // колонка в БД → поле модели
}

/** Модели схемы: имя таблицы и её колонки (с учётом @map/@@map). */
function parseSchema(source: string): Map<string, SchemaModel> {
  const models = new Map<string, SchemaModel>();
  const blocks = source.split(/^model\s+/m).slice(1);
  for (const block of blocks) {
    const name = block.slice(0, block.indexOf(" ")).trim();
    // Тело модели — до строки, состоящей только из «}»: в дефолтах
    // встречаются фигурные скобки (meta Json? @default("{}"))
    const bodyStart = block.indexOf("{") + 1;
    const bodyEnd = block.search(/\n\}/);
    const body = block.slice(bodyStart, bodyEnd === -1 ? undefined : bodyEnd);
    const tableMap = body.match(/@@map\("([^"]+)"\)/);
    const model: SchemaModel = {
      table: tableMap ? tableMap[1] : name,
      columns: new Map(),
    };
    for (const rawLine of body.split("\n")) {
      const line = rawLine.trim();
      if (!line || line.startsWith("//") || line.startsWith("@@")) continue;
      const field = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+[A-Za-z_]/);
      if (!field) continue;
      const columnMap = line.match(/@map\("([^"]+)"\)/);
      model.columns.set(columnMap ? columnMap[1] : field[1], field[1]);
    }
    models.set(model.table, model);
  }
  return models;
}

const models = parseSchema(schema);

/** Таблицы, которые упоминает сырой SQL файла: FROM/JOIN "Имя". */
function sqlTablesOf(file: string): string[] {
  const source = readFileSync(join(backendRoot, file), "utf8");
  const found = new Set<string>();
  const pattern = /\b(?:FROM|JOIN|INTO|UPDATE)\s+"([A-Za-z_][A-Za-z0-9_]*)"/g;
  let match = pattern.exec(source);
  while (match !== null) {
    found.add(match[1]);
    match = pattern.exec(source);
  }
  return [...found];
}

describe("сырой SQL сверяется со схемой Prisma", () => {
  const sqlFiles = [
    "src/modules/analytics/analytics.queries.ts",
    "src/modules/books/bookPage.service.ts",
    "src/modules/admin-books/admin-books.service.ts",
  ];

  it.each(sqlFiles)("%s ссылается только на существующие таблицы", (file) => {
    for (const table of sqlTablesOf(file)) {
      expect(models.has(table), `неизвестная таблица "${table}"`).toBe(true);
    }
  });

  it("тир-листы в SQL страницы книги сортируются по реальной колонке updated_at", () => {
    const source = readFileSync(
      join(backendRoot, "src/modules/books/bookPage.service.ts"),
      "utf8",
    );
    const tierList = models.get("tier_lists");
    expect(tierList).toBeDefined();
    // Prisma-поле updatedAt лежит в колонке updated_at (@map)
    expect(tierList!.columns.has("updated_at")).toBe(true);
    expect(source).toContain("tl.updated_at");
    expect(source).not.toContain('tl."updatedAt"');
  });

  it("разбор книги в аналитике джойнит таблицу \"Book\"", () => {
    const source = readFileSync(
      join(backendRoot, "src/modules/analytics/analytics.queries.ts"),
      "utf8",
    );
    const book = models.get("Book");
    expect(book).toBeDefined();
    expect([...book!.columns.keys()]).toEqual(
      expect.arrayContaining(["id", "slug", "title"]),
    );
    expect(source).toContain('LEFT JOIN "Book" b');
    expect(source).not.toContain('"books"');
  });
});

import type { EditorialPayload } from "@/lib/adminBooksApi";
import type { ReviewRow } from "./review";
import { characterField, reviewEntities } from "./reviewFields";

export const filters = { all: "Все", open: "Нерассмотренные", deferred: "Отложенные", done: "Рассмотренные" };
export type ReviewFilter = keyof typeof filters;

export function decisionState(row: ReviewRow) {
  return !row.decision ? "open" : row.decision.action === "deferred" ? "deferred" : "done";
}

interface Group { key: string; name?: string; rows: ReviewRow[] }

// Выборочный отчёт может уточнить только описание, оставив связи в прежнем снимке.
// Одного ключа недостаточно: после замены списка им мог воспользоваться другой герой.
function identity(hero?: { key?: string; name?: string }) {
  return hero?.key && hero.name ? JSON.stringify([hero.key, hero.name]) : undefined;
}

// Группировка только для чтения. Не объединяем решения и не связываем весь граф персонажей.
export function issueGroups(rows: ReviewRow[], data: EditorialPayload): Group[] {
  if (rows[0]?.section !== "characters") return [{ key: "section", rows }];
  const fields = rows.map(row => characterField(row.path, reviewEntities(data, row.revision)));
  const priorities = new Map<string, number>();
  for (const [i, field] of fields.entries()) {
    const key = identity(field?.hero);
    if (!key || field?.destination) continue;
    const weight = rows[i].path.endsWith(".description") ? 2 : 1;
    priorities.set(key, Math.max(priorities.get(key) ?? 0, weight));
  }

  const groups = new Map<string, Group>();
  for (const [i, row] of rows.entries()) {
    const field = fields[i];
    const from = identity(field?.hero);
    const to = identity(field?.target);
    let name = field?.name;
    let key = from ?? row.key;
    if (from && to) {
      const source = priorities.get(from) ?? 0;
      const target = priorities.get(to) ?? 0;
      if (target > source) {
        key = to;
        name = field?.destination;
      } else if (target === source) {
        key = `pair:${JSON.stringify([from, to].sort())}`;
        name = `${name} ↔ ${field?.destination}`;
      }
    }
    if (!groups.has(key)) groups.set(key, { key, name, rows: [] });
    groups.get(key)!.rows.push(row);
  }
  return [...groups.values()];
}

// backend/src/modules/books/candidateScan.ts
// Постраничный обход кандидатов для §7–§8.
//
// Причина: если отрезать выборку одним `take`, порядок книг в базе решает,
// кого вообще увидят алгоритмы. Продолжение цикла или самая близкая по тегам
// книга может оказаться за границей выборки и выпасть из расчёта (ревью
// 25.12, замечания №19 и №22). Поэтому кандидатов читаем порциями по id,
// считаем релевантность и только потом ограничиваем результат.
export const CANDIDATE_CHUNK = 200;
export const CANDIDATE_MAX = 2000;

interface ScanArgs {
  take: number;
  orderBy: { id: "asc" };
  cursor?: { id: number };
  skip?: number;
}

/**
 * Читает кандидатов порциями по возрастанию id, пока не кончатся или пока
 * не достигнут потолок `max`. Потолок защищает от гигантских жанровых
 * выборок — при его достижении порядок всё равно детерминирован.
 */
export async function scanCandidates<T extends { id: number }>(
  load: (args: ScanArgs) => Promise<T[]>,
  options: { chunk?: number; max?: number } = {},
): Promise<{ rows: T[]; truncated: boolean }> {
  const chunk = options.chunk ?? CANDIDATE_CHUNK;
  const max = options.max ?? CANDIDATE_MAX;
  const rows: T[] = [];
  let cursor: number | undefined;

  while (rows.length < max) {
    const batch = await load(
      cursor === undefined
        ? { take: chunk, orderBy: { id: "asc" } }
        : { take: chunk, skip: 1, cursor: { id: cursor }, orderBy: { id: "asc" } },
    );
    rows.push(...batch);
    const last = batch[batch.length - 1];
    if (!last || batch.length < chunk) {
      return { rows, truncated: false };
    }
    cursor = last.id;
  }

  return { rows: rows.slice(0, max), truncated: true };
}

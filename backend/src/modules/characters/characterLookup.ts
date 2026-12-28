import { Prisma } from '@prisma/client';
import { characterName } from '../../shared/editorial/characterMatch.js';

/** Сначала точное сравнение, потом сортировка и лимит. Prisma 4 не поддерживает
 * регистронезависимый hasSome по массиву псевдонимов. Для публикации ищем весь том сразу. */
export async function exactCharacterIds(tx: Pick<Prisma.TransactionClient, '$queryRaw'>, names: string[]) {
  const normalized = [...new Set(names.map(characterName).filter(Boolean))];
  if (!normalized.length) return [];
  const values = Prisma.join(normalized);
  const rows = await tx.$queryRaw<{ id: number }[]>`
    SELECT c.id FROM characters c
    WHERE lower(btrim(regexp_replace(c.name, '[[:space:]]+', ' ', 'g'))) IN (${values})
       OR EXISTS (SELECT 1 FROM unnest(c.aliases) AS a(name)
                  WHERE lower(btrim(regexp_replace(a.name, '[[:space:]]+', ' ', 'g'))) IN (${values}))`;
  return rows.map(row => row.id);
}

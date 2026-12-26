// src/pages/AdminAnalyticsPage/components/usefulnessFormat.ts
// Подписи полезности страниц (§9.5): «80% (8 из 10)» — доля «Да» вместе с
// числами; при отсутствии пар «Да»/«Нет» показателя нет.

export const QUESTION_TITLES: Record<string, string> = {
  facts_value: "Узнали что-то новое о книге?",
  guide_value: "Помогли определиться с книгой?",
};

/** «80% (8 из 10)» или null, если «Да» и «Нет» не было */
export function formatUsefulness(row: {
  yes: number;
  no: number;
  usefulness: number | null;
}): string | null {
  if (row.usefulness === null) return null;
  const base = row.yes + row.no;
  return `${Math.round(row.usefulness * 100)}% (${row.yes} из ${base})`;
}

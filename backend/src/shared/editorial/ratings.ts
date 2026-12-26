import type { EditorialPayload } from '../../modules/admin-books/editorialDraft.schema.js';

/** Решение по оценке действительно только для этих чисел и этого источника. */
export function ratingIdentity(data: EditorialPayload, index: number) {
  const rating = data.book.ratings?.[index];
  if (!rating) return '';
  const { site, score, scale, count, date, method, ref } = rating;
  const source = data.sources?.find(s => ref && s.id === ref && (s.step ?? 'passport') === 'passport');
  return JSON.stringify([site, score, scale, count, date, method, ref, source?.url, source?.status]);
}

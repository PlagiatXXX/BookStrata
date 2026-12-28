import type { EditorialPayload } from '@/lib/adminBooksApi';
import { locate, reviewSections } from '../../../../shared/editorial/validate';
import { equal, fieldAt } from './compare';
import { intersects, type reviewOverview, type ReviewRow } from './review';
import { reviewLabel } from './reviewFields';
import { buildReviewSnapshot } from './reviewSnapshot';

type Overview = ReturnType<typeof reviewOverview>;
type Card = ReturnType<typeof buildReviewSnapshot>['card'];

function matchesDecision(path: string, rows: ReviewRow[], data: EditorialPayload, current: Card) {
  const first = rows[0];
  if (!first || rows.some(row => row.revision !== first.revision)) return false;
  const index = reviewSections.indexOf(first.section);
  const original = data.reviews?.find(r => r.snapshot.revision === first.revision)?.snapshot.card[index];
  if (!original) return false;
  // Изменения №7 группируют, например, весь цикл или ось ДНК. Учитываем и правки соседних полей.
  const expected = structuredClone(original);
  for (const row of rows) {
    const target = locate(expected, row.section, row.path);
    const applied = row.decision?.action === 'edited' ? row.decision.applied : row.proposed;
    if (!target || applied === undefined) return false;
    target.parent[target.key] = applied;
  }
  return equal(fieldAt(expected, path), fieldAt(current[index], path));
}

export function publicationChanges(data: EditorialPayload, view: Overview) {
  const current = buildReviewSnapshot(Number(view.last?.snapshot.id), data, [], 'preview').card;
  const entities = { ...data, book: { ...data.book, ratings: data.book.ratings?.filter(r => r.ref || r.date || r.method) } };
  return view.changes.paths.map(path => {
    const rows = [...view.issues, ...view.correctedFacts].filter(row => intersects(path, row.path)
      && (row.decision?.action === 'accepted' || row.decision?.action === 'edited'));
    const origin = !matchesDecision(path, rows, data, current) ? 'Изменено после проверки'
      : rows.some(row => row.decision?.action === 'edited') ? 'Исправлено редактором' : 'Исправлено по результатам проверки';
    const label = path === 'book.service.representation' ? 'Служебная проверка репрезентации'
      : `${path.startsWith('dna.') ? 'Книжный ДНК · ' : ''}${reviewLabel(path, entities)}`;
    return { path, label, origin };
  });
}

export function publicationText(text: string, data: EditorialPayload) {
  return text.replace(/\b(?:card\[\d+\]\.)?((?:book|guide|dna|contextChain|insights|characters)(?:\.\w+|\[\d+\])+)/g,
    (_, path: string) => reviewLabel(path, data));
}

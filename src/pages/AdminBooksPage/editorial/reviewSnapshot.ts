import { buildReviewSnapshot, type ReviewRecord } from '../../../../backend/src/shared/editorial/reviewSnapshot';
import type { EditorialPayload } from '@/lib/adminBooksApi';
import { validateInput } from '../../../../shared/editorial/validate';
import { explainError } from './repairPrompt';
import instructions from './reviewPrompt.txt?raw';
export * from '../../../../backend/src/shared/editorial/reviewSnapshot';

export function reviewPrompt(snapshot: ReviewRecord['snapshot']) {
  return `${instructions.trimEnd()}\n${JSON.stringify(snapshot)}`;
}

export function prepareReview(bookId: number, data: EditorialPayload, paths: string[]) {
  const snapshot = buildReviewSnapshot(bookId, data, paths);
  const invalid = validateInput(7, snapshot);
  if (invalid.length) return { error: invalid.slice(0, 8).map(item => item.path === 'coverPage'
    ? 'В паспорте укажите ссылку на страницу издания с обложкой.'
    : `${item.path.replace(/^card\[\d+\]\./, '')}: ${explainError(item.message)}`).join('\n') };
  const next: EditorialPayload = { ...data, reviews: [...data.reviews ?? [], { snapshot }], progress: { ...data.progress, review: 'in_progress' } };
  return { next, snapshot };
}

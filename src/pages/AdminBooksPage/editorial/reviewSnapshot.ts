import { buildReviewSnapshot, type ReviewRecord } from '../../../../backend/src/shared/editorial/reviewSnapshot';
import type { EditorialPayload } from '@/lib/adminBooksApi';
import { validateInput } from '../../../../shared/editorial/validate';
import { roleHint } from '../../../../backend/src/shared/editorial/characterRules';
import { explainError } from './repairPrompt';
import instructions from './reviewPrompt.txt?raw';
export * from '../../../../backend/src/shared/editorial/reviewSnapshot';

export function reviewPrompt(snapshot: ReviewRecord['snapshot']) {
  return `${instructions.trimEnd()}\n${JSON.stringify(snapshot)}`;
}

export function prepareReview(bookId: number, data: EditorialPayload, paths: string[]) {
  const snapshot = buildReviewSnapshot(bookId, data, paths);
  const invalid = validateInput(7, snapshot);
  if (invalid.length) return { error: invalid.slice(0, 8).map(item => {
    if (item.path === 'coverPage') return 'В паспорте укажите ссылку на страницу издания с обложкой.';
    const path = item.path.replace(/^card\[\d+\]\./, '');
    const role = /^characters\[(\d+)\]\.role$/.exec(path);
    if (role) return roleHint(data.characters?.[Number(role[1])]?.name, Number(role[1]));
    return `${path}: ${explainError(item.message)}`;
  }).join('\n') };
  const next: EditorialPayload = { ...data, reviews: [...data.reviews ?? [], { snapshot }], progress: { ...data.progress, review: 'in_progress' } };
  return { next, snapshot };
}

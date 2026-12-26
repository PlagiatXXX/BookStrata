import type { ReviewRecord } from '../../../../backend/src/shared/editorial/reviewSnapshot';
import instructions from './reviewPrompt.txt?raw';
export * from '../../../../backend/src/shared/editorial/reviewSnapshot';

export function reviewPrompt(snapshot: ReviewRecord['snapshot']) {
  return `${instructions.trimEnd()}\n${JSON.stringify(snapshot)}`;
}

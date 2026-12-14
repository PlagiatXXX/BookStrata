import { createHash } from 'node:crypto';

export type Decision = { key: string; choice: 'merge' | 'separate' | 'left' | 'right' };
type Conflict = {
  kind: 'identity' | 'cover' | 'tier';
  left: string;
  right: string;
  title: string;
  author?: string | null;
  year?: number | null;
  covers?: string[];
};

export class SaveConflict extends Error {
  constructor(readonly conflict: Conflict & { key: string }) {
    super('Нужно уточнить размещение книги');
  }
}

// Исключение откатывает транзакцию до того, как интерфейс запросит решение.
export function decide(decisions: Decision[] | undefined, conflict: Conflict) {
  const key = createHash('sha256').update(JSON.stringify(conflict)).digest('hex');
  const choice = decisions?.find(d => d.key === key)?.choice;
  if (conflict.kind === 'identity' && (choice === 'merge' || choice === 'separate')) return choice;
  if (conflict.kind === 'cover' && (choice === 'left' || choice === 'right')) return choice;
  throw new SaveConflict({ ...conflict, key });
}

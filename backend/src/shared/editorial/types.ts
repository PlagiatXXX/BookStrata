export const steps = ['passport', 'guide', 'dna', 'chain', 'insights', 'characters', 'review'] as const;
export const sections = ['book', 'guide', 'dna', 'contextChain', 'insights', 'characters'] as const;
export type Step = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Section = typeof sections[number];
export type ValidationError = { path: string; message: string };
export type Proposal = {
  path: string;
  state: 'none' | 'invalid' | 'valid';
  errors: ValidationError[];
};
export type ValidationResult = {
  status: 'valid' | 'partial' | 'rejected';
  /** Только прошедшие проверку группы. Отчёт review сам по себе не разрешает замену. */
  groups: Record<string, unknown>;
  errors: ValidationError[];
  proposals: Proposal[];
};

// Используются после проверки соответствующей схемы Draft 7.
export type Snapshot = { id: string; revision: string; card: Record<string, unknown>[]; focus: string[] };
export type ReviewSection = {
  section: Section;
  checked: string[];
  issues: { path: string; current: unknown; proposed: unknown }[];
};

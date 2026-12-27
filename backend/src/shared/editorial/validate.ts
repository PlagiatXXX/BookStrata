import { collectGroups } from './groups.js';
import { checkProposals, reviewCoverage, snapshotErrors } from './review.js';
import { check } from './schema.js';
import { sections, steps, type ReviewSection, type Snapshot, type Step, type ValidationError, type ValidationResult } from './types.js';

export function validateInput(step: Step, input: unknown): ValidationError[] {
  const name = steps[step - 1];
  if (!name) return [{ path: 'step', message: 'Неизвестный номер запроса' }];
  const errors = check(name + 'In', input);
  if (errors.length || step !== 7) return errors;
  return snapshotErrors(input as Snapshot);
}

function reject(...errors: ValidationError[]): ValidationResult {
  return { status: 'rejected', groups: {}, errors, proposals: [] };
}

export function parse(raw: string): Record<string, unknown> | null {
  const text = raw.trim();
  const block = /^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i.exec(text);
  try {
    const value = JSON.parse(block?.[1] ?? text);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

function normalize(text: string) {
  return text.normalize('NFC').trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ');
}

function passportIdentity(input: { title: string; authors: string[] }, groups: Record<string, unknown>) {
  const titles = [groups['book.title'], groups['book.originalTitle']];
  if (!titles.some(t => typeof t === 'string' && normalize(t) === normalize(input.title))) {
    return { path: 'book.title', message: 'Сверьте название и оригинал с выбранной книгой' };
  }
  const authors = groups['book.authors'] as string[] | undefined;
  const expected = input.authors.map(normalize).sort();
  if (!authors || authors.length !== expected.length || authors.map(normalize).sort().some((name, i) => name !== expected[i])) {
    return { path: 'book.authors', message: 'Сверьте состав авторов и варианты написания имён' };
  }
}

export function validateResponse(step: Step, input: unknown, raw: string): ValidationResult {
  const inputErrors = validateInput(step, input);
  if (inputErrors.length) return reject(...inputErrors);
  const doc = parse(raw);
  if (!doc) return reject({ path: '', message: 'Ожидается ровно один полный объект JSON' });
  const request = input as { id: string; isbn?: string | null };
  if (doc.id !== request.id) return reject({ path: 'id', message: 'Ответ относится к другой книге' });

  if (step === 7) {
    const snapshot = input as Snapshot;
    if (doc.revision !== snapshot.revision) return reject({ path: 'revision', message: 'Другая версия снимка' });
    const format = check('reviewOut', doc);
    if (format.length) return reject(...format);
    const review = doc.review as ReviewSection[];
    const coverage = reviewCoverage(snapshot, review);
    if (coverage.length) return reject(...coverage);
    const proposals = checkProposals(snapshot, review);
    const errors = proposals.flatMap(p => p.errors);
    return { status: errors.length ? 'partial' : 'valid', groups: { review, alerts: doc.alerts }, proposals, errors };
  }

  const section = sections[step - 1]!;
  const otherStep = [...sections, 'review'].some(key => key !== section && Object.prototype.hasOwnProperty.call(doc, key));
  if (!Object.prototype.hasOwnProperty.call(doc, section) || otherStep) {
    return reject({ path: section, message: 'Ответ не соответствует шагу' });
  }
  const { errors, groups } = collectGroups(step - 1, doc, 'response');
  if (step === 1) {
    const mismatch = passportIdentity(input as { title: string; authors: string[] }, groups);
    if (mismatch) return reject(mismatch, ...errors);
  }
  if (step === 1 && request.isbn && groups['book.edition']) {
    const { isbn } = groups['book.edition'] as { isbn: string | null };
    if (isbn && isbn.replace(/[-\s]/g, '') !== request.isbn.replace(/[-\s]/g, '')) {
      errors.push({ path: 'book.edition.isbn', message: 'Сверьте выбранное издание' });
      delete groups['book.edition'];
      delete groups['book.ratings'];
      delete groups['book.service'];
    }
  }
  if (errors.length && !Object.keys(groups).some(k => k === section || k.startsWith(section + '.'))) return reject(...errors);
  return { status: errors.length ? 'partial' : 'valid', groups, errors, proposals: [] };
}

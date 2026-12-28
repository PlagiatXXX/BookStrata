import { collectGroups } from './groups.js';
import { parseResponseJson } from './responseJson.js';
import { checkProposals, normalizeCheckedTerms, reviewCoverage, snapshotErrors } from './review.js';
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
  const parsed = parseResponseJson(raw);
  if (!parsed.doc) return reject({ path: '', message: parsed.message });
  const doc = parsed.doc;
  const request = input as { id: string; isbn?: string | null };
  if (doc.id !== request.id) return reject({ path: 'id', message: 'Ответ относится к другой книге' });

  if (step === 7) {
    const snapshot = input as Snapshot;
    if (doc.revision !== snapshot.revision) return reject({ path: 'revision', message: 'Другая версия снимка' });
    const format = check('reviewOut', doc);
    if (format.length) return reject(...format);
    const review = normalizeCheckedTerms(snapshot, doc.review as ReviewSection[]);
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
  // Модели иногда пишут book.ratings.1.count или characters.0.quote. Меняем только индекс в пути,
  // существование и пустоту поля по-прежнему проверяет collectGroups.
  if ((step === 1 || step === 6) && Array.isArray(doc.omissions)) {
    for (const item of doc.omissions) {
      if (typeof item?.path === 'string') {
        item.path = item.path.replace(/\.(0|[1-9]\d*)(?=\.|\[|$)/g, '[$1]');
      }
    }
  }
  const { errors, groups } = collectGroups(step - 1, doc, 'response');
  if (step === 6) {
    for (const error of errors) {
      if (/^omissions\[\d+\]\.path$/.test(error.path)) {
        error.message = 'Укажите существующее пустое поле, например characters[0].quote для реплики первого персонажа. Нумерация с нуля.';
      }
    }
  }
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

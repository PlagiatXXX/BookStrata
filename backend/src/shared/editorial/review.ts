import { collectGroups, locate, overlaps } from './groups.js';
import { sections, type Proposal, type ReviewSection, type Snapshot, type ValidationError } from './types.js';

export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  return Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([key, value]) =>
    Object.prototype.hasOwnProperty.call(b, key) && equal(value, (b as Record<string, unknown>)[key]));
}

export function snapshotErrors({ id, card, focus }: Snapshot): ValidationError[] {
  const errors: ValidationError[] = [];
  card.forEach((doc, i) => {
    if (doc.id !== id) errors.push({ path: `card[${i}].id`, message: 'Другая книга в снимке' });
    errors.push(...collectGroups(i, doc).errors.map(e => ({ ...e, path: `card[${i}].${e.path}` })));
  });
  focus.forEach((path, i) => {
    if (!sections.some((key, j) => locate(card[j]!, key, path))) {
      errors.push({ path: `focus[${i}]`, message: 'Путь отсутствует в снимке' });
    }
  });
  return errors;
}

export function reviewCoverage(snapshot: Snapshot, review: ReviewSection[]): ValidationError[] {
  const expected = sections.filter(key => !snapshot.focus.length || snapshot.focus.some(path => overlaps(path, key)));
  if (review.length !== expected.length || expected.some(key => !review.some(s => s.section === key))) {
    return [{ path: 'review', message: 'Нужны все запрошенные разделы без повторов' }];
  }
  const errors: ValidationError[] = [];
  for (const { section, checked, issues } of review) {
    const doc = snapshot.card[sections.indexOf(section)]!;
    for (const path of checked) {
      if (!locate(doc, section, path)) errors.push({ path, message: 'Проверенное поле отсутствует в разделе' });
    }
    const covered = [...checked, ...issues.map(issue => issue.path)];
    for (const path of snapshot.focus.filter(p => overlaps(p, section))) {
      if (!covered.some(p => overlaps(p, path) || overlaps(path, p))) errors.push({ path, message: 'Нет результата проверки поля' });
    }
  }
  return errors;
}

export function checkProposals(snapshot: Snapshot, review: ReviewSection[]): Proposal[] {
  return review.flatMap(({ section, issues }) => {
    const index = sections.indexOf(section);
    const doc = snapshot.card[index]!;
    return issues.map(({ path, current, proposed }): Proposal => {
      if (proposed !== null && snapshot.focus.length && !snapshot.focus.some(p => overlaps(path, p))) {
        return { path, state: 'invalid', errors: [{ path, message: 'Замена за пределами выборочной проверки' }] };
      }
      const target = locate(doc, section, path);
      if (!target || !equal(target.parent[target.key], current)) {
        return { path, state: 'invalid', errors: [{ path, message: 'Путь или исходное значение не совпадает со снимком' }] };
      }
      if (proposed === null) return { path, state: 'none', errors: [] };
      const copy = structuredClone(doc);
      const replacement = locate(copy, section, path)!;
      replacement.parent[replacement.key] = proposed;
      // У заполненного поля старое пояснение больше не действует (§9.19).
      if (Array.isArray(copy.omissions)) {
        copy.omissions = copy.omissions.filter(item => !overlaps(item.path, path));
      }
      const { errors } = collectGroups(index, copy);
      return { path, state: errors.length ? 'invalid' : 'valid', errors };
    });
  });
}

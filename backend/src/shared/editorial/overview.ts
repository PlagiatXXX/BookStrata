import type { EditorialPayload } from "../../modules/admin-books/editorialDraft.schema.js";
import { overlaps } from './groups.js';
import { sections as reviewSections, type Section as Root } from './types.js';
import { parse as parseDocument, validateInput, validateResponse } from './validate.js';
import { sections } from "./progress.js";
import { equal } from './review.js';
import { buildReviewSnapshot, type ReviewRecord } from "./reviewSnapshot.js";
import { fieldAt, explainError } from './fields.js';

type Snapshot = ReviewRecord["snapshot"];
export type Decision = NonNullable<ReviewRecord["decisions"]>[number];
export const statuses = { verified: "Проверено", error: "Ошибка", disputed: "Спорно", unconfirmed: "Не подтверждено",
  suggestion: "Рекомендация", unchecked: "Не проверено", na: "Неприменимо" };
interface Issue {
  path: string; current: unknown; problem: string; proposed: unknown;
  status: Exclude<keyof typeof statuses, "verified" | "na">;
  sources: { title: string; url: string; place?: string }[];
}
interface Report {
  review: { section: Root; checked: string[]; status: keyof typeof statuses; issues: Issue[] }[];
  alerts: string[];
}
export interface ReviewRow extends Issue {
  section: Root; revision: string; decisionPath: string; key: string; live: unknown; stale: boolean; locked: boolean;
  errors: string[]; decision?: Decision;
}

export const intersects = (a: string, b: string) => overlaps(a, b) || overlaps(b, a);

export function reviewGroup(path: string) {
  if (path === "book.genreReason") return "book.genre";
  if (/^characters\[\d+\]\.(relations|key)\b/.test(path)) return "characters.relations";
  return /^(book\.(series|edition|ratings\[\d+\]|service\.\w+)|dna\.\w+|contextChain\[\d+\]|characters\[\d+\]\.quote)/.exec(path)?.[0] ?? path;
}

export function importReview(data: EditorialPayload, raw: string): EditorialPayload {
  const reviews = data.reviews ?? [];
  const entry = reviews.at(-1);
  if (!entry) throw new Error("Сначала сформируйте запрос №7.");
  if (entry.report) throw new Error("Отчёт по этому снимку уже добавлен.");
  const result = validateResponse(7, entry.snapshot, raw);
  if (result.status === "rejected") throw new Error(result.errors.map(e => `${e.path}: ${explainError(e.message)}`).join("; "));
  const report = parseDocument(raw) as ReviewRecord["report"];
  const next = { ...data, reviews: [...reviews.slice(0, -1), { ...entry, report, decisions: [] }] };
  return withReviewProgress(next, Number(entry.snapshot.id));
}

export function reviewSaveError(data: EditorialPayload, saved: EditorialPayload, bookId: number) {
  const changed = data.reviews?.some(entry => entry.decisions?.some(decision =>
    (decision.action === "accepted" || decision.action === "edited") && !saved.reviews?.some(old =>
      old.snapshot.revision === entry.snapshot.revision && old.decisions?.some(item => equal(item, decision)))));
  if (!changed) return;
  const [error] = validateInput(7, buildReviewSnapshot(bookId, data, [], "save"));
  if (!error) return;
  const index = /^card\[(\d+)\]/.exec(error.path)?.[1];
  const section = index ? sections[Number(index)] : "passport";
  return { section, message: `${error.path.replace(/^card\[\d+\]\./, "")}: ${explainError(error.message)}` };
}

// Сравнение по полям оставляет действующими остальные результаты того же раздела.
export function reviewChanges(previous: Snapshot, now: Snapshot) {
  const paths = new Set<string>();
  function diff(path: string, a: unknown, b: unknown) {
    if (equal(a, b)) return;
    if (a && b && typeof a === "object" && typeof b === "object" && Array.isArray(a) === Array.isArray(b)) {
      if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) { paths.add(path); return; }
      for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
        diff(Array.isArray(a) ? `${path}[${key}]` : `${path}.${key}`, Reflect.get(a, key), Reflect.get(b, key));
      }
    } else paths.add(path);
  }
  reviewSections.forEach((root, i) => {
    const before = previous.card[i]!, after = now.card[i]!;
    diff(root, before[root], after[root]);
    if (equal(before.sources, after.sources)) return;
    if (root !== "book") { paths.add(root); return; }
    type Ref = { id: string; fields: string[] };
    const old = before.sources as Ref[], current = after.sources as Ref[];
    for (const source of [...old, ...current]) {
      if (equal(old.find(s => s.id === source.id), current.find(s => s.id === source.id))) continue;
      const { ratings, service } = after.book as { ratings: { ref: string }[]; service: Record<string, { refs: string[] }> };
      ratings.forEach((rating, i) => { if (rating.ref === source.id) paths.add(`book.ratings[${i}]`); });
      for (const [key, item] of Object.entries(service)) {
        if (item.refs?.includes(source.id)) paths.add(`book.service.${key}`);
      }
      for (const field of source.fields) {
        const path = field.startsWith("book.") ? field : `book.${field}`;
        paths.add(fieldAt(after, path) === undefined ? "book" : path);
      }
    }
  });
  // В согласованном формате №7 эти сведения передаются только в notes.
  const notes = (snapshot: Snapshot, prefix: string) =>
    ((snapshot as Snapshot & { notes?: string[] }).notes ?? []).filter(line => line.startsWith(prefix));
  for (const [key, prefix] of Object.entries({
    'book.alternateTitles': 'Варианты названия:', 'book.series.originalName': 'Оригинальное название цикла:',
    'book.unofficialTitle': 'Проверь статус русского названия', 'book.anonymous': 'Произведение отмечено редактором как анонимное.',
  })) {
    if (!equal(notes(previous, prefix), notes(now, prefix))) paths.add(key);
  }
  const changed = (key: string) => [...paths].some(path => overlaps(path, key));
  const full = changed("book.authors") || changed("book.title") || changed("book.originalTitle") || changed('book.anonymous');
  for (const path of [...paths]) {
    if (/^book\.(series|ratings\[|service\.|genre)|^dna\.|^contextChain\[/.test(path)) paths.add(reviewGroup(path));
  }
  if (changed("book.description")) paths.add("guide");
  const translation = changed("book.edition.translators");
  if (translation) paths.add("dna.complexity");
  const coverChanged = fieldAt(previous, "coverPage") !== fieldAt(now, "coverPage");
  if (changed("book.edition") || coverChanged) {
    if ([...paths].some(path => overlaps(path, "book.edition") && !overlaps(path, "book.edition.translators")) || coverChanged) paths.add("book.edition");
    const facts = now.card[3]!.contextChain as { quoteKind?: string }[];
    facts.forEach((item, i) => { if (item.quoteKind) paths.add(`contextChain[${i}]`); });
    const heroes = now.card[5]!.characters as { quote?: unknown }[];
    heroes.forEach((hero, i) => { if (hero.quote) paths.add(`characters[${i}].quote`); });
  }
  const heroes = now.card[5]!.characters as { key: string; relations: { to: string }[] }[];
  const changedHeroes = heroes.filter((_, i) => changed(`characters[${i}]`));
  heroes.forEach((hero, i) => {
    if (changedHeroes.includes(hero)) paths.add(`characters[${i}]`);
    else if (hero.relations?.some(link => changedHeroes.some(other => other.key === link.to))) paths.add(`characters[${i}].relations`);
  });
  return { full, paths: [...paths].filter(path => ![...paths].some(other => other !== path && overlaps(path, other))) };
}

export function reviewOverview(data: EditorialPayload, bookId: number): {
  issues: ReviewRow[]; sections: { root: Root; checked: string[]; issues: ReviewRow[]; status: keyof typeof statuses }[];
  changes: { full: boolean; paths: string[] }; alerts: string[]; hasFull: boolean; last?: ReviewRecord;
} {
  const now = buildReviewSnapshot(bookId, data, [], "current");
  const completed = (data.reviews ?? []).filter(item => item.report && item.snapshot.id === now.id);
  const lastFull = completed.map(item => !item.snapshot.focus.length).lastIndexOf(true);
  const records = completed.slice(Math.max(lastFull, 0));
  const changes = { full: false, paths: [] as string[] };
  const checked = new Map<Root, Set<string>>();
  const results = new Map<Root, keyof typeof statuses>();
  const alerts = new Set<string>();
  let issues: ReviewRow[] = [];
  for (const { snapshot, report, decisions } of records) {
    const { focus, revision } = snapshot;
    const delta = reviewChanges(snapshot, now);
    const validation = validateResponse(7, snapshot, JSON.stringify(report));
    if (validation.status === "rejected") continue;
    const content = report as unknown as Report;
    const scoped = (path: string) => !focus.length || focus.some(key => overlaps(path, key));
    const reported = content.review.flatMap(section => [...section.checked, ...section.issues.map(issue => issue.path)]);
    const covered = (path: string) => scoped(path) && reported.some(key => overlaps(path, key));
    if (!focus.length) changes.full = delta.full;
    changes.paths = [...new Set([...changes.paths.filter(path => !covered(path)), ...delta.paths.filter(path => !focus.length || covered(path))])];
    issues = issues.filter(row => !covered(row.path));
    content.alerts.forEach(message => alerts.add(message));
    let index = 0;
    for (const [sectionIndex, section] of content.review.entries()) {
      const root = section.section;
      const fields = new Set([...(checked.get(root) ?? [])].filter(path => !covered(path)));
      section.checked.filter(scoped).forEach(path => fields.add(path));
      checked.set(root, fields);
      results.set(root, section.status);
      for (const [issueIndex, item] of section.issues.entries()) {
        const proposal = validation.proposals[index++]!;
        // Для нескольких замечаний к одному полю адрес решения указывает на строку исходного отчёта.
        const duplicate = section.issues.some(other => other !== item && other.path === item.path);
        const decisionPath = duplicate ? `review[${sectionIndex}].issues[${issueIndex}]` : item.path;
        const key = `${revision}:${sectionIndex}:${issueIndex}`;
        const live = fieldAt(now.card[reviewSections.indexOf(root)], item.path);
        const stale = delta.full || delta.paths.some(path => intersects(path, item.path));
        const errors = proposal.errors.map(error => `${error.path}: ${explainError(error.message)}`);
        if (!scoped(item.path)) errors.push("Вне выбранной области проверки");
        issues.push({ ...item, key, decisionPath, revision, section: root, live, stale, errors,
          locked: !!data.locks?.some(lock => intersects(lock, item.path)), decision: decisions?.find(d => d.path === decisionPath) });
      }
    }
  }
  issues.sort((a, b) => reviewSections.indexOf(a.section) - reviewSections.indexOf(b.section));
  const sections = reviewSections.filter(root => results.has(root)).map(root => {
    const items = issues.filter(row => row.section === root);
    const status = items.some(item => item.status === results.get(root)) || !items.length ? results.get(root)! : items[0]!.status;
    return { root, checked: [...checked.get(root) ?? []], issues: items, status };
  });
  return { issues, sections, changes, alerts: [...alerts], hasFull: lastFull >= 0, last: records.at(-1) };
}

export function withReviewProgress(data: EditorialPayload, bookId: number): EditorialPayload {
  const view = reviewOverview(data, bookId);
  const open = !view.hasFull || view.changes.full || view.changes.paths.length || view.issues.some(item => !item.decision || item.decision.action === "deferred");
  return { ...data, progress: { ...data.progress, review: open ? "attention" : "processed" } };
}

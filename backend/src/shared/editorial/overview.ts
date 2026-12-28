import type { EditorialPayload } from "../../modules/admin-books/editorialDraft.schema.js";
import { overlaps } from './groups.js';
import { sections as reviewSections, type Section as Root } from './types.js';
import { validateInput, validateResponse } from './validate.js';
import { sections } from "./progress.js";
import { equal } from './review.js';
import { characterRoleErrors } from './characterRules.js';
import { buildReviewSnapshot, type ReviewRecord } from "./reviewSnapshot.js";
import { fieldAt, explainError, reviewErrorMessages } from './fields.js';
import { matchContextChain, type FactReview } from './factReview.js';
export { isFactCorrection, type FactReview } from './factReview.js';

type Snapshot = ReviewRecord["snapshot"];
export type Decision = NonNullable<ReviewRecord["decisions"]>[number];
export const statuses = { verified: "Проверено", error: "Ошибка", disputed: "Спорно", unconfirmed: "Не подтверждено",
  suggestion: "Рекомендация", unchecked: "Не проверено", na: "Неприменимо" };
interface Issue {
  path: string; current: unknown; problem: string; proposed: unknown;
  status: Exclude<keyof typeof statuses, "verified" | "na">;
  sources: { title: string; url: string; place?: string }[];
}
export interface Report {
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
  if (result.status === "rejected") throw new Error(result.errors.map(e => e.path ? `${e.path}: ${explainError(e.message)}` : e.message).join("; "));
  const report = { id: entry.snapshot.id, revision: entry.snapshot.revision, ...result.groups } as ReviewRecord["report"];
  const next = { ...data, reviews: [...reviews.slice(0, -1), { ...entry, report, decisions: [] }] };
  return withReviewProgress(next, Number(entry.snapshot.id));
}

export function reviewSaveError(data: EditorialPayload, saved: EditorialPayload, bookId: number) {
  const changed = data.reviews?.some(entry => entry.decisions?.some(decision =>
    (decision.action === "accepted" || decision.action === "edited") && !saved.reviews?.some(old =>
      old.snapshot.revision === entry.snapshot.revision && old.decisions?.some(item => equal(item, decision)))));
  if (!changed) return;
  const [roleError] = characterRoleErrors(data.characters, saved.characters);
  if (roleError) return { section: 'characters' as const, message: roleError.message };
  const [error] = validateInput(7, buildReviewSnapshot(bookId, data, [], "save"));
  if (!error) return;
  const index = /^card\[(\d+)\]/.exec(error.path)?.[1];
  const section = index ? sections[Number(index)] : "passport";
  return { section, message: `${error.path.replace(/^card\[\d+\]\./, "")}: ${explainError(error.message)}` };
}

// Сравнение по полям оставляет действующими остальные результаты того же раздела.
export function reviewChanges(previous: Snapshot, now: Snapshot, chain = matchContextChain(previous, now)) {
  const paths = new Set<string>(chain.changed);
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
    if (root === "contextChain") return;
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
  facts: FactReview[];
  correctedFacts: ReviewRow[];
  issues: ReviewRow[];
  sections: { root: Root; checked: string[]; checkedRevisions: Record<string, string>; issues: ReviewRow[]; status: keyof typeof statuses }[];
  changes: { full: boolean; paths: string[] }; alerts: string[]; hasFull: boolean; last?: ReviewRecord;
} {
  const now = buildReviewSnapshot(bookId, data, [], "current");
  const completed = (data.reviews ?? []).filter(item => item.report && item.snapshot.id === now.id);
  const lastFull = completed.map(item => !item.snapshot.focus.length).lastIndexOf(true);
  const records = completed.slice(Math.max(lastFull, 0));
  const changes = { full: false, paths: [] as string[] };
  // Точечная проверка не меняет снимок, по которому были проверены остальные поля.
  const checked = new Map<Root, Map<string, string>>();
  const results = new Map<Root, keyof typeof statuses>();
  const alerts = new Set<string>();
  let issues: ReviewRow[] = [];
  let correctedFacts: ReviewRow[] = [];
  for (const { snapshot, report, decisions } of records) {
    const { focus, revision } = snapshot;
    const validation = validateResponse(7, snapshot, JSON.stringify(report));
    if (validation.status === "rejected") continue;
    const content = validation.groups as unknown as Report;
    const chainResult = content.review.find(section => section.section === "contextChain");
    const chain = matchContextChain(snapshot, now, chainResult, decisions);
    const delta = reviewChanges(snapshot, now, chain);
    const currentPaths = (paths: string[]) => paths.flatMap(path => chain.remap(path) ?? []);
    const scope = currentPaths(focus);
    const scoped = (path: string) => !focus.length || scope.some(key => overlaps(path, key));
    const reported = currentPaths(content.review.flatMap(section => [...section.checked, ...section.issues.map(issue => issue.path)]));
    // Неоднозначная точечная проверка заменяет старый результат для всех её
    // возможных адресатов, но не подтверждает ни одного из них.
    const covered = (path: string) => chain.ambiguous.has(reviewGroup(path))
      || (scoped(path) && reported.some(key => overlaps(path, key)));
    const reviewedChain = chainResult && (data.contextChain ?? []).every((_, i) => {
      const path = `contextChain[${i}]`;
      return scoped(path) && reported.includes(path);
    });
    // Новый снимок раздела фиксирует отсутствие цитаты. Сам по себе запрос
    // раздела не снимает замечание ко всему списку при неполном ответе.
    const reviewedChange = (path: string) => covered(path) || (path === "contextChain" && scope.includes(path));
    if (!focus.length) changes.full = delta.full;
    changes.paths = [...new Set([...changes.paths.filter(path => !reviewedChange(path)), ...delta.paths.filter(path => !focus.length || reviewedChange(path))])];
    const retained = (row: ReviewRow) => !covered(row.path) && !(row.path === "contextChain" && reviewedChain);
    issues = issues.filter(retained);
    correctedFacts = correctedFacts.filter(retained);
    content.alerts.forEach(message => alerts.add(message));
    let index = 0;
    for (const [sectionIndex, section] of content.review.entries()) {
      const root = section.section;
      const fields = new Map([...(checked.get(root) ?? [])].filter(([path]) => !covered(path)));
      if (section.status !== "na") currentPaths(section.checked).filter(scoped).forEach(path => fields.set(path, revision));
      checked.set(root, fields);
      results.set(root, section.status);
      for (const [issueIndex, item] of section.issues.entries()) {
        const proposal = validation.proposals[index++]!;
        const path = chain.remap(item.path);
        if (!path) continue;
        // Принятые исправления нужны для счётчика решений, но не для проверки и публикации.
        const corrected = chain.corrected.has(item.path);
        if (corrected) fields.set(path, revision);
        // Спорное утверждение отменяет отметку всего пункта. Перепроверка одного
        // поля впоследствии не должна возвращать старое подтверждение истории.
        else if (root === "contextChain" && item.status !== "suggestion") fields.delete(reviewGroup(path));
        // Для нескольких замечаний к одному полю адрес решения указывает на строку исходного отчёта.
        const duplicate = section.issues.some(other => other !== item && other.path === item.path);
        const decisionPath = duplicate ? `review[${sectionIndex}].issues[${issueIndex}]` : item.path;
        const key = `${revision}:${sectionIndex}:${issueIndex}`;
        const live = fieldAt(now.card[reviewSections.indexOf(root)], path);
        const stale = delta.full || delta.paths.some(change => intersects(change, path));
        const errors = reviewErrorMessages(proposal.errors);
        if (!scoped(path)) errors.push("Вне выбранной области проверки");
        const rows = corrected ? correctedFacts : issues;
        rows.push({ ...item, path, key, decisionPath, revision, section: root, live, stale, errors,
          locked: !!data.locks?.some(lock => intersects(lock, path)), decision: decisions?.find(d => d.path === decisionPath) });
      }
    }
  }
  issues.sort((a, b) => reviewSections.indexOf(a.section) - reviewSections.indexOf(b.section));
  const facts = (data.contextChain ?? []).flatMap((item, index) => {
    if (item.quoteKind) return [];
    const path = `contextChain[${index}]`;
    const rows = issues.filter(row => row.section === "contextChain" && intersects(row.path, path));
    const verified = !changes.full && !!checked.get("contextChain")?.has(path)
      && !rows.some(row => row.status !== "suggestion" || row.decision?.action === "deferred");
    return [{ index, path, item, issues: rows, verified }];
  });
  const sections = reviewSections.filter(root => results.has(root)).map(root => {
    const items = issues.filter(row => row.section === root);
    let status = items.some(item => item.status === results.get(root)) || !items.length ? results.get(root)! : items[0]!.status;
    if (root === "contextChain" && !items.length) {
      if (facts.some(fact => !fact.verified)) status = "unchecked";
      else if (!data.contextChain?.length && status !== "verified") status = "na";
      else if (facts.length) status = "verified";
    }
    const fields = checked.get(root)!;
    return { root, checked: [...fields.keys()], checkedRevisions: Object.fromEntries(fields), issues: items, status };
  });
  return { facts, correctedFacts, issues, sections, changes, alerts: [...alerts], hasFull: lastFull >= 0, last: records.at(-1) };
}

export function withReviewProgress(data: EditorialPayload, bookId: number): EditorialPayload {
  const view = reviewOverview(data, bookId);
  const open = !view.hasFull || view.changes.full || view.changes.paths.length || view.facts.some(fact => !fact.verified)
    || view.issues.some(item => !item.decision || item.decision.action === "deferred");
  return { ...data, progress: { ...data.progress, review: open ? "attention" : "processed" } };
}

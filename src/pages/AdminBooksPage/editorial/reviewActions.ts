import type { EditorialPayload } from "@/lib/adminBooksApi";
import { sourcePolicyIssue } from "@/lib/sourcePolicy";
import { locate, overlaps, reviewSections, validateInput, type Section } from "../../../../shared/editorial/validate";
import { equal, fieldAt, undoImport } from "./compare";
import { currentOmission } from "./omissions";
import { explainError } from "./repairPrompt";
import { intersects, reviewGroup, reviewOverview, withReviewProgress, type ReviewRow, type Decision, type FactReview } from "./review";
import { shiftPaths } from "./fields";
import { suggestedStatus } from "./progress";
import { buildReviewSnapshot } from "./reviewSnapshot";

export type Correction = { row: ReviewRow; value?: unknown; confirm?: boolean };

export function linkedRows(rows: ReviewRow[], item: ReviewRow) {
  return rows.filter(other => other.key !== item.key && other.path !== item.path && other.proposed !== null
    && (!other.decision || other.decision.action === "deferred") && reviewGroup(other.path) === reviewGroup(item.path));
}

export function removesValue(previous: unknown, value: unknown): boolean {
  if (previous == null || previous === "") return false;
  if (value == null || value === "") return true;
  if (Array.isArray(previous) && Array.isArray(value) && previous.length > value.length) return true;
  if (typeof previous === "object" && typeof value === "object") {
    return Object.entries(previous).some(([key, old]) => removesValue(old, Reflect.get(value, key)));
  }
  return false;
}

export function confirmedRows(rows: ReviewRow[], section?: Section) {
  const eligible = (item: ReviewRow) => item.status === "error" && !item.stale && !item.locked && !item.errors.length
    && item.proposed !== null && !item.decision && !removesValue(item.live, item.proposed);
  return rows.filter(item => (!section || item.section === section) && eligible(item) && rows.every(other =>
    item === other || other.proposed === null || (reviewGroup(other.path) !== reviewGroup(item.path) && !intersects(other.path, item.path))
      || (!intersects(item.path, other.path) && eligible(other))));
}

function recordDecision(data: EditorialPayload, row: ReviewRow, action: Decision["action"], comment?: string, applied?: Decision['applied']) {
  if (action === "rejected" && !comment?.trim()) throw new Error("Укажите причину отклонения.");
  const decision = { path: row.decisionPath, action, ...(comment?.trim() && { comment: comment.trim() }),
    ...(action === 'edited' && { applied: structuredClone(applied) }) };
  const reviews = data.reviews?.map(entry => entry.snapshot.revision !== row.revision ? entry : {
    ...entry, decisions: [...entry.decisions?.filter(item => item.path !== row.decisionPath) ?? [], decision],
  });
  return { ...data, reviews };
}

export function decide(data: EditorialPayload, bookId: number, row: ReviewRow, action: "deferred" | "rejected" | "confirmed", comment?: string) {
  return withReviewProgress(recordDecision(data, row, action, comment), bookId);
}

export function deferFact(data: EditorialPayload, bookId: number, fact: FactReview) {
  const updated = fact.issues.reduce<EditorialPayload>((next, row) =>
    row.decision || !overlaps(row.path, fact.path) ? next : recordDecision(next, row, "deferred"), data);
  return withReviewProgress(updated, bookId);
}

export function excludeFact(data: EditorialPayload, bookId: number, fact: FactReview, confirm = false) {
  const { index, item } = fact;
  const current = data.contextChain?.[index];
  if (!current || current.quoteKind || !equal(current, item)) throw new Error("Список изменился. Сверьте факт ещё раз.");
  const path = `contextChain[${index}]`;
  const protectedItem = data.locks?.some(key => intersects(key, path)) || data.omissions?.some(o => o.manual && intersects(o.path, path));
  if (protectedItem && !confirm) throw new Error("Подтвердите исключение закреплённого факта.");
  const next = { ...data, ...shiftPaths(data, "contextChain", index), contextChain: data.contextChain!.filter((_, i) => i !== index) };
  next.progress = { ...data.progress, chain: suggestedStatus(next, "chain") };
  return withReviewProgress(next, bookId);
}

export function undoCorrections(before: EditorialPayload, after: EditorialPayload, current: EditorialPayload, bookId: number) {
  const restored = undoImport(before, after, current);
  const reviews = current.reviews?.map(entry => {
    const original = before.reviews?.find(record => record.snapshot.revision === entry.snapshot.revision);
    const applied = after.reviews?.find(record => record.snapshot.revision === entry.snapshot.revision);
    if (!original || !applied) return entry;
    const decisions = entry.decisions?.flatMap(item => {
      const previous = original.decisions?.find(decision => decision.path === item.path);
      const changed = applied.decisions?.find(decision => decision.path === item.path);
      if (!equal(item, changed) || equal(previous, changed)) return [item];
      return previous ? [previous] : [];
    });
    return { ...entry, decisions };
  });
  return withReviewProgress({ ...restored, reviews }, bookId);
}

// Заменяем только данные обмена. Поля, которые существуют лишь в локальной форме, сохраняются.
function mergeValue(local: unknown, projected: unknown, replacement: unknown, path: string): unknown {
  if (Array.isArray(replacement)) {
    const identity = path === "insights.terms" ? "term" : path === "book.ratings" ? "site" : undefined;
    const old = Array.isArray(projected) ? projected : [];
    return replacement.map((item, i) => {
      const index = identity ? old.findIndex(entry => entry[identity] === item[identity]) : i;
      if (identity && index >= 0 && (old.filter(entry => entry[identity] === item[identity]).length > 1
        || replacement.filter(entry => entry[identity] === item[identity]).length > 1)) {
        throw new Error("Несколько совпадений. Сопоставьте записи вручную.");
      }
      return mergeValue(Array.isArray(local) ? local[index] : undefined, old[index], item, `${path}[${i}]`);
    });
  }
  if (!replacement || typeof replacement !== "object") return replacement;
  const result: Record<string, unknown> = {};
  if (local && typeof local === "object") {
    for (const [key, value] of Object.entries(local)) {
      if (!projected || typeof projected !== "object" || !Object.hasOwn(projected, key)) result[key] = value;
    }
  }
  for (const [key, value] of Object.entries(replacement)) result[key] = mergeValue(fieldAt(local, key), fieldAt(projected, key), value, `${path}.${key}`);
  return result;
}

function validateLinks(data: EditorialPayload, before: EditorialPayload) {
  const hidden = new Set([...before.characters ?? [], ...data.characters ?? []]
    .flatMap(hero => hero.privateAliases ?? []).map(name => name.trim().toLowerCase()));
  for (const [index, hero] of (data.characters ?? []).entries()) {
    const old = before.characters?.[index];
    if (old && old.key !== hero.key) throw new Error("Измените состав и ключи персонажей вручную, затем перепроверьте связи.");
    if ([hero.name, hero.originalName, ...hero.aliases ?? []].some(name => name && hidden.has(name.trim().toLowerCase()))) {
      throw new Error("Служебное имя нельзя перенести в публичные поля.");
    }
  }
  for (const fact of data.contextChain ?? []) {
    for (const source of fact.sources ?? []) {
      const error = source.url && sourcePolicyIssue(source.url);
      if (error) throw new Error(error);
    }
  }
}

export function applyCorrections(data: EditorialPayload, bookId: number, changes: Correction[]): EditorialPayload {
  if (!changes.length) return data;
  const { issues } = reviewOverview(data, bookId);
  const projected = buildReviewSnapshot(bookId, data, [], "check");
  const replacements = changes.map(change => {
    const row = issues.find(item => item.key === change.row.key);
    if (!row || row.stale || !equal(row.live, change.row.live)) throw new Error("Предложение устарело. Перепроверьте поле.");
    const value = change.value === undefined ? row.proposed : change.value;
    if (value === null) throw new Error("Готовой замены нет. Задайте значение вручную.");
    if ((row.locked || removesValue(row.live, value)) && !change.confirm) throw new Error("Подтвердите замену или удаление значения.");
    const linked = linkedRows(issues, row).some(other => !changes.some(item => item.row.key === other.key));
    if (linked) throw new Error("Выберите связанные исправления вместе или примите решение по каждому из них.");
    if (changes.some(item => item !== change && intersects(item.row.path, row.path))) throw new Error("Пересекающиеся поля нужно рассмотреть отдельно.");
    const i = reviewSections.indexOf(row.section);
    const doc = projected.card[i];
    const target = locate(doc, row.section, row.path);
    if (!target || !equal(row.current, row.live)) throw new Error("Путь или значение не совпадает со снимком.");
    if (change.value === undefined && row.errors.length) throw new Error(row.errors.join("; "));
    if (change.value !== undefined && row.errors.some(error => error.includes("пределами") || error.includes("Вне выбранной"))) {
      throw new Error("Поле вне области проверки.");
    }
    target.parent[target.key] = value;
    if (Array.isArray(doc.omissions)) doc.omissions = doc.omissions.filter(item => !intersects(item.path, row.path));
    return { row, value, manual: change.value !== undefined };
  });
  const errors = validateInput(7, projected);
  if (errors.length) throw new Error(errors.map(e => `${e.path}: ${explainError(e.message)}`).join("; "));
  let next = structuredClone(data);
  for (const { row, value, manual } of replacements) {
    const root = row.section;
    const target = locate(next, root, row.path);
    if (target) target.parent[target.key] = mergeValue(target.parent[target.key], row.live, value, row.path);
    else {
      // В неполном черновике поле может существовать только в нормализованном снимке.
      const keys = row.path.replace(/\[(\d+)\]/g, ".$1").split(".");
      let parent: Record<string, unknown> = next;
      for (const key of keys.slice(0, -1)) {
        if (parent[key] == null) parent[key] = {};
        parent = parent[key] as Record<string, unknown>;
      }
      parent[keys.at(-1)!] = structuredClone(value);
    }
    // Предложение уже есть в отчёте. Для собственной замены сохраняем проверенное значение,
    // иначе последующую правку того же поля нельзя отличить от принятого решения.
    next = recordDecision(next, row, manual ? "edited" : "accepted", undefined, value as Decision['applied']);
  }
  if (next.dna && next.dna.analysis !== data.dna?.analysis) next.dna.analysisPublic = !!next.dna.analysis?.trim();
  if (!equal(next.book.authors, data.book.authors)) {
    const ids = next.book.authors?.map((name, i) => name === data.book.authors?.[i]
      ? data.book.authorIds?.[i] ?? (i === 0 ? data.book.authorId : null) ?? null : null) ?? [];
    next.book.authorIds = ids;
    next.book.authorId = ids[0] ?? null;
  }
  if (next.book.series && next.book.series.name !== data.book.series?.name) next.book.series.id = null;
  if (next.book.title !== data.book.title && data.book.title && !data.locks?.some(key => intersects(key, "book.alternateTitles"))) {
    next.book.alternateTitles = [...new Set([...data.book.alternateTitles ?? [], data.book.title])];
  }
  next.omissions = next.omissions?.filter(item => !replacements.some(({ row }) => overlaps(item.path, row.path) || overlaps(row.path, item.path)) || currentOmission(next, item.path));
  validateLinks(next, data);
  const final = buildReviewSnapshot(bookId, next, [], "check");
  const invalid = validateInput(7, final);
  if (invalid.length) throw new Error(invalid.map(e => `${e.path}: ${explainError(e.message)}`).join("; "));
  return withReviewProgress(next, bookId);
}

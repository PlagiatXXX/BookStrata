import type { EditorialPayload } from "../../modules/admin-books/editorialDraft.schema.js";
import type { Decision, Report, ReviewRow } from "./overview.js";
import type { ReviewRecord } from "./reviewSnapshot.js";
import { overlaps } from "./groups.js";
import { equal } from "./review.js";

type Chain = NonNullable<EditorialPayload["contextChain"]>;
type Snapshot = ReviewRecord["snapshot"];
type Result = Report["review"][number];

export interface FactReview {
  index: number;
  path: string;
  item: Chain[number];
  issues: ReviewRow[];
  verified: boolean;
}

// Только проверенная замена целого факта, а не произвольная правка или решение «оставить».
export function isFactCorrection(issue: Result["issues"][number]) {
  const proposed = issue.proposed as Chain[number] | null;
  return issue.status === "error" && /^contextChain\[\d+\]$/.test(issue.path) && proposed && !proposed.quoteKind
    && !equal(proposed, issue.current) && Array.isArray(proposed.sources)
    && proposed.sources.some(source => source?.url && issue.sources.some(ref => ref.url === source.url));
}

// Снимки и решения неизменяемы: на текущие индексы переводятся только пути представления.
export function matchContextChain(previous: Snapshot, now: Snapshot, result?: Result, decisions?: Decision[]) {
  const before = previous.card[3]!.contextChain as Chain;
  const current = now.card[3]!.contextChain as Chain;
  const corrected = new Set<string>();
  const expected = before.map((item, index) => {
    const path = `contextChain[${index}]`;
    if (item.quoteKind || !decisions?.some(d => d.path === path && d.action === "accepted")) return item;
    if (previous.focus.length && !previous.focus.some(p => overlaps(path, p))) return item;
    const issues = result?.issues.filter(row => overlaps(row.path, path));
    const issue = issues?.length === 1 ? issues[0] : undefined;
    if (!issue || !isFactCorrection(issue) || !equal(issue.current, item)
      || !current.some(fact => equal(fact, issue.proposed)) || current.some(fact => equal(fact, item))) return item;
    corrected.add(path);
    return issue.proposed as Chain[number];
  });
  const unchanged = equal(expected, current);
  const ambiguous = new Set<string>();
  const positions = expected.map((item, index) => {
    if (unchanged) return index;
    // При неоднозначном совпадении не приписываем соседу результат проверки дубликата.
    const matches = current.flatMap((other, i) => equal(item, other) ? [i] : []);
    if (matches.length === 1 && !expected.some((other, i) => i !== index && equal(item, other))) return matches[0]!;
    const path = `contextChain[${index}]`;
    if (previous.focus.some(p => overlaps(p, path) || overlaps(path, p))) {
      for (const i of matches) ambiguous.add(`contextChain[${i}]`);
    }
    return -1;
  });
  function remap(path: string) {
    const match = /^contextChain\[(\d+)\]/.exec(path);
    if (!match) return path;
    const index = positions[Number(match[1])];
    if (index === undefined || index < 0) return;
    return `contextChain[${index}]${path.slice(match[0].length)}`;
  }
  const changed = current.flatMap((_, i) => positions.includes(i) ? [] : [`contextChain[${i}]`]);
  if (before.some(item => item.quoteKind) && !current.some(item => item.quoteKind)) changed.push("contextChain");
  return { remap, changed, corrected, ambiguous };
}

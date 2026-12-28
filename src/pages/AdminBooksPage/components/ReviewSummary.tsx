import { statuses, type ReviewRow } from "../editorial/review";
import { decisionState, filters, type ReviewFilter } from "../editorial/reviewList";
import { EditorialNotes } from "./EditorialNotes";

interface Props {
  rows: ReviewRow[];
  full: boolean;
  verified: number;
  total: number;
  alerts: string[];
  filter: ReviewFilter;
  change: (filter: ReviewFilter) => void;
}

export function ReviewSummary({ rows, full, verified, total, alerts, filter, change }: Props) {
  const counts = new Map<ReviewRow["status"], number>();
  const decisions = { all: rows.length, open: 0, deferred: 0, done: 0 };
  for (const row of rows) {
    counts.set(row.status, (counts.get(row.status) ?? 0) + 1);
    decisions[decisionState(row)]++;
  }
  return <div className="space-y-3 border-t border-[var(--ink-1)]/20 pt-5 tabular-nums">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="text-xl font-semibold">Итоговая проверка</h2>
      <p className="text-sm text-[var(--ink-1)]">{full ? "Полный отчёт" : "Выборочный отчёт"} · Без замечаний: {verified} из {total}</p>
    </div>
    {!!rows.length && <>
      <div>
        <p className="font-medium">Рассмотрено {decisions.done} из {rows.length}</p>
        <progress aria-label="Рассмотрено замечаний" className="mt-2 block h-2 w-full overflow-hidden rounded-full accent-[var(--collection-primary)]"
          value={decisions.done} max={rows.length} />
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {[...counts].map(([key, count]) => <span key={key}>{statuses[key]}: {count}</span>)}
      </div>
    </>}
    <EditorialNotes messages={alerts} section="review" />
    {!!rows.length && <div role="group" aria-label="Фильтр замечаний" className="flex flex-wrap gap-1 border-t border-[var(--ink-1)]/20 pt-3">
      {(Object.keys(filters) as ReviewFilter[]).map(key => <button key={key} type="button" aria-pressed={filter === key}
        className="min-h-10 cursor-pointer rounded-lg px-3 text-sm font-medium hover:bg-[var(--ink-1)]/10 aria-pressed:bg-[var(--collection-primary)] aria-pressed:text-[var(--collection-on-primary)]"
        onClick={() => change(key)}>{filters[key]} <span aria-hidden="true" className="ml-1">{decisions[key]}</span></button>)}
    </div>}
  </div>;
}

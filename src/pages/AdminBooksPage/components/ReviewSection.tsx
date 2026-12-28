import type { ReactNode } from "react";
import type { EditorialPayload } from "@/lib/adminBooksApi";
import { pluralize } from "@/lib/plural";
import { statuses, type reviewOverview, type ReviewRow } from "../editorial/review";
import { checkedFields, titles } from "../editorial/reviewFields";
import { decisionState, issueGroups, type ReviewFilter } from "../editorial/reviewList";
import { secondary } from "./EditorialControls";

interface Props {
  data: EditorialPayload;
  section: ReturnType<typeof reviewOverview>["sections"][number];
  rows: ReviewRow[];
  filter: ReviewFilter;
  select: () => void;
  children: (row: ReviewRow) => ReactNode;
}

export function ReviewSection({ data, section, rows, filter, select, children }: Props) {
  const { root, checked, status } = section;
  const visible = (row: ReviewRow) => filter === "all" || decisionState(row) === filter;
  const shown = rows.filter(visible);
  return <details hidden={filter !== "all" && !shown.length} open={shown.length > 0} className="min-w-0 border-t border-[var(--ink-1)]/20">
    <summary className="cursor-pointer py-4 font-semibold">{titles[root]} <span className="text-sm font-normal text-[var(--ink-1)]">· {statuses[status]} · {shown.length}</span></summary>
    {!!checked.length && <details className="mb-3 text-sm text-[var(--ink-1)]">
      <summary className="cursor-pointer py-2">Проверенные поля · {checked.length}</summary>
      <dl className="space-y-2 pb-2">
        {[...checkedFields(section.checkedRevisions, data)].map(([group, fields]) => <div key={group}>
          <dt className={group ? "font-medium text-[var(--ink-0)]" : "sr-only"}>{group || titles[root]}</dt>
          <dd>{fields.join(", ")}</dd>
        </div>)}
      </dl>
    </details>}
    {shown.some(row => !row.decision) && <button type="button" className={`${secondary} mb-3 whitespace-normal!`} onClick={select}>Выбрать исправления раздела</button>}
    {issueGroups(rows, data).map(group => {
      const count = group.rows.filter(visible).length;
      const heading = group.name && count > 1 ? `${group.name} · ${count} ${pluralize(count, ["связанное замечание", "связанных замечания", "связанных замечаний"])}` : undefined;
      // Не размонтируем формы при переключении фильтра: в них может быть несохранённый текст.
      return <div key={group.key} hidden={!count} role={heading ? "group" : undefined} aria-label={heading}
        className={heading ? "my-3 border-l-2 border-[var(--collection-primary)] pl-3 sm:pl-5" : undefined}>
        {heading && <h3 className="pb-3 font-semibold">{heading}</h3>}
        {group.rows.map(row => <div key={row.key} hidden={!visible(row)}>{children(row)}</div>)}
      </div>;
    })}
  </details>;
}

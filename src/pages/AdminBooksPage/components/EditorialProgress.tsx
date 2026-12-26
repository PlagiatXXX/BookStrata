import { Check, CircleAlert, Minus } from "lucide-react";
import type { EditorialPayload } from "@/lib/adminBooksApi";
import { dnaCount, isFinished, sections, statuses, titles, type Section } from "../editorial/progress";

interface Props {
  data: EditorialPayload;
  active: Section;
  onSelect: (section: Section) => void;
}

export function EditorialProgress({ data, active, onSelect }: Props) {
  const done = sections.filter(key => isFinished(data.progress[key])).length;
  return (
    <nav aria-label="Разделы книги" className="lg:sticky lg:top-24 lg:self-start">
      <div className="mb-2 flex items-center justify-between text-sm text-[var(--ink-1)] lg:mb-4 lg:px-2">
        <span>Подготовка карточки</span><span className="tabular-nums">{done} из 7</span>
      </div>
      <div className="mb-5 hidden h-1 rounded-full bg-[var(--ink-1)]/20 lg:block">
        <div className="h-full rounded-full bg-[var(--collection-primary)]" style={{ width: `${done / 7 * 100}%` }} />
      </div>
      <select aria-label="Перейти к разделу" value={active} onChange={e => onSelect(e.target.value as Section)}
        className="w-full min-w-0 truncate rounded-lg border border-[var(--ink-1)]/30 bg-[var(--bg-1)] p-3 text-base lg:hidden">
        {sections.map((key, index) => <option key={key} value={key}>{index + 1}. {titles[key]} · {statuses[data.progress[key]]}</option>)}
      </select>
      <ol className="hidden space-y-1 lg:block">
        {sections.map((key, index) => {
          const status = data.progress[key];
          const Icon = status === "processed" ? Check : status === "not_applicable" ? Minus : status === "attention" ? CircleAlert : null;
          return (
            <li key={key}>
              <button type="button" onClick={() => onSelect(key)} aria-current={key === active ? "step" : undefined}
                className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-[var(--ink-1)]/10 aria-[current=step]:bg-[var(--collection-primary)]/10 aria-[current=step]:text-[var(--collection-primary)]">
                <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full border border-current/35 text-sm">
                  {Icon ? <Icon size={16} /> : index + 1}
                </span>
                <span>
                  <span className="block text-[15px] font-medium">{titles[key]}</span>
                  <span className={status === "attention" ? "text-sm text-[var(--collection-primary)]" : "text-sm text-[var(--ink-1)]"}>
                    {statuses[status]}{key === "dna" && ` · ${dnaCount(data)}/6`}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

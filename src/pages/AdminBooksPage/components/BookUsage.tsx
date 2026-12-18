import { ChevronDown, ChevronUp } from "lucide-react";
import type { AdminBookUsage } from "@/lib/adminBooksApi";
import {
  BOOK_USAGE_COLLAPSED_KEY,
  usePersistedCollapse,
} from "./usePersistedCollapse";

export function BookUsage({ usage }: { usage: AdminBookUsage }) {
  const { createdBy } = usage;
  const [collapsed, setCollapsed] = usePersistedCollapse(
    BOOK_USAGE_COLLAPSED_KEY,
    true,
  );
  const counts = [
    ["Владельцы полок", usage.shelfUsers],
    ["Владельцы тир-листов", usage.tierListUsers],
    ["Уникальные пользователи", usage.uniqueUsers],
    ["Оценки", usage.ratings],
  ] as const;

  return (
    <div className="mb-5 rounded-lg border border-(--ink-3) bg-(--bg-0) text-sm text-(--ink-1)">
      <button
        type="button"
        onClick={() => setCollapsed((prev) => !prev)}
        aria-expanded={!collapsed}
        aria-controls="book-usage-panel"
        className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-(--bg-1)"
      >
        <span className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-(--ink-1)">
            Использование книги
          </span>
          <span className="text-xs text-(--ink-2)">
            {createdBy ? `первым добавил ${createdBy.username}` : "первым добавил: нет данных"}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-xs text-(--ink-1)">
          {collapsed ? "Развернуть" : "Свернуть"}
          {collapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
        </span>
      </button>

      <div
        id="book-usage-panel"
        hidden={collapsed}
        className="border-t border-(--ink-3)/50 p-3"
      >
        <dl className="grid grid-cols-2 gap-3 text-sm text-(--ink-1) sm:grid-cols-4">
          <div className="col-span-full flex flex-wrap gap-x-2">
            <dt>Первым добавил</dt>
            <dd className="min-w-0 break-words text-(--ink-0)">
              {createdBy ? (
                <a
                  href={`/users/${createdBy.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-(--accent-main) underline underline-offset-2"
                >
                  {createdBy.username}
                </a>
              ) : (
                "Нет данных"
              )}
            </dd>
          </div>
          {counts.map(([label, count]) => (
            <div key={label} className="flex flex-col justify-between gap-1">
              <dt className="text-xs">{label}</dt>
              <dd className="font-semibold text-(--ink-0) tabular-nums">{count}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

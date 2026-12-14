import type { AdminBookUsage } from "@/lib/adminBooksApi";

export function BookUsage({ usage }: { usage: AdminBookUsage }) {
  const { createdBy } = usage;
  const counts = [
    ["Владельцы полок", usage.shelfUsers],
    ["Владельцы тир-листов", usage.tierListUsers],
    ["Уникальные пользователи", usage.uniqueUsers],
    ["Оценки", usage.ratings],
  ] as const;

  return (
    <dl className="mb-5 grid grid-cols-2 gap-3 rounded-lg border border-(--ink-3) bg-(--bg-0) p-3 text-sm text-(--ink-1) sm:grid-cols-4">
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
  );
}

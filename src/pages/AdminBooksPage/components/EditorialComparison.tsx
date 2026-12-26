import type { EditorialPayload } from "@/lib/adminBooksApi";
import { primary, secondary } from "./EditorialControls";

const labels: Record<string, string> = {
  book: "Паспорт", title: "Название", authors: "Авторы", description: "Описание", genre: "Жанр",
  cover: "Обложка", guide: "Гид", dna: "ДНК", contextChain: "Факты", insights: "Смысловые блоки",
  characters: "Персонажи", name: "Имя", notes: "Заметки", progress: "Прогресс", sources: "Источники",
  reviews: "Проверки", edition: "Издание", year: "Год", text: "Текст", locks: "Защита полей",
};

interface Difference { path: string; local: unknown; remote: unknown }

function differences(local: unknown, remote: unknown, path = ""): Difference[] {
  if (local === remote) return [];
  if (local && remote && typeof local === "object" && typeof remote === "object" && Array.isArray(local) === Array.isArray(remote)) {
    const keys = new Set([...Object.keys(local), ...Object.keys(remote)]);
    return [...keys].flatMap(key => differences(
      Object.hasOwn(local, key) ? Reflect.get(local, key) : undefined,
      Object.hasOwn(remote, key) ? Reflect.get(remote, key) : undefined,
      Array.isArray(local) ? `${path} №${Number(key) + 1}` : [path, labels[key] ?? key].filter(Boolean).join(" · "),
    ));
  }
  return [{ local, remote, path }];
}

function display(value: unknown) {
  if (value === undefined) return "Нет поля";
  if (value === null || value === "") return "Пусто";
  if (typeof value === "string") return value;
  return JSON.stringify(value, null, 2);
}

interface Props {
  local: EditorialPayload;
  remote: EditorialPayload;
  keepLocal: () => void;
  useRemote: () => void;
  cancel: () => void;
}

export function EditorialComparison({ local, remote, keepLocal, useRemote, cancel }: Props) {
  const changes = differences(local, remote);
  return (
    <section className="mx-auto max-w-5xl space-y-5 p-4 sm:p-8">
      <h1 className="text-2xl font-semibold">Сравнение версий</h1>
      <p className="text-[var(--ink-1)]">Если оставить свою версию, следующая запись заменит серверный черновик целиком. Открытие сохранённой версии удалит местные правки.</p>
      {!changes.length && <p>В данных нет отличий.</p>}
      {changes.map(row => <div key={row.path} className="border-t border-[var(--ink-1)]/30 pt-4">
        <h2 className="mb-2 font-semibold">{row.path}</h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          {(["local", "remote"] as const).map(side => <div key={side} className="min-w-0 rounded-lg bg-[var(--bg-1)] p-3">
            <dt className="mb-2 text-sm text-[var(--ink-1)]">{side === "local" ? "Моя версия" : "На сервере"}</dt>
            <dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">{display(row[side])}</dd>
          </div>)}
        </dl>
      </div>)}
      <div className="flex flex-wrap gap-3">
        <button type="button" className={primary} onClick={keepLocal}>Оставить мою версию</button>
        <button type="button" className={secondary} onClick={useRemote}>Открыть сохранённую версию</button>
        <button type="button" className={secondary} onClick={cancel}>К редактированию</button>
      </div>
    </section>
  );
}

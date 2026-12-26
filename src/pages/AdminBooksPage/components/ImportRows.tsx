import { kinds, missingSource, type Comparison } from "../editorial/compare";
import { axes } from "../editorial/progress";
import { secondary } from "./EditorialControls";

const labels: Record<string, string> = {
  ...axes, title: "Название", authors: "Авторы", originalTitle: "Оригинальное название", tags: "Теги", service: "Служебные проверки",
  genre: "Жанр", genreReason: "Обоснование жанра", edition: "Издание", series: "Цикл и номер", contents: "Состав сборника",
  description: "Описание", ratings: "Внешние оценки", firstYear: "Год первой публикации", firstVolumeYear: "Год первого тома",
  serialYears: "Годы публикации", short_hook: "Вводная фраза", howToRead: "Как читать", likes: "Кому понравится",
  friction: "Что может помешать", before: "Что знать до чтения", analysis: "Анализ", characters: "Персонажи и связи",
  contextChain: "Факты и цитата", alerts: "Замечания", sources: "Источники", omissions: "Причины пропусков",
  terms: "Термины", frameworks: "Подходы", practices: "Практики", evidence: "Доказательства", questions: "Вопросы",
  value: "Оценка", reason: "Основание", level: "Достоверность", text: "Текст", name: "Имя", number: "Номер",
  quoteKind: "Вид цитаты", role: "Роль", aliases: "Варианты имени", privateAliases: "Служебные имена", relations: "Связи",
  to: "К кому", label: "Связь", quote: "Цитата", source: "Источник", url: "Ссылка", place: "Место", scope: "Охват",
  year: "Год", format: "Формат", pages: "Страниц", publisher: "Издательство", translators: "Переводчики", isbn: "ISBN",
};

export function Value({ value }: { value: unknown }) {
  if (value == null || value === "" || (Array.isArray(value) && !value.length)) return <span className="text-[var(--ink-1)]">Пусто</span>;
  if (Array.isArray(value)) return <ol className="list-decimal space-y-2 pl-5">{value.map((item, i) => <li key={i}><Value value={item} /></li>)}</ol>;
  if (typeof value === "object") return <dl className="space-y-1">{Object.entries(value).map(([key, val]) => (
    <div key={key}><dt className="inline text-[var(--ink-1)]">{labels[key] ?? key}: </dt><dd className="inline"><Value value={val} /></dd></div>
  ))}</dl>;
  return <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">{String(value)}</span>;
}

interface Props {
  result: Comparison;
  selected: string[];
  toggle: (path: string) => void;
  correct: (path: string) => void;
  keepProtected: (paths: string[]) => void;
}

export function ImportRows({ result, selected, toggle, correct, keepProtected }: Props) {
  return <div className="divide-y divide-[var(--ink-1)]/20">
    {Object.entries(kinds).map(([kind, title]) => {
      const rows = result.rows.filter(row => row.kind === kind);
      return <details key={kind} open={kind !== "same" && rows.length > 0}>
        <summary className="cursor-pointer py-3 font-medium"><span>{title}</span> · {rows.length}</summary>
        {rows.map(({ path, current, value, protectedPaths, replaceWhole }) => {
          const blocked = missingSource(result, path, selected);
          const label = labels[path.split(".").at(-1)!] ?? path;
          return <div key={path} className="mb-3 space-y-3 rounded-lg bg-[var(--bg-1)] p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex min-w-0 items-center gap-2 font-medium">
                {kind !== "invalid" && kind !== "same" && <input type="checkbox" checked={selected.includes(path)} disabled={blocked}
                  aria-label={kind === "locked" ? `Заменить защищённое поле ${path}` : `Применить ${path}`} onChange={() => toggle(path)} />}
                {kind === "locked" ? `Заменить защищённое поле: ${label}` : label}
              </label>
              {value !== undefined && kind !== "same" && <button type="button" className={secondary} aria-label={`Исправить ${path}`} onClick={() => correct(path)}>Исправить</button>}
            </div>
            {blocked && <p className="text-sm">Сначала выберите источники из этого ответа.</p>}
            {replaceWhole && <p className="text-sm">Издание отличается. Если выбрать его, все реквизиты прежнего выпуска будут заменены, включая пустые поля.</p>}
            {kind === "locked" && !!protectedPaths?.length && !protectedPaths.includes(path) && <div className="space-y-2">
              <p className="text-sm">Закреплено: {protectedPaths.join(", ")}</p>
              {!replaceWhole && !path.startsWith("dna.") && path !== "book.series" && <button type="button" className={`${secondary} whitespace-normal!`} onClick={() => keepProtected(protectedPaths)}>
                Оставить закреплённые значения
              </button>}
            </div>}
            <div className="grid min-w-0 gap-4 text-sm leading-relaxed sm:grid-cols-2">
              <div className="min-w-0"><div className="mb-1 text-[var(--ink-1)]">В черновике</div><Value value={current} /></div>
              {kind !== "same" && <div className="min-w-0"><div className="mb-1 text-[var(--ink-1)]">В ответе</div><Value value={value} /></div>}
            </div>
          </div>;
        })}
      </details>;
    })}
  </div>;
}

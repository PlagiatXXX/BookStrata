import { useState } from "react";
import { Copy, Check, ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import type { SeriesRole } from "@/lib/seriesRoles";

const PROMPT_ROLE_LABEL: Record<Exclude<SeriesRole, "main">, string> = {
  sequel: "сиквел",
  prequel: "приквел",
  spin_off: "спин-офф",
  standalone: "самостоятельная книга",
  side_story: "побочная история",
};

export interface SeriesPromptBook {
  title: string;
  seriesOrder: number | null;
  seriesRole?: SeriesRole;
  publishedYear: number | null;
  genre: string | null;
}

interface SeriesDescriptionPromptProps {
  name: string;
  authorName: string | null;
  books: SeriesPromptBook[];
  isLoadingBooks?: boolean;
}

function formatOrder(order: number): string {
  return Number.isInteger(order) ? String(order) : String(order).replace(".", ",");
}

// eslint-disable-next-line react-refresh/only-export-components -- хелпер используется тестом, не компонент
export function buildSeriesDescriptionPrompt(params: {
  name: string;
  authorName: string | null;
  books: SeriesPromptBook[];
}): string {
  const seriesName = params.name.trim() || "Без названия";
  const author = params.authorName?.trim() || "не указан";

  const booksBlock =
    params.books.length > 0
      ? params.books
          .map((book, idx) => {
            const num =
              book.seriesOrder != null ? `№${formatOrder(book.seriesOrder)}` : `${idx + 1}.`;
            const role =
              book.seriesRole && book.seriesRole !== "main"
                ? ` (${PROMPT_ROLE_LABEL[book.seriesRole]})`
                : "";
            const meta = [
              book.publishedYear ? `${book.publishedYear} г.` : null,
              book.genre || null,
            ]
              .filter(Boolean)
              .join(", ");
            return `- ${num} «${book.title}»${role}${meta ? ` — ${meta}` : ""}`;
          })
          .join("\n")
      : "пока не привязаны (опирайся только на достоверные факты о цикле; если чего-то не знаешь наверняка — не додумывай и не сообщай о пробеле в данных)";

  return `Ты — редактор книжного каталога BookStrata. Напиши живое и информативное описание книжного цикла для страницы серии и SEO-сниппета.

Цикл: «${seriesName}»
Автор: ${author}
Книги в цикле (${params.books.length}):
${booksBlock}

ПРАВИЛА ДОСТОВЕРНОСТИ (СТРОГО):
- Опирайся только на список книг выше и факты о цикле, в которых уверен на 100%.
- НЕ выдумывай имена персонажей, города/локации, сюжетные повороты, награды, приквелы, спин-оффы или количество томов.
- Если чего-то о сюжете, персонажах или устройстве цикла не знаешь наверняка — просто опусти это: не пиши о пробеле и не сообщай читателю о своём незнании. Заполняй текст только проверяемыми фактами из списка выше: названием, автором, жанрами, годами, числом томов и порядком книг.
- ЗАПРЕТ НА НЕУВЕРЕННОСТЬ В ТЕКСТЕ: не используй оговорки вида «по имеющимся данным», «нельзя достоверно определить», «точно неизвестно», «возможно», «вероятно», «судя по всему», «по-видимому» и любые другие формулировки сомнения. Не пиши мета-комментарии о неполноте данных — готовый текст обязан звучать как завершённая редакционная справка, а не как рассуждение о том, что тебе известно или неизвестно.
- Про порядок чтения пиши строго по фактам (по нумерации и годам из списка; приквелы упоминай только если они есть в списке или точно известны).

ТРЕБОВАНИЯ К СТИЛЮ:
1. Объём: 2–3 ёмких предложения (около 280–450 символов), без воды, канцелярита и спойлеров концовок.
2. Первое предложение (до ~160–180 символов): сразу передаёт жанр/аудиторию, автора и достоверную суть истории (оно пойдёт в SEO-сниппет).
3. Второе/третье предложение: практическая рекомендация, в каком порядке лучше читать (по нумерации из списка). Характеристику устройства цикла («единый сквозной сюжет» или «отдельные истории») давай только если точно известно; если неизвестно — опусти её вовсе и вместо неё укажи только проверяемое: число томов, годы выхода, жанры или названия книг по порядку.
4. Пиши естественным русским языком, без вводных штампов («Добро пожаловать в мир…», «В данном цикле…»), без markdown-разметки и внешних кавычек вокруг всего текста.

ОБРАЗЕЦ ИДЕАЛА (только как эталон стиля и ритма — не переноси отсюда детали и не выдумывай локации/персонажей, если не уверен в них):
Романтическая young adult серия Эстель Маскейм (Did I Mention I Love You?), рассказывающая о сложных отношениях сводных брата и сестры Иден и Тайлера — от жаркого лета в Санта-Монике до Нью-Йорка и новых жизненных выборов. Части тесно связаны единой историей взросления, поэтому читать цикл стоит строго по порядку — начиная с первого тома.

Верни ТОЛЬКО готовый текст описания для вставки на сайт.`;
}

export function SeriesDescriptionPrompt({
  name,
  authorName,
  books,
  isLoadingBooks = false,
}: SeriesDescriptionPromptProps) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const prompt = buildSeriesDescriptionPrompt({ name, authorName, books });

  const handleCopy = async () => {
    await navigator.clipboard.writeText(prompt);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="rounded-lg border border-gray-700 bg-gray-900/70">
      <div className="flex items-center gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex flex-1 items-center gap-2 text-left text-xs font-medium text-gray-200 hover:text-white transition-colors rounded px-1 py-0.5 -ml-1 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-400 shrink-0" />
          <span>
            AI-промпт для описания цикла
            {isLoadingBooks ? " (загрузка книг…)" : books.length > 0 ? ` (${books.length} кн.)` : ""}
          </span>
          <span className="ml-auto text-gray-400">
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
        </button>

        <button
          type="button"
          onClick={handleCopy}
          disabled={isLoadingBooks}
          aria-label="Скопировать AI-промпт"
          className="flex shrink-0 items-center gap-1 rounded px-2 py-1 text-xs font-medium text-amber-300 hover:bg-amber-400/10 disabled:opacity-50 transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" />
              Скопировано
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Копировать
            </>
          )}
        </button>
      </div>

      {expanded && (
        <div className="border-t border-gray-700 px-3 py-2.5">
          <pre className="max-h-52 overflow-auto rounded-md border border-gray-800 bg-black/40 p-2.5 text-[11px] leading-relaxed text-gray-200 font-mono whitespace-pre-wrap">
            {prompt}
          </pre>
        </div>
      )}
    </div>
  );
}

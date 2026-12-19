// src/pages/AdminBooksPage/components/BookInsightsPrompt.tsx
// Шпаргалка-промпт для AI-генерации смысловых блоков книги (bookInsights):
// термины, модели и схемы, практикум, доказательная база, вопросы.
// Разворачивается/сворачивается, копируется одним нажатием (по образцу CharactersPrompt).

import { useEffect, useRef, useState } from "react";
import { Copy, Check, ChevronDown, ChevronUp, Lightbulb } from "lucide-react";

interface BookInsightsPromptProps {
  bookTitle: string;
  bookAuthor: string | null;
  genre: string | null;
  tags: string[];
  description: string | null;
}

function buildBookInsightsPrompt(book: {
  title: string;
  author: string | null;
  genre: string | null;
  tags: string[];
  description: string | null;
}): string {
  return `# ЗАДАНИЕ: Смысловые блоки книги для BookStrata

Ты — литературный эксперт и книжный редактор каталога BookStrata. Твоя задача — подготовить для карточки книги структурированные смысловые блоки: глоссарий терминов, модели и схемы, практикум, оценку доказательной базы и вопросы для размышления.

**Главный приоритет — достоверность. Не выдумывай факты, термины, исследования, источники и цитаты, которых нет в книге или в проверяемых материалах.**

## ВХОДНЫЕ ДАННЫЕ

Книга: «${book.title}»${book.author ? ` — ${book.author}` : ""}
Жанр: ${book.genre ?? "не указан"}
Теги: ${book.tags.length > 0 ? book.tags.join(", ") : "нет"}
Описание: ${book.description?.slice(0, 500) ?? "нет"}

## ОБЯЗАТЕЛЬНЫЕ БЛОКИ

Верни объект со следующими пятью ключами: \`terms\`, \`frameworks\`, \`practices\`, \`evidence\`, \`questions\`.

### terms — глоссарий книги

Массив до 20 объектов. Каждый объект:
- \`term\` — термин из книги (2–120 символов);
- \`definition\` — понятное определение (10–500 символов).

**Без спойлеров:** в глоссарии объясняй только значение термина, понятия или элемента мира. Не пересказывай сюжет, судьбы героев и события книги, не указывай, кому выпал жребий и чем это закончилось.

### frameworks — модели и схемы

Массив до 10 объектов. Каждый объект:
- \`name\` — название модели или схемы (2–120 символов);
- \`essence\` — суть (10–500 символов);
- \`steps\` — массив шагов, от 1 до 8 строк (2–300 символов каждая);
- \`useCase\` — необязательно, когда применить (до 300 символов).

### practices — практикум

Массив до 10 объектов. Каждый объект:
- \`title\` — название практики (2–120 символов);
- \`duration\` — необязательно, длительность (до 80 символов);
- \`steps\` — массив шагов, от 1 до 10 строк (2–300 символов каждая);
- \`effect\` — необязательно, ожидаемый эффект (до 300 символов).

### evidence — доказательная база

Объект или \`null\`, если блок неприменим (например, художественная литература без фактических утверждений). Объект содержит:
- \`strength\` — строго одно из значений: "подтверждено" | "частично подтверждено" | "спорно" | "авторская точка зрения";
- \`summary\` — резюме по существу (10–800 символов), без дисклеймеров о процессе проверки и недостатке данных;
- \`supports\` — массив аргументов «за» (до 10 строк, 2–500 символов);
- \`limitations\` — массив содержательных ограничений самих идей и данных книги (до 10 строк, 2–500 символов), а не оговорок о том, что вам доступна только аннотация или что вы не можете проверить весь текст;
- \`critique\` — массив критики (до 10 строк, 2–500 символов);
- \`sources\` — массив до 10 объектов \`{"title": "...", "url": "https://..."}\` с реально существующими проверяемыми источниками;
- \`checkedAt\` — дата проверки в формате ГГГГ-ММ-ДД.

### questions — вопросы для размышления

Массив до 3 главных вопросов по книге (каждый от 10 до 300 символов). Не более трёх — выбирай самые сильные вопросы для обсуждения.

## ПРАВИЛА ДОСТОВЕРНОСТИ

1. Опирайся только на содержание книги, её аннотацию и проверяемые источники. Не выдумывай факты, термины, исследования, статистику, цитаты, источники, упражнения и практики.
2. Если для блока нет достоверных данных или он неприменим к книге: для \`terms\`, \`frameworks\`, \`practices\`, \`questions\` верни пустой массив \`[]\`; для \`evidence\` верни строго \`null\` (объект или \`null\`, никогда не массив \`[]\`). Не пытайся заполнить все блоки любой ценой.
3. Не приписывай книге идеи, которых в ней нет, и не выдавай предположения за факты.
4. Если книга художественная (роман, повесть, поэзия, фантастика, фэнтези): \`frameworks\` и \`practices\` по умолчанию оставляй пустыми (\`[]\`); \`questions\` можно заполнять, если книга располагает к обсуждению и рефлексии; \`terms\` — только если в книге есть значимые термины, понятия или элементы мира (например, новояз или мир-building фантастики); \`evidence\` — \`null\`, если нет фактических или научных утверждений, требующих доказательной базы. Если ничего не подходит — все блоки пустые: \`terms\`, \`frameworks\`, \`practices\`, \`questions\` — \`[]\`, \`evidence\` — \`null\`.
5. Для книг по психологии и здоровью в \`practices\` и \`evidence\` не давай медицинских рекомендаций: не назначай диагнозы, лечение, препараты и дозировки; формулируй материал как общие идеи и предупреждай, что он не заменяет консультацию специалиста.
6. Если доступен веб-поиск, используй его для проверки источников и фактов; не выдумывай URL.
7. Пиши на русском языке, живым и понятным языком, без канцелярита.
8. **Не пиши в заполняемых блоках мета-дисклеймеры** о процессе работы, источнике данных или недостатке информации — например: «издательская аннотация не раскрывает все фактические утверждения книги», «проверить каждую деталь без полного анализа текста невозможно», «данных недостаточно для полной проверки». Блоки должны содержать только содержательный результат о книге. Если достоверных данных нет — верни пустой массив \`[]\` или \`evidence: null\`, а не заполняй блок общими оговорками.

## ФОРМАТ ОТВЕТА

Ответ — **строго валидный JSON**-объект без Markdown-обёрток, комментариев, вводных фраз и пояснений за пределами JSON.

Структура:

{
  "terms": [
    { "term": "Термин", "definition": "Определение без спойлеров" }
  ],
  "frameworks": [
    { "name": "Модель", "essence": "Суть", "steps": ["Шаг 1", "Шаг 2"], "useCase": "Когда применить" }
  ],
  "practices": [
    { "title": "Практика", "duration": "15 минут", "steps": ["Шаг 1"], "effect": "Эффект" }
  ],
  "evidence": {
    "strength": "частично подтверждено",
    "summary": "Краткое резюме доказательной базы.",
    "supports": ["Аргумент за"],
    "limitations": ["Ограничение"],
    "critique": ["Критика"],
    "sources": [{ "title": "Название источника", "url": "https://example.com/source" }],
    "checkedAt": "2026-01-01"
  },
  "questions": ["Вопрос для размышления?"]
}

Для неприменимых блоков \`terms\`, \`frameworks\`, \`practices\`, \`questions\` используй пустые массивы \`[]\`. Для \`evidence\` в этом случае используй \`null\` — массив \`[]\` для \`evidence\` недопустим.`;
}

export function BookInsightsPrompt({
  bookTitle,
  bookAuthor,
  genre,
  tags,
  description,
}: BookInsightsPromptProps) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const prompt = buildBookInsightsPrompt({
    title: bookTitle,
    author: bookAuthor,
    genre,
    tags,
    description,
  });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Игнорируем ошибку доступа к буферу обмена в ограниченном окружении
    }
  };

  return (
    <div className="mt-2 rounded-lg border border-(--ink-3) bg-(--bg-0)">
      <div className="flex items-center gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex flex-1 items-center gap-2 text-left text-sm font-medium text-(--ink-0) hover:bg-(--ink-3)/30 transition-colors rounded px-1 py-0.5 -ml-1 cursor-pointer"
        >
          <Lightbulb className="h-4 w-4 text-amber-400" />
          <span>AI-промпт для смысловых блоков книги</span>
          <span className="ml-auto text-(--ink-2)">
            {expanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
        </button>
        <button
          type="button"
          onClick={handleCopy}
          className="flex shrink-0 whitespace-nowrap items-center gap-1 rounded px-2 py-1 text-xs text-(--accent-main) hover:bg-(--accent-main)/10 transition-colors cursor-pointer"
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
        <div className="border-t border-(--ink-3) px-3 py-3 space-y-2">
          <span className="block text-xs font-semibold text-(--ink-0)">
            Готовый промпт (скопировать → вставить в ChatGPT/Claude)
          </span>
          <pre className="max-h-60 overflow-auto rounded-md border border-(--ink-3) bg-black/30 p-3 text-[11px] leading-relaxed text-(--ink-1) font-mono whitespace-pre-wrap">
            {prompt}
          </pre>
        </div>
      )}
    </div>
  );
}

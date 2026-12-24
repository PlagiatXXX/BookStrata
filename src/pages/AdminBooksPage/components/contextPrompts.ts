// src/pages/AdminBooksPage/components/contextPrompts.ts
// Три промпта для рубрики «За страницами книги» (§1.1–1.3, §2.2–2.3):
//   1) генерация фактов с источниками — JSON-массив ContextChainItem[];
//   2) независимый фактчек этого массива — JSON-отчёт;
//   3) итоговое ревью после исправлений — вердикты + исправленный массив.
// Промпты для описания книги и лонгрида живут отдельно и здесь не дублируются.
import { parseAiJson } from "@/utils/aiJson";
import { BANNED_SOURCE_LABELS, sourcePolicyIssue } from "@/lib/sourcePolicy";
import type { ContextChainItem } from "@/lib/adminBooksApi";
import {
  CONTEXT_FACTS_MAX,
  CONTEXT_SOURCES_MAX,
  QUOTE_ICON,
  countContextFacts,
} from "../../BookPage/contextChain";

/** Метаданные книги, нужные промптам фактов */
export interface PromptBook {
  title: string;
  author: string | null;
  genre: string | null;
  tags: string[];
  description: string | null;
}

/** Иконки рубрики — те же, что в селекте редактора (ContextChainEditor) */
export const CONTEXT_ICON_VALUES = [
  "menu_book",
  "lightbulb",
  "history_edu",
  "movie",
  "flag",
  "groups",
  "fact_check",
  "person",
  "palette",
  "music_note",
  "theater_comedy",
  "public",
  "psychology",
  "forum",
  "newspaper",
  "code",
  "translate",
  "emoji_objects",
] as const;

const BANNED_LIST = BANNED_SOURCE_LABELS.join(", ");

const bookLine = (book: PromptBook) =>
  `«${book.title}»${book.author ? ` — ${book.author}` : ""}`;

const bookFacts = (book: PromptBook) =>
  [
    `Книга: ${bookLine(book)}`,
    `Жанр: ${book.genre ?? "не указан"}`,
    `Теги: ${book.tags.length > 0 ? book.tags.join(", ") : "нет"}`,
    `Описание: ${book.description?.slice(0, 500) ?? "нет"}`,
  ].join("\n");

/** Промпт №1: факты со источниками → JSON-массив для админки (§1.1–1.3, §2.2) */
export function buildFactsPrompt(book: PromptBook): string {
  return `Ты — книжный редактор каталога BookStrata. Собери рубрику «За страницами книги» для карточки.

${bookFacts(book)}

ЗАДАЧА
До ${CONTEXT_FACTS_MAX} фактов и одна необязательная цитата — проверяемые детали, которых нет в аннотации: история создания, прототипы, перевод и цензура, экранизации, судьба издания, замысел, подтверждённый документами.

ПРАВИЛА
1. Только проверяемые сведения. Каждый факт опирается на источник, который ты открыл. Не удалось проверить — не пиши этот факт.
2. Источник — это название и прямая ссылка (http/https), необязательно страница или раздел. От 1 до ${CONTEXT_SOURCES_MAX} источников на факт.
3. Запрещённые площадки — их нельзя ставить в источники: ${BANNED_LIST}. Смотреть при поиске можно, но ссылка в источнике должна вести на официальный материал: издательство, архив, музей, университет, прессу, интервью, документ, официальный сайт.
4. Заголовок называет саму деталь, а не тему. Правильно: «Название придумала Зельда». Неправильно: «История создания романа».
5. Текст факта — 2–4 предложения живым языком, без канцелярита и без пересказа аннотации.
6. Без спойлеров: не раскрывай развязку, тайные личности, гибель, предательство и исход отношений — ни в тексте, ни в заголовке.
7. Догадки и интерпретации без источника не публикуются.
8. Цитата — не больше одной, дословная, с указанием говорящего. Вид цитаты: work (текст произведения), dedication (посвящение), epigraph (эпиграф), author_words (слова автора о книге).
9. Ответ — только валидный JSON-массив, без markdown-обёртки и пояснений до или после.

ФОРМАТ ОТВЕТА
[
  {
    "icon": "history_edu",
    "title": "что именно за деталь",
    "text": "2–4 предложения",
    "sources": [
      { "title": "название источника", "url": "https://…", "place": "с. 7" }
    ]
  },
  {
    "icon": "format_quote",
    "title": "кто говорит и откуда цитата",
    "text": "«дословная цитата»",
    "quoteKind": "work",
    "sources": [{ "title": "название источника", "url": "https://…" }]
  }
]

Допустимые icon: ${CONTEXT_ICON_VALUES.join(", ")}. Поле "place" необязательно.`;
}

/** Сериализация фактов для вставки в промпты — pretty JSON без обёртки */
export function factsToJson(items: ContextChainItem[]): string {
  return JSON.stringify(items, null, 2);
}

/** Плоский список источников «название — ссылка (место)» для отчёта фактчекера */
export function collectSourcesText(items: ContextChainItem[]): string {
  const lines: string[] = [];
  items.forEach((item, itemIndex) => {
    const label = item.title.trim() || `Блок ${itemIndex + 1}`;
    (item.sources ?? []).forEach((source) => {
      const place = source.place?.trim() ? ` (${source.place.trim()})` : "";
      lines.push(`- «${label}»: ${source.title || "без названия"} — ${source.url ?? ""}${place}`);
    });
  });
  return lines.length > 0 ? lines.join("\n") : "- источников нет";
}

/** Промпт №2: независимый фактчек фактов и цитаты → JSON-отчёт */
export function buildFactCheckPrompt(
  book: PromptBook,
  items: ContextChainItem[],
): string {
  return `Ты — независимый фактчекер книжного каталога BookStrata. Проверяешь только рубрику «За страницами книги» — факты и цитату, — а не всю карточку книги. Твоя задача — критически проверить материал, а не переписать его.

Обязательно используй веб-поиск: проверяй каждое утверждение по первоисточникам, а не по памяти и не по предыдущим ответам моделей. Если веб-поиск недоступен — остановись и прямо сообщи об этом, не имитируй проверку.

ВХОДНЫЕ ДАННЫЕ

Книга: ${bookLine(book)}

Проверяемый JSON рубрики (факты и цитата):
${factsToJson(items)}

Источники, на которые опирался автор рубрики, — название и прямая ссылка на каждый:
${collectSourcesText(items)}

ЧТО ПРОВЕРИТЬ

1. Существование каждого источника и соответствие утверждений содержанию источника: ссылка открывается, источник действительно говорит то, что написано в факте.
2. Происхождение цитат: текст дословный, говорящий определён верно, сноски об авторстве учтены, цитата не является пересказом.
3. Неподтверждённые интерпретации: догадки, выданные за авторский замысел, мотивы и факты, которых в источниках нет.
4. Дублирование информации между фактами и повторение аннотации вместо новых сведений.
5. Спойлеры: ключевые повороты, тайные личности, гибель, предательство, исход отношений и развязка не должны раскрываться, включая подписи и заголовки.
6. Противоречия между фактами.
7. Бессодержательные и шаблонные формулировки, выведенные из жанра, а не из материалов конкретной книги.
8. Ссылки на запрещённые площадки (${BANNED_LIST}) — как ошибка: источник нужно заменить на официальный.

ФОРМАТ ОТВЕТА

Верни только валидный JSON, без markdown-обёртки, без вступлений и пояснений до или после.

Структура:
{
  "book": ${JSON.stringify(bookLine(book))},
  "checkedAt": "дата проверки ГГГГ-ММ-ДД",
  "summary": "одно предложение: общий итог проверки",
  "sections": [
    {
      "section": "факты | цитата",
      "status": "confirmed | remark | error | unverified",
      "comment": "что именно подтверждено или что вызвало замечание, со ссылкой на источник"
    }
  ],
  "issues": [
    {
      "field": "заголовок факта или его номер",
      "currentValue": "текущее значение в рубрике",
      "severity": "error | warning",
      "reason": "причина замечания",
      "sourceTitle": "название подтверждающего источника",
      "sourceUrl": "прямая ссылка на источник",
      "suggestedValue": "предлагаемое исправление, только если его удалось подтвердить источником; иначе null",
      "action": "fix | recheck | remove"
    }
  ]
}

Правила исправлений:
- Для каждого замечания указывай факт, причину, ссылку на подтверждение и предлагаемое значение, только если достоверная замена установлена по источнику.
- Если достоверной замены нет — action: "recheck" или "remove" и suggestedValue: null. Не подставляй выдуманное значение.
- Не переписывай всю рубрику и не меняй авторский стиль без необходимости: только точечные правки по конкретным замечаниям.
- Если подтвердить утверждение не удалось — status: "unverified", а не "confirmed".
- Твоё заключение не публикует рубрику и не заменяет решение редактора.`;
}

/** Промпт №3: итоговое ревью отчёта фактчекера → исправленный массив фактов */
export function buildFinalReviewPrompt(
  book: PromptBook,
  items: ContextChainItem[],
  factCheckReport: string,
): string {
  return `Ты — главный редактор книжного каталога BookStrata. Проведи итоговую проверку рубрики «За страницами книги» после фактчека и внеси исправления, которые подтверждаются источниками.

Ты не обязан соглашаться с фактчекером: он тоже может ошибаться. Проверяй спорные утверждения самостоятельно по первоисточникам и оценивай каждое его замечание. Обязательно используй веб-поиск. Если веб-поиск недоступен — остановись и прямо сообщи об этом, не имитируй проверку.

ВХОДНЫЕ ДАННЫЕ

Книга: ${bookLine(book)}

Актуальная рубрика (JSON):
${factsToJson(items)}

Замечания фактчекера (второй этап):
${factCheckReport.trim()}

Редакционные правила BookStrata:
- Достоверность важнее полноты: неподтверждённое утверждение не публикуется, а помечается как непроверенное или убирается.
- Прошлые ответы моделей сами по себе ничего не подтверждают: подтверждение — только первоисточник.
- Цитаты дословны, с определённым говорящим и происхождением.
- Никаких спойлеров: ключевые повороты, тайные личности, гибель, предательство, исход отношений и развязка не раскрываются, включая подписи и заголовки.
- Отсутствие сведений не заполняется типичными характеристиками жанра или правдоподобными догадками.
- Источники: название и прямая ссылка. Запрещённые площадки (${BANNED_LIST}) в источниках не публикуются.
- До ${CONTEXT_FACTS_MAX} фактов и не больше одной цитаты; у факта до ${CONTEXT_SOURCES_MAX} источников.

ЧТО СДЕЛАТЬ

1. По каждому замечанию фактчекера вынеси вердикт: подтверждаешь / не подтверждаешь / частично подтверждаешь — с обоснованием и ссылкой на источник.
2. Внеси только те исправления, которые подтверждены источником; отклонённые правки не применяй.
3. Проверь, что исправления не внесли новых ошибок, противоречий, дублей и спойлеров.
4. Верни итоговый массив фактов в том же формате, что и на входе: именно его редактор вставит в админку.

ФОРМАТ ОТВЕТА

Верни только валидный JSON, без markdown-обёртки, без вступлений и пояснений до или после.

Структура:
{
  "book": ${JSON.stringify(bookLine(book))},
  "checkedAt": "дата проверки ГГГГ-ММ-ДД",
  "verdicts": [
    {
      "issue": "замечание фактчекера дословно или его суть",
      "verdict": "confirmed | rejected | partially_confirmed",
      "comment": "обоснование со ссылкой на источник"
    }
  ],
  "remainingIssues": [
    {
      "field": "заголовок факта",
      "problem": "что осталось неисправленным или появилось нового",
      "sourceTitle": "название источника",
      "sourceUrl": "прямая ссылка на источник"
    }
  ],
  "facts": [
    { "icon": "…", "title": "…", "text": "…", "sources": [{ "title": "…", "url": "https://…" }] }
  ],
  "conclusion": "ready | attention_needed | fix_required | unverified"
}

Расшифровка заключений:
- "ready" — готово к утверждению: существенных замечаний не выявлено.
- "attention_needed" — требует внимания: остались необязательные уточнения.
- "fix_required" — требует исправления: обнаружены существенные ошибки.
- "unverified" — не удалось проверить: недостаточно доступных подтверждений.

Твоё заключение не публикует карточку: окончательное утверждение и публикация остаются за редактором. Согласие моделей само по себе не является доказательством достоверности.`;
}

/** Результат разбора JSON из чата ИИ */
export type ParsedFacts =
  | { items: ContextChainItem[] }
  | { error: string };

const asString = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

/**
 * Разбирает ответ модели в массив блоков рубрики: снимает markdown-обёртку,
 * чистит пустые источники, проверяет лимиты §1.1 и площадки §2.3.
 * Понимает и массив, и объект с полем facts / contextChain / items.
 */
export function parseFactsJson(raw: string): ParsedFacts {
  let parsed: unknown;
  try {
    parsed = parseAiJson(raw);
  } catch {
    return { error: "Не удалось разобрать JSON — вставьте ответ модели целиком" };
  }

  let list: unknown = parsed;
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    const obj = parsed as Record<string, unknown>;
    list = obj.facts ?? obj.contextChain ?? obj.items ?? null;
  }
  if (!Array.isArray(list)) {
    return { error: "Ожидался JSON-массив фактов (или объект с полем facts)" };
  }

  const items: ContextChainItem[] = [];
  for (const [index, entry] of list.entries()) {
    if (!entry || typeof entry !== "object") {
      return { error: `Блок ${index + 1}: ожидался объект` };
    }
    const raw = entry as Record<string, unknown>;
    const icon = asString(raw.icon) || "menu_book";
    const title = asString(raw.title);
    const text = asString(raw.text);
    if (!title && !text) continue;

    const sourcesInput = Array.isArray(raw.sources) ? raw.sources : [];
    const sources: NonNullable<ContextChainItem["sources"]> = [];
    for (const sourceEntry of sourcesInput) {
      if (!sourceEntry || typeof sourceEntry !== "object") continue;
      const source = sourceEntry as Record<string, unknown>;
      const sourceTitle = asString(source.title);
      const url = asString(source.url);
      const place = asString(source.place);
      if (!sourceTitle && !url) continue;
      if (!sourceTitle || !url) {
        return {
          error: `Блок ${index + 1}: у источника нужны и название, и ссылка (§2.2)`,
        };
      }
      if (!/^https?:\/\//i.test(url)) {
        return { error: `Блок ${index + 1}: ссылка источника должна начинаться с http(s)://` };
      }
      const policyIssue = sourcePolicyIssue(url);
      if (policyIssue) {
        return { error: `Блок ${index + 1}: ${policyIssue}` };
      }
      sources.push(place ? { title: sourceTitle, url, place } : { title: sourceTitle, url });
    }

    const quoteKind = raw.quoteKind;
    const isQuote = icon === QUOTE_ICON;
    items.push({
      icon,
      title,
      text,
      ...(sources.length > 0 ? { sources } : {}),
      ...(isQuote
        ? {
            quoteKind:
              quoteKind === "dedication" ||
              quoteKind === "epigraph" ||
              quoteKind === "author_words" ||
              quoteKind === "work"
                ? quoteKind
                : ("work" as const),
          }
        : {}),
    });
  }

  if (items.length === 0) {
    return { error: "В JSON нет ни одного заполненного факта" };
  }
  if (countContextFacts(items) > CONTEXT_FACTS_MAX) {
    return { error: `Не больше ${CONTEXT_FACTS_MAX} фактов и одной цитаты` };
  }
  if (items.filter((item) => item.icon === QUOTE_ICON).length > 1) {
    return { error: "Цитата может быть только одна" };
  }

  return { items };
}

/** Извлекает исправленный массив из ответа этапа 3 (объект с полем facts) */
export function parseReviewJson(raw: string): ParsedFacts {
  return parseFactsJson(raw);
}

/** Заключение этапа 3 — для бейджа в админке */
export function reviewConclusion(raw: string): string | null {
  try {
    const parsed = parseAiJson(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const conclusion = (parsed as Record<string, unknown>).conclusion;
    return typeof conclusion === "string" ? conclusion : null;
  } catch {
    return null;
  }
}

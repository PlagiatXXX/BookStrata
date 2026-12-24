// backend/src/modules/books/contextChain.schema.ts
// Схема рубрики «За страницами книги» (Book.contextChain, Json).
//
// Решения Фёдора от 23.12.2026 (§1.1–1.3, §2.2):
//   • до шести фактов и одна необязательная цитата на книгу — цитата сверх лимита;
//   • у каждого факта есть заголовок, называющий саму деталь;
//   • источник: название и прямой URL обязательны, страница/раздел — одно
//     необязательное поле; источников может быть несколько («Источники (2)»);
//   • цитата имеет вид (из книги / посвящение / эпиграф / слова автора).
//
// Схема — стена валидации: в БД попадает только нормализованный JSON,
// старые блоки без источников остаются валидными (sources необязателен).

import { z } from "zod";
import { sourcePolicyIssue } from "../../lib/sourcePolicy.js";

/** Максимум фактов в рубрике (цитата считается отдельно) */
export const CONTEXT_FACTS_MAX = 6;
/** Максимум источников у одного факта или цитаты */
export const CONTEXT_SOURCES_MAX = 6;
/** Иконка блока-цитаты (историческая константа разметки) */
export const QUOTE_ICON = "format_quote";

/** Виды цитат по §1.3 */
export const QUOTE_KIND_VALUES = [
  "work",
  "dedication",
  "epigraph",
  "author_words",
] as const;

export type QuoteKind = (typeof QUOTE_KIND_VALUES)[number];

const HTTP_URL = /^https?:\/\//i;

function cleanOptional(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().replace(/\s+/g, " ");
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Источник факта или цитаты (§2.2) */
export const contextSourceSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Название источника обязательно")
    .max(200, "Название источника слишком длинное")
    .transform((v) => v.replace(/\s+/g, " ")),
  url: z
    .string()
    .trim()
    .max(1000, "Ссылка на источник слишком длинная")
    .refine(
      (v) => HTTP_URL.test(v),
      "Ссылка источника должна начинаться с http(s)://",
    )
    // §2.3: агрегаторы, магазины и пиратские библиотеки не публикуем
    .refine(
      (v) => sourcePolicyIssue(v) === null,
      "Эту площадку нельзя публиковать как источник (§2.3)",
    ),
  place: z
    .string()
    .trim()
    .max(80, "Страница или раздел слишком длинные")
    .optional()
    .nullable()
    .transform((v) => cleanOptional(v ?? undefined)),
});

export type ContextSourceInput = z.infer<typeof contextSourceSchema>;

/** Один блок рубрики: факт или цитата */
export const contextChainItemSchema = z
  .object({
    icon: z
      .string()
      .trim()
      .min(1, "Иконка блока обязательна")
      .max(64)
      .default("menu_book"),
    title: z.string().trim().max(200, "Заголовок блока слишком длинный").default(""),
    text: z.string().trim().max(4000, "Текст блока слишком длинный").default(""),
    sources: z
      .array(contextSourceSchema)
      .max(CONTEXT_SOURCES_MAX, `Не больше ${CONTEXT_SOURCES_MAX} источников`)
      .optional(),
    quoteKind: z.enum(QUOTE_KIND_VALUES).optional(),
  })
  .transform((item) => {
    const isQuote = item.icon === QUOTE_ICON;
    const sources =
      item.sources && item.sources.length > 0 ? item.sources : undefined;
    return {
      icon: item.icon,
      title: item.title.replace(/\s+/g, " "),
      text: item.text,
      ...(sources ? { sources } : {}),
      // Вид цитаты осмыслен только у блока-цитаты; по умолчанию — «из книги»
      ...(isQuote ? { quoteKind: item.quoteKind ?? "work" } : {}),
    };
  });

export type ContextChainItemInput = z.infer<typeof contextChainItemSchema>;

/** Вся рубрика: до шести фактов и не больше одной цитаты (§1.1) */
export const contextChainSchema = z
  .array(contextChainItemSchema)
  .max(
    CONTEXT_FACTS_MAX + 1,
    `Не больше ${CONTEXT_FACTS_MAX} фактов и одной цитаты`,
  )
  .superRefine((items, ctx) => {
    const quotes = items.filter((i) => i.icon === QUOTE_ICON);
    if (quotes.length > 1) {
      ctx.addIssue({
        code: "custom",
        message: "Цитата может быть только одна",
      });
    }
    const facts = items.filter(
      (i) => i.icon !== QUOTE_ICON && (i.title.length > 0 || i.text.length > 0),
    );
    if (facts.length > CONTEXT_FACTS_MAX) {
      ctx.addIssue({
        code: "custom",
        message: `Не больше ${CONTEXT_FACTS_MAX} фактов`,
      });
    }
  });

/** Пустые блоки (ни заголовка, ни текста) не сохраняем */
export function dropEmptyContextItems(
  items: ContextChainItemInput[],
): ContextChainItemInput[] {
  return items.filter((item) => item.title.length > 0 || item.text.length > 0);
}

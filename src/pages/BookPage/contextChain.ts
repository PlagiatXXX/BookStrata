// src/pages/BookPage/contextChain.ts
// Разбор рубрики «За страницами книги» (Book.contextChain) по правилам §1.1–1.3:
// до шести фактов + одна необязательная цитата. Цитата живёт отдельным блоком
// и в лимит фактов не входит.
import { pluralize } from "@/lib/plural";
import type {
  BookContextChainItem,
  BookSource,
  ContextQuoteKind,
} from "@/lib/bookApi";

/** Иконка блока-цитаты — историческая константа разметки */
export const QUOTE_ICON = "format_quote";

/** Иконка блока «Книга» — такой факт всегда показывается в hero («Факт о книге») */
export const BOOK_ICON = "menu_book";

/** Максимум фактов в рубрике (цитата сверх лимита, §1.1) */
export const CONTEXT_FACTS_MAX = 6;

/** Максимум источников у одного факта или цитаты (§2.2) */
export const CONTEXT_SOURCES_MAX = 6;

export interface SplitContextChain {
  /** Факты в порядке редактора (первый показывается в hero, §9.2) */
  facts: BookContextChainItem[];
  /** Единственная цитата или null */
  quote: BookContextChainItem | null;
}

const isFilled = (item: BookContextChainItem) =>
  Boolean(item?.title?.trim() || item?.text?.trim());

/** Делит блоки рубрики на факты и цитату. Пустые блоки пропускаются. */
export function splitContextChain(
  items: BookContextChainItem[] | null | undefined,
): SplitContextChain {
  if (!Array.isArray(items)) return { facts: [], quote: null };

  const filled = items.filter(
    (item): item is BookContextChainItem =>
      Boolean(item) && typeof item === "object" && isFilled(item),
  );
  const quote = filled.find((item) => item.icon === QUOTE_ICON) ?? null;
  const facts = filled
    .filter((item) => item.icon !== QUOTE_ICON)
    .slice(0, CONTEXT_FACTS_MAX);

  return { facts, quote };
}

/**
 * Делит факты на hero-факт и остальные. Блок «Книга» (BOOK_ICON)
 * поднимается в hero с любой позиции — он и есть «Факт о книге» (§9.2);
 * если такого блока нет, в hero идёт первый факт. Остальные факты
 * сохраняют порядок редактора и в рубрике не дублируются.
 */
export function splitHeroFact(facts: BookContextChainItem[]): {
  heroFact: BookContextChainItem | null;
  restFacts: BookContextChainItem[];
} {
  const bookIdx = facts.findIndex((fact) => fact.icon === BOOK_ICON);
  const heroIdx = bookIdx >= 0 ? bookIdx : 0;
  const heroFact = facts[heroIdx] ?? null;
  if (!heroFact) return { heroFact: null, restFacts: [] };
  return {
    heroFact,
    restFacts: facts.filter((_, idx) => idx !== heroIdx),
  };
}

/** Сколько в рубрике фактов (цитата не считается, пустые блоки тоже) */
export function countContextFacts(items: BookContextChainItem[]): number {
  return items.filter(
    (item) =>
      item.icon !== QUOTE_ICON && (item.title.trim() || item.text.trim()),
  ).length;
}

/** Источники факта: только записи с названием и ссылкой (§2.2) */
export function validSources(
  sources: BookSource[] | null | undefined,
): BookSource[] {
  if (!Array.isArray(sources)) return [];
  return sources.filter(
    (s) => Boolean(s) && Boolean(s.title?.trim()) && Boolean(s.url?.trim()),
  );
}

/** Подпись раскрывашки: «Источник» или «Источники (2)» (§2.1) */
export function sourcesLabel(count: number): string {
  if (count <= 1) return "Источник";
  return `Источники (${count})`;
}

const QUOTE_BASE: Record<ContextQuoteKind, string> = {
  work: "",
  dedication: "Посвящение автора",
  epigraph: "Эпиграф к роману",
  author_words: "Из интервью",
};

export interface QuoteCaptionContext {
  bookTitle: string;
  bookAuthor?: string | null;
}

/**
 * Подпись под цитатой по §1.3:
 *   из книги → «Из книги «Название»»;
 *   посвящение → «Посвящение автора»;
 *   эпиграф → «Эпиграф к роману · Автор эпиграфа»;
 *   слова автора → «Имя автора · Из интервью».
 * `title` блока-цитаты используется как атрибуция (автор эпиграфа, интервьюер).
 */
export function quoteCaption(
  quote: BookContextChainItem,
  context: QuoteCaptionContext,
): string {
  const kind = quote.quoteKind ?? "work";
  const attribution = quote.title?.trim();

  if (kind === "work") {
    const base = `Из книги «${context.bookTitle}»`;
    // Атрибуция, повторяющая название книги, ничего не добавляет
    return attribution && attribution !== context.bookTitle
      ? `${base} · ${attribution}`
      : base;
  }

  if (kind === "author_words") {
    const author = context.bookAuthor?.trim();
    return author ? `${author} · Из интервью` : QUOTE_BASE.author_words;
  }

  const base = QUOTE_BASE[kind];
  // «Посвящение автора» в title не должно превращаться в «Посвящение автора · Посвящение автора»
  return attribution && attribution !== base ? `${base} · ${attribution}` : base;
}

/** Склонённая подпись ссылки «Ещё N фактов о книге» (§9.2) */
export function moreFactsLabel(count: number): string {
  return `Ещё ${count} ${pluralize(count, ["факт", "факта", "фактов"])} о книге`;
}

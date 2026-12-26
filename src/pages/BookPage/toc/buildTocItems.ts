// src/pages/BookPage/toc/buildTocItems.ts
// Оглавление страницы книги (спецификация §1): чистый список пунктов
// в том же порядке, что и разделы на странице. Правила:
// — пункт появляется только если раздел реально отрендерится;
// — «Отзывы и обсуждение» есть всегда (решение 24.12), даже при нуле отзывов;
// — счётчики показываем там, где они есть в данных (отзывы, герои, тир-листы).
import { hasBookInsightEvidence, type BookInsights } from "@/lib/bookApi";

/** Всё, что нужно оглавлению: данные страницы + флаги видимости разделов. */
export interface TocSource {
  hasContext: boolean;
  hasGuide: boolean;
  insights?: BookInsights | null;
  charactersCount: number;
  hasMatch: boolean;
  commentsTotal: number;
  hasOtherBooksByAuthor: boolean;
  similarBooksCount: number;
  tierListsCount: number;
  collectionsCount: number;
  celebritiesCount: number;
}

export interface TocItem {
  /** id секции на странице (совпадает с DOM) */
  id: string;
  label: string;
  /** Число для правой колонки пункта (отзывы, герои, тир-листы) */
  count?: number;
  /** Подпись счётчика в склонении, например «мыслей» */
  countLabel?: string;
}

/** Пункты «смысловых блоков» — порядок совпадает с BookInsights. */
function insightItems(insights: TocSource["insights"]): TocItem[] {
  if (!insights) return [];
  const items: TocItem[] = [];
  if ((insights.terms?.length ?? 0) > 0) {
    items.push({ id: "terms", label: "Глоссарий книги" });
  }
  if ((insights.frameworks?.length ?? 0) > 0) {
    items.push({ id: "frameworks", label: "Модели и схемы" });
  }
  if ((insights.practices?.length ?? 0) > 0) {
    items.push({ id: "practices", label: "Практикум" });
  }
  if (hasBookInsightEvidence(insights.evidence)) {
    items.push({ id: "evidence", label: "Насколько это доказательно" });
  }
  if ((insights.questions?.length ?? 0) > 0) {
    items.push({ id: "questions", label: "Вопросы для размышления" });
  }
  return items;
}

/**
 * Собирает оглавление в порядке §1: «Стоит ли читать?» → BookMatch →
 * контекст → смысловые блоки → герои → отзывы → книги автора → похожие →
 * тир-листы → подборки и знаменитости.
 */
export function buildTocItems(source: TocSource): TocItem[] {
  const items: TocItem[] = [];

  if (source.hasGuide) items.push({ id: "guide", label: "Стоит ли читать?" });

  // BookMatch — выше углублённого разбора (§1): сначала «подойдёт ли вам»,
  // затем контекст, смысловые блоки и герои
  if (source.hasMatch)
    items.push({ id: "match", label: "Подойдёт ли вам книга" });

  if (source.hasContext)
    items.push({ id: "context", label: "За страницами книги" });

  items.push(...insightItems(source.insights));

  if (source.charactersCount > 0) {
    items.push({
      id: "characters",
      label: "Ключевые герои",
      count: source.charactersCount,
    });
  }

  items.push({
    id: "discussion",
    label: "Отзывы и обсуждение",
    count: source.commentsTotal,
    countLabel: "в обсуждении",
  });

  if (source.hasOtherBooksByAuthor) {
    items.push({ id: "author-books", label: "Другие книги автора" });
  }
  if (source.similarBooksCount > 0) {
    items.push({ id: "similar", label: "Похожие книги" });
  }
  if (source.tierListsCount > 0) {
    items.push({
      id: "tier-lists",
      label: "Встречается в тир-листах",
      count: source.tierListsCount,
    });
  }
  if (source.collectionsCount > 0) {
    items.push({ id: "collections", label: "В подборках" });
  } else if (source.celebritiesCount > 0) {
    items.push({ id: "celebrities", label: "Кто рекомендует" });
  }

  return items;
}

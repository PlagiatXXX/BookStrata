// Чистые функции сборки структурированных данных хаба жанра и выбора топа.
// Результат передаётся в SEOHead через проп jsonLd.
import type { TopicBook, TopicInsights } from "@/types/topic";

/** Книги топа по insights.topBookIds в порядке мест; отсутствующие id пропускаются */
export function selectTopBooks(
  books: TopicBook[],
  insights?: TopicInsights | null,
): TopicBook[] {
  if (!insights || insights.topBookIds.length === 0) return [];
  const byId = new Map(books.map((b) => [b.id, b]));
  const out: TopicBook[] = [];
  for (const id of insights.topBookIds) {
    const book = byId.get(id);
    if (book) out.push(book);
  }
  return out;
}

export function buildFaqJsonLd(
  items: { q: string; a: string }[],
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
}

export function buildTopBooksJsonLd(
  top: TopicBook[],
  label: string,
  siteUrl: string,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `Сводный топ жанра «${label}»`,
    itemListElement: top
      .filter((b) => b.slug)
      .map((b, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: b.title,
        url: `${siteUrl}/books/${b.slug}`,
      })),
  };
}

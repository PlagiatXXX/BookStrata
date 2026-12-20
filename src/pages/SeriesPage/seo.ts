import type { SeriesDetail } from "@/lib/seriesApi";
import { pluralize } from "@/lib/plural";
import {
  buildSeriesAutoSummary,
  computeSeriesStats,
  type SeriesFaqItem,
} from "./seriesInsights";

const SITE_URL = import.meta.env.VITE_SITE_URL || "https://bookstrata.ru";

export function buildSeriesMetaDescription(series: SeriesDetail): string {
  const description = series.description?.trim();
  if (description) return description;

  const authorPart = series.author ? ` (${series.author.name})` : "";
  const stats = computeSeriesStats(series);
  if (stats.totalBooks === 0) {
    return `В цикле «${series.name}»${authorPart} пока нет опубликованных книг в каталоге BookStrata.`;
  }

  const booksWord = pluralize(stats.totalBooks, ["книга", "книги", "книг"]);
  return `Цикл «${series.name}»${authorPart}: ${stats.totalBooks} ${booksWord}, порядок чтения и хронология на BookStrata.`;
}

export function formatSeriesOrder(order: number): string {
  return Number.isInteger(order) ? String(order) : String(order).replace(".", ",");
}

export function buildSeriesJsonLd(
  series: SeriesDetail,
  heroCover: string | null,
): Record<string, unknown> {
  const url = `${SITE_URL}/series/${series.slug}`;
  const stats = computeSeriesStats(series);
  const description = series.description?.trim() || buildSeriesAutoSummary(series);

  return {
    "@context": "https://schema.org",
    "@type": "BookSeries",
    name: series.name,
    url,
    inLanguage: "ru",
    description,
    ...(stats.totalBooks > 0 ? { numberOfItems: stats.totalBooks } : {}),
    ...(stats.genres.length > 0 ? { genre: stats.genres } : {}),
    ...(heroCover ? { image: heroCover } : {}),
    ...(series.author
      ? { author: { "@type": "Person", name: series.author.name } }
      : {}),
    ...(series.books.length > 0
      ? {
          hasPart: series.books.map((book, idx) => ({
            "@type": "Book",
            position: book.seriesOrder ?? idx + 1,
            name: book.title,
            ...(book.slug ? { url: `${SITE_URL}/books/${book.slug}` } : {}),
            ...(book.author
              ? { author: { "@type": "Person", name: book.author } }
              : {}),
            ...(book.publishedYear
              ? { datePublished: String(book.publishedYear) }
              : {}),
            ...(book.summary ? { description: book.summary } : {}),
          })),
        }
      : {}),
  };
}

export function buildSeriesFaqJsonLd(
  faqItems: SeriesFaqItem[],
): Record<string, unknown> | null {
  if (faqItems.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqItems.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

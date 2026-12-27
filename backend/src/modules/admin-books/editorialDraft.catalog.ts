import type { Prisma } from "@prisma/client";
import type { getBookAdmin } from "./admin-books.service.js";
import { sanitizeExternalRatingSources } from "../books/externalRating.js";
import { draftSchemaVersion, editorialPayloadSchema, type EditorialPayload } from "./editorialDraft.schema.js";

type CatalogBook = NonNullable<Awaited<ReturnType<typeof getBookAdmin>>>;

// Не подставляем 50 за отсутствующую ось и не превращаем старый confidence
// в новую оценку достоверности без сверки материалов редактором.
function catalogDna(profile: Prisma.JsonValue) {
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) return undefined;
  const axes = ["storyFocus", "emotionalWeight", "pace", "darkness", "scope", "complexity"];
  // Не переносим старый внутренний анализ в поле, которое станет публичным при переиздании.
  const { analysisPublic, analysis, ...data } = profile;
  if (analysisPublic === true && typeof analysis === "string") {
    data.analysis = analysis;
    data.analysisPublic = true;
  }
  return Object.fromEntries(Object.entries(data).map(([key, value]) =>
    [key, axes.includes(key) && typeof value === "number" ? { value } : value]));
}

function catalogRatings(ratings: Prisma.JsonValue) {
  if (typeof ratings === "string") {
    try {
      ratings = JSON.parse(ratings);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(ratings)) return [];
  // Группировка площадок применяется только при расчёте публичного балла.
  // Для редактора разбираем каждую отдельно, сохраняя URL источника.
  return ratings.flatMap(item => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const [rating] = sanitizeExternalRatingSources([item]);
    if (!rating) return [];
    const { platform: site, score, scale, votes: count } = rating;
    return [{ site, score, scale, count, url: item.url }];
  });
}

export function draftFromCatalog(book: CatalogBook): EditorialPayload {
  const author = book.author || book.authorRel?.name;
  return editorialPayloadSchema.parse({
    schemaVersion: draftSchemaVersion,
    progress: {
      passport: "pending", guide: "pending", dna: "pending", chain: "pending",
      insights: "pending", characters: "pending", review: "pending",
    },
    book: {
      title: book.title, authors: author ? [author] : [], authorId: book.authorId,
      slug: book.slug, genre: book.genre, tags: book.tags, description: book.description,
      series: book.series ? { id: book.seriesId, name: book.series.name, number: book.seriesOrder, role: book.seriesRole } : null,
      edition: { isbn: book.isbn, year: book.publishedYear, pages: book.pageCount, age: book.ageRating },
      ratings: catalogRatings(book.externalRatings),
    },
    cover: { coverImageUrl: book.coverImageUrl, ogImageUrl: book.ogImageUrl, animatedCoverUrl: book.animatedCoverUrl },
    guide: book.readingGuide ?? undefined, dna: catalogDna(book.readingProfile),
    contextChain: book.contextChain ?? [], insights: book.bookInsights ?? undefined,
    characters: book.characters.map(hero => ({
      characterId: hero.characterId, key: String(hero.characterId), name: hero.name, aliases: hero.aliases,
      universeSlug: hero.universeSlug, role: hero.role, description: hero.summary, traits: hero.traits,
      quote: hero.quote ? { text: hero.quote } : null,
      relations: hero.relations.map(link => ({ to: String(link.targetCharacterId), label: link.label })),
    })),
    sources: [], locks: [], dictionary: [], omissions: [], notes: [], reviews: [], decisions: [],
  });
}

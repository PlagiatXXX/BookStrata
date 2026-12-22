// backend/src/modules/books/bookSnapshots.service.ts
//
// Обогащение JSON-снимков книг (Collections.books / Celebrity.books) ссылками
// на страницы каталога. Снимок — редакторская карточка (название, автор,
// обложка), каталог — нормализованная запись Book со slug.
//
// Матчинг — консервативный, по нормализованным (title, author): снимки
// создавались из тех же карточек, что и каталог (Фаза 1.5), поэтому точное
// совпадение надёжно. Кладём в снимок slug + status: "published" — фронт
// делает карточку ссылкой на /books/{slug} только для опубликованных книг.
import { prisma } from "../../lib/prisma.js";

export type BookSnapshot = Record<string, unknown> & { title?: unknown; author?: unknown };

/** Нормализация для сравнения: регистр, ё→е, схлопывание пробелов. */
export function normalizeSnapshotText(value: string): string {
  return value.toLowerCase().trim().replace(/ё/g, "е").replace(/\s+/g, " ");
}

/** Непустая строка или undefined (пробелы считаем пустотой). */
function nonEmptyString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** «Кому зайдёт» из AI-паспорта книги (Book.readingGuide.target_audience). */
function extractTargetAudience(readingGuide: unknown): string | undefined {
  if (!readingGuide || typeof readingGuide !== "object" || Array.isArray(readingGuide)) {
    return undefined;
  }
  return nonEmptyString((readingGuide as Record<string, unknown>).target_audience);
}

/** Цитата из блока «Погружение в контекст» (Book.contextChain, icon = format_quote). */
function extractContextQuote(contextChain: unknown): string | undefined {
  if (!Array.isArray(contextChain)) return undefined;
  const quoteItem = contextChain.find(
    (item): item is Record<string, unknown> =>
      !!item && typeof item === "object" && (item as Record<string, unknown>).icon === "format_quote",
  );
  return quoteItem ? nonEmptyString(quoteItem.text) : undefined;
}

/**
 * Добавляет slug опубликованных каталоговых книг в снимки.
 * Возвращает новый объект (исходный не мутируется). Не найдено → снимок без изменений.
 * Принимает JsonValue (Books из Prisma) — не-объектные значения возвращает как есть.
 */
export async function enrichBookSnapshots(
  books: unknown,
): Promise<unknown> {
  if (!books || typeof books !== "object" || Array.isArray(books)) {
    return books;
  }

  const entries = Object.entries(books).filter(
    ([, snap]) => snap && typeof snap === "object" && typeof snap.title === "string",
  );
  if (entries.length === 0) return books;

  const authorsPromise =
    prisma.author && typeof prisma.author.findMany === "function"
      ? Promise.resolve(
          prisma.author.findMany({
            where: { slug: { not: null } },
            select: { name: true, slug: true },
          }),
        ).catch(() => [])
      : Promise.resolve([]);

  const [catalog, authors] = await Promise.all([
    prisma.book.findMany({
      where: { status: "published", slug: { not: null } },
      select: {
        title: true,
        author: true,
        slug: true,
        coverImageUrl: true,
        readingGuide: true,
        contextChain: true,
        authorRel: { select: { slug: true } },
      },
    }),
    authorsPromise,
  ]);

  const authorSlugByName = new Map<string, string>();
  for (const a of authors || []) {
    if (a.slug) authorSlugByName.set(normalizeSnapshotText(a.name), a.slug);
  }

  const matchByKey = new Map<
    string,
    {
      slug: string;
      coverImageUrl: string;
      authorRelSlug?: string | null;
      targetAudience?: string;
      quote?: string;
    }
  >();
  for (const b of catalog) {
    if (!b.slug) continue;
    const author = b.author ? normalizeSnapshotText(b.author) : "";
    const targetAudience = extractTargetAudience(b.readingGuide);
    const quote = extractContextQuote(b.contextChain);
    matchByKey.set(`${normalizeSnapshotText(b.title)}|${author}`, {
      slug: b.slug,
      coverImageUrl: b.coverImageUrl,
      authorRelSlug: b.authorRel?.slug ?? null,
      ...(targetAudience ? { targetAudience } : {}),
      ...(quote ? { quote } : {}),
    });
  }

  let enriched = false;
  const result: Record<string, BookSnapshot> = {};
  for (const [key, snap] of entries) {
    const title = normalizeSnapshotText(String(snap.title));
    const authorRaw = typeof snap.author === "string" ? snap.author : "";
    const authorKey = normalizeSnapshotText(authorRaw);
    const match = matchByKey.get(`${title}|${authorKey}`);
    const authorSlug = match?.authorRelSlug || authorSlugByName.get(authorKey) || undefined;

    if (match || authorSlug) {
      result[key] = {
        ...snap,
        ...(match
          ? {
              slug: match.slug,
              status: "published",
              // Обложка — из каталога (единый источник), фолбэк — редакторская карточка
              coverImageUrl: match.coverImageUrl || (snap as { coverImageUrl?: unknown }).coverImageUrl,
              ...(match.targetAudience ? { targetAudience: match.targetAudience } : {}),
              ...(match.quote ? { quote: match.quote } : {}),
            }
          : {}),
        ...(authorSlug ? { authorSlug } : {}),
      };
      enriched = true;
    } else {
      result[key] = snap;
    }
  }

  return enriched ? result : books;
}

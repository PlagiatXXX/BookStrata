// src/pages/BookPage/seo.ts
// Утилиты SEO для страницы книги: meta description и JSON-LD (Schema.org Book).
// Вынесены в отдельный файл — react-refresh запрещает экспорт не-компонентов
// из файлов компонентов.
import { entityLink, seriesPosition } from "@/components/SEO/entities";
import type { BookComment, BookPageData, ReadingGuide } from "@/lib/bookApi";
import { editionPublisher, editorialAuthors } from "./bookCredits";

/** Лимит длины meta description страницы книги (влезает в сниппет выдачи). */
const DESCRIPTION_LIMIT = 160;

/** Входные данные для meta description страницы книги. */
export interface BookDescriptionInput {
  title: string;
  author: string | null;
  description: string | null;
  /** Краткий хук из AI-паспорта «Гид по чтению» (в приоритете над длинной аннотацией) */
  shortHook?: string | null;
  /** Заполнен ли AI-паспорт «Гид по чтению» */
  hasReadingGuide?: boolean;
  /** Есть ли блок «Похожие книги» */
  hasSimilarBooks?: boolean;
  /** Сколько тир-листов содержит книгу */
  tierListsCount?: number;
  /** Количество комментариев/мыслей читателей */
  commentsCount?: number;
}

/** Русский перечислительный список: «а, б, в и г». */
function joinRu(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} и ${parts[parts.length - 1]}`;
}

/**
 * Meta description страницы книги:
 * «Название — Автор: <суть книги>. <маркеры разделов>».
 *
 * В приоритете — shortHook из «Гида по чтению» или начало аннотации, чтобы в первые
 * 160 символов попадала суть книги под запросы «о чём книга». Маркеры разделов
 * добавляются только по факту наличия данных (слово «отзывы» намеренно не
 * используется), а хвост разделов подбирается по остатку места.
 *
 * Каталожная оценка (Book.rating) в описание не попадает: редакционная оценка
 * не выдаётся за читательскую и не индексируется в сниппете (§3 спецификации).
 */
export function buildDescriptionSnippet(book: BookDescriptionInput): string {
  const base = book.author ? `${book.title} — ${book.author}` : book.title;
  const prefix = `${base}: `;

  // -1 символ под финальное многоточие
  const room = DESCRIPTION_LIMIT - prefix.length - 1;
  if (room < 10) {
    // Префикс почти исчерпал лимит — обрезаем его, описание не помещается
    return `${prefix
      .trimEnd()
      .slice(0, DESCRIPTION_LIMIT - 1)
      .trimEnd()}…`;
  }

  const hook = book.shortHook?.replace(/\s+/g, " ").trim() ?? "";
  const clean = book.description?.replace(/\s+/g, " ").trim() ?? "";
  const summary =
    hook || clean || "Найди книги в тир-листах и подборках BookStrata.";

  if (prefix.length + summary.length > DESCRIPTION_LIMIT) {
    const cut = summary
      .slice(0, room)
      .trimEnd()
      .replace(/\s\S*$/, "");
    return cut.length > 0 ? `${prefix}${cut}…` : `${prefix.trimEnd()}…`;
  }

  const markers: string[] = [];
  if (book.hasReadingGuide) markers.push("гид по чтению");
  if (book.commentsCount && book.commentsCount > 0)
    markers.push("мысли читателей");
  if (book.tierListsCount && book.tierListsCount > 0)
    markers.push("тир-листы читателей");
  if (book.hasSimilarBooks) markers.push("похожие книги");

  if (markers.length === 0) {
    return `${prefix}${summary}`;
  }

  const summaryWithEnd = /[.!?…]$/.test(summary) ? summary : `${summary}.`;
  for (let count = markers.length; count >= 1; count--) {
    const joined = joinRu(markers.slice(0, count));
    const tailMarkers = `${joined.charAt(0).toUpperCase()}${joined.slice(1)}.`;
    const candidate = `${prefix}${summaryWithEnd} ${tailMarkers}`;
    if (candidate.length <= DESCRIPTION_LIMIT) {
      return candidate;
    }
  }

  return `${prefix}${summary}`;
}

function uniqueLabels(values: (string | null | undefined)[]) {
  return [...new Set(values.map((value) => value?.trim() ?? "").filter(Boolean))];
}

function people(names?: string[]) {
  return uniqueLabels(names ?? []).map((name) => ({ "@type": "Person", name }));
}

type BookCredits = Pick<BookPageData["book"], "author" | "editorialInfo" | "authorLinks"> & {
  /** Связь старой карточки без позиционного списка авторов. */
  authorSlug?: string | null;
  /** Канонический URL страницы книги. */
  url: string;
};

function bookAuthorsJsonLd(book: BookCredits) {
  if (!book.author?.trim() || book.editorialInfo?.anonymous) return [];
  const linked = editorialAuthors(book);
  const authors = linked?.length ? linked : [{ name: book.author, slug: book.authorSlug }];
  return authors.filter(({ name }) => name.trim()).map(({ name, slug }) => ({
    "@type": "Person",
    name: name.trim(),
    ...(slug?.trim()
      ? entityLink(new URL(`/authors/${slug.trim()}`, book.url).href, "person")
      : {}),
  }));
}

/**
 * JSON-LD (Schema.org Book) для страницы книги.
 * aggregateRating намеренно НЕ размечаем (решение 14.08): редакторский
 * рейтинг с ratingCount: 1 — риск спам-фильтра Google на все rich-результаты.
 * Рейтинг остаётся видимым на странице; вернём разметку с реальными голосами.
 *
 * AI-паспорт «Гид по чтению» (если заполнен) обогащает разметку ТОЛЬКО
 * честными полями Book (решение 08.09): disambiguatingDescription (хук) и
 * keywords (вайб/темп/сложность/тезисы) — все эти тексты реально видны на
 * странице в блоке «Гид по чтению». Синтетический Review сознательно
 * НЕ добавляем: сгенерированный ИИ «отзыв организации» — триггер
 * спам-фильтров поисковиков на все rich-результаты сайта.
 */
export function buildBookJsonLd(book: BookCredits & {
  title: string;
  coverImageUrl: string | null;
  /** OG-изображение книги 1200×630 (если сгенерировано) */
  ogImageUrl?: string | null;
  description: string | null;
  genre: string | null;
  publishedYear: number | null;
  isbn: string | null;
  /** Объём книги в страницах (Book.pageCount) — Schema.org numberOfPages */
  pageCount?: number | null;
  /** AI-паспорт «Гид по чтению» (Book.readingGuide), опционально */
  readingGuide?: ReadingGuide | null;
  /** Комментарии / мысли читателей для микроразметки Schema.org Comment */
  comments?: BookComment[] | null;
  /** Ключевые персонажи книги для микроразметки Schema.org Person */
  characters?: Array<{ name: string }> | null;
  /** Цикл книг для микроразметки Schema.org BookSeries (isPartOf) */
  series?: { name: string; slug: string } | null;
  /** Номер книги в цикле */
  seriesOrder?: number | null;
}): Record<string, unknown> {
  const guide = book.readingGuide ?? null;

  const info = book.editorialInfo;
  const alternateNames = uniqueLabels([info?.originalTitle, ...(info?.alternateTitles ?? [])])
    .filter((name) => name !== book.title.trim());
  const authors = bookAuthorsJsonLd(book);
  const publisher = editionPublisher(info?.edition?.publisher);
  const translators = people(info?.edition?.translators);
  const illustrators = people(info?.edition?.illustrators);
  const characters = people(book.characters?.map((character) => character.name));

  const activeComments = (book.comments ?? [])
    .filter((c) => !c.isDeleted && c.content?.trim())
    .slice(0, 10);

  const jsonLdComments =
    activeComments.length > 0
      ? activeComments.map((c) => ({
          "@type": "Comment",
          text: c.content,
          dateCreated: c.createdAt,
          upvoteCount: c.likesCount,
          author: {
            "@type": "Person",
            name: c.user.username,
          },
        }))
      : null;

  // Description: хук паспорта вперёд (уникальная суть), затем синопсис.
  // Хук и аудитория реально отображаются на странице — правила Schema.org
  // «разметка = видимый контент» соблюдены.
  const enrichedDescription =
    guide && guide.short_hook
      ? [guide.short_hook, book.description].filter(Boolean).join(" ")
      : book.description;

  const keywords = guide
    ? [
        guide.vibe,
        guide.reading_pace,
        guide.difficulty,
        book.genre,
        ...guide.key_takeaways,
      ]
        .filter(Boolean)
        .join(", ")
    : null;

  const validCover =
    book.coverImageUrl &&
    !book.coverImageUrl.includes("encrypted-tbn0.gstatic.com")
      ? book.coverImageUrl
      : null;
  const validOg =
    book.ogImageUrl && !book.ogImageUrl.includes("encrypted-tbn0.gstatic.com")
      ? book.ogImageUrl
      : null;
  const images = Array.from(
    new Set([validOg, validCover].filter((u): u is string => Boolean(u))),
  );
  const imageField =
    images.length > 1
      ? { image: images }
      : images.length === 1
        ? { image: images[0] }
        : {};

  return {
    "@context": "https://schema.org",
    "@type": "Book",
    ...entityLink(book.url, "book"),
    name: book.title,
    ...(alternateNames.length ? { alternateName: alternateNames } : {}),
    ...(authors.length ? { author: authors.length === 1 ? authors[0] : authors } : {}),
    ...(publisher ? { publisher: { "@type": "Organization", name: publisher } } : {}),
    ...(translators.length ? { translator: translators } : {}),
    ...(illustrators.length ? { illustrator: illustrators } : {}),
    ...imageField,
    ...(enrichedDescription ? { description: enrichedDescription } : {}),
    ...(guide?.short_hook
      ? { disambiguatingDescription: guide.short_hook }
      : {}),
    ...(book.genre ? { genre: book.genre } : {}),
    ...(keywords ? { keywords } : {}),
    ...(book.publishedYear
      ? { datePublished: String(book.publishedYear) }
      : {}),
    ...(book.isbn ? { isbn: book.isbn } : {}),
    ...(book.pageCount && book.pageCount > 0
      ? { numberOfPages: book.pageCount }
      : {}),
    inLanguage: "ru",
    mainEntityOfPage: { "@type": "WebPage", "@id": book.url },
    ...(jsonLdComments ? { comment: jsonLdComments } : {}),
    ...(characters.length ? { character: characters } : {}),
    ...(book.series
      ? {
          ...seriesPosition(book.seriesOrder),
          isPartOf: {
            "@type": "BookSeries",
            name: book.series.name,
            ...entityLink(new URL(`/series/${book.series.slug}`, book.url).href, "series"),
          },
        }
      : {}),
  };
}

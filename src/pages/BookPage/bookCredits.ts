import type { BookPageData } from "@/lib/bookApi";

export function editorialAuthors({
  editorialInfo,
  authorLinks,
}: Pick<BookPageData["book"], "editorialInfo" | "authorLinks">) {
  // Непривязанные авторы могут отсутствовать в authorLinks, поэтому важна позиция, а не индекс ссылки.
  return editorialInfo?.authorNames?.map((name, position) => ({
    name,
    slug: authorLinks?.find((link) => link.position === position)?.slug,
  }));
}

const BOOK_FORMAT = /^(?:e[ -]?book|print|audio(?:[ -]?book)?|аудио(?:\s*книга)?|(?:электронная|печатная|бумажная)(?:\s+книга)?)$/iu;

export function editionPublisher(value?: string | null) {
  const publisher = value?.trim();
  return publisher && !BOOK_FORMAT.test(publisher) ? publisher : null;
}

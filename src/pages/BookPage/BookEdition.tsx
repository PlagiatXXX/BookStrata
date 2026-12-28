import type { BookPageData } from '@/lib/bookApi';
import { Link } from 'react-router-dom';
import { editionPublisher, editorialAuthors } from './bookCredits';

export function BookAuthors({ book, author, className }: Pick<BookPageData, 'author' | 'book'> & { className: string }) {
  const authors = editorialAuthors(book);
  if (!authors?.length) return author?.slug ? <Link className={className} to={`/authors/${author.slug}`}>{book.author}</Link> : book.author;
  return authors.map(({ name, slug }, i) => {
    return <span key={i}>{i > 0 && ', '}{slug ? <Link className={className} to={`/authors/${slug}`}>{name}</Link> : <span>{name}</span>}</span>;
  });
}

export function BookEdition({ info, publishedYear }: {
  info: BookPageData['book']['editorialInfo'];
  publishedYear: number | null;
}) {
  if (!info) return null;
  const { edition } = info;
  const publisher = editionPublisher(edition.publisher);
  const editionYear = edition.year === publishedYear ? null : edition.year;
  const details = [
    ['Другие названия', info.alternateTitles?.join(', ')], ['Публикация по частям', info.serialYears],
    publisher
      ? ['Издательство', editionYear ? `${publisher}, ${editionYear}` : publisher]
      : ['Год издания', editionYear],
    ['Перевод', edition.translators?.join(', ')], ['Иллюстрации', edition.illustrators?.join(', ')],
    ['Составители', edition.compilers?.join(', ')], ['Цикл в оригинале', info.originalSeriesName],
    ['Состав', info.contents?.map(t => t.year ? `${t.title} (${t.year})` : t.title).join('; ')],
  ].filter(([, value]) => value);
  return <>
    {info.originalTitle && <p className="mt-1 text-lg italic">{info.originalTitle}</p>}
    {info.unofficialTitle && <p className="mt-1 text-sm opacity-80">
      Это неофициальное название на русском языке.
      {info.originalTitle && ' В каталогах ищите книгу по оригинальному названию.'}
    </p>}
    {info.anonymous && <p>Анонимное произведение</p>}
    {!!details.length && <details className="my-3 text-sm leading-relaxed">
      <summary className="cursor-pointer font-medium underline underline-offset-4">Об издании</summary>
      <div className="mt-2 space-y-1">{details.map(([label, value]) => <p key={label}>{label}: {value}</p>)}</div>
    </details>}
  </>;
}

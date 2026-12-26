import type { BookPageData } from '@/lib/bookApi';
import { Link } from 'react-router-dom';

export function BookAuthors({ book, author, className }: Pick<BookPageData, 'author' | 'book'> & { className: string }) {
  const names = book.editorialInfo?.authorNames;
  if (!names?.length) return author?.slug ? <Link className={className} to={`/authors/${author.slug}`}>{book.author}</Link> : book.author;
  return names.map((name, i) => {
    const slug = book.authorLinks?.find(link => link.position === i)?.slug;
    return <span key={i}>{i > 0 && ', '}{slug ? <Link className={className} to={`/authors/${slug}`}>{name}</Link> : <span>{name}</span>}</span>;
  });
}

export function BookEdition({ info }: { info: BookPageData['book']['editorialInfo'] }) {
  if (!info) return null;
  const { edition } = info;
  const details = [
    ['Другие названия', info.alternateTitles?.join(', ')], ['Публикация по частям', info.serialYears],
    ['Первое отдельное издание', info.firstVolumeYear], ['Год издания', edition.year], ['Издательство', edition.publisher],
    ['Перевод', edition.translators?.join(', ')], ['Иллюстрации', edition.illustrators?.join(', ')],
    ['Составители', edition.compilers?.join(', ')], ['Цикл в оригинале', info.originalSeriesName],
    ['Тип произведения', info.seriesType], ['Состав', info.contents?.map(t => t.year ? `${t.title} (${t.year})` : t.title).join('; ')],
  ].filter(([, value]) => value);
  return <>
    {info.originalTitle && <p className="mt-1 text-lg italic">{info.originalTitle}</p>}
    {info.unofficialTitle && <p className="mt-1 text-sm font-semibold">Неофициальное название на русском языке</p>}
    {info.anonymous && <p>Анонимное произведение</p>}
    {!!details.length && <details className="my-3 text-sm leading-relaxed">
      <summary className="cursor-pointer font-medium underline underline-offset-4">Об издании</summary>
      <div className="mt-2 space-y-1">{details.map(([label, value]) => <p key={label}>{label}: {value}</p>)}</div>
    </details>}
  </>;
}

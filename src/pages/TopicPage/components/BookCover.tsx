// Общая обложка книги для блоков хаба жанра (тропы, топ, инсайты, карта).
// Ссылка на книгу — только если есть slug, иначе span.
import { Link } from "react-router-dom";
import { RetryableImage } from "@/ui/RetryableImage";
import { proxyImageUrl } from "@/utils/imageProxy";
import type { TopicBook } from "@/types/topic";

interface BookCoverProps {
  book: TopicBook;
  /** ширина для proxyImageUrl (≈2× от CSS-ширины, retina) */
  width: number;
  className?: string;
  tabIndex?: number;
}

export function BookCover({ book, width, className = "", tabIndex }: BookCoverProps) {
  const img = (
    <RetryableImage
      src={proxyImageUrl(book.coverImageUrl, width)}
      fallbackSrc="/images/placeholder.svg"
      alt={book.author ? `${book.title} — ${book.author}` : book.title}
      loading="lazy"
      decoding="async"
      className="w-full h-full object-cover"
    />
  );
  const classes = `block shrink-0 overflow-hidden ${className}`;
  if (!book.slug) return <span className={classes}>{img}</span>;
  return (
    <Link to={`/books/${book.slug}`} tabIndex={tabIndex} className={classes}>
      {img}
    </Link>
  );
}

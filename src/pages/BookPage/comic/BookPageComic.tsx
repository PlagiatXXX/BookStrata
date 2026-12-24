// src/pages/BookPage/comic/BookPageComic.tsx
// Вариант B (A/B-тест): Pulp-Comic 1950-х на реальном BookPageData.
import { useRef } from "react";
import { Header } from "@/ui/Header";
import { Footer } from "@/ui/Footer";
import { MobileBottomNav } from "@/ui/MobileBottomNav";
import { BookSignUpCta } from "../BookSignUpCta";
import type { BookPageViewProps } from "../BookPageTypes";
import { ComicHero } from "./sections/ComicHero";
import { ComicContextChain } from "./sections/ComicContextChain";
import { ComicReadingGuide } from "./sections/ComicReadingGuide";
import { ComicBookInsights } from "./sections/ComicBookInsights";
import { ComicCharacters } from "./sections/ComicCharacters";
import { ComicBookMatch } from "./sections/ComicBookMatch";
import { ComicComments } from "./sections/ComicComments";
import {
  ComicRelatedBlocks,
  ComicStickyCta,
} from "./sections/ComicRelatedBlocks";
import "./BookPageComic.css";

export function BookPageComic(props: BookPageViewProps) {
  const {
    slug,
    data,
    shelfBookId,
    shelfBookData,
    onShelfStatusChange,
    onOpenTierListDropdown,
  } = props;
  const heroRef = useRef<HTMLElement | null>(null);
  const footerRef = useRef<HTMLDivElement | null>(null);

  const { book, comments, characters = [] } = data;
  const contextChain = book.contextChain ?? [];

  return (
    <div className="book-page-comic" data-book-variant="B">
      <Header showSearch={false} />

      <main className="relative pb-20 md:pb-10">
        {/* 1. Hero */}
        <ComicHero {...props} heroRef={heroRef} />

        {/* 2. «Стоит ли читать?»: гид по чтению + ключевые акценты + VS-блок */}
        {book.readingGuide && <ComicReadingGuide guide={book.readingGuide} />}

        {/* 3. Совместимость + «Идеально под настроение» — выше глубокого разбора (§5) */}
        {book.readingProfile && (
          <ComicBookMatch
            book={book.readingProfile}
            bookTitle={book.title}
            bookAuthor={book.author}
            bookId={book.id}
            bookSlug={book.slug ?? undefined}
            bookGenre={book.genre}
            bookTags={book.tags}
          />
        )}

        {/* 4. Лонгрид: погружение в контекст (в стиле Pulp-Comic) */}
        {contextChain.length > 0 && <ComicContextChain items={contextChain} />}

        {/* 5. Смысловые блоки книги */}
        <ComicBookInsights insights={book.bookInsights} />

        {/* 6. Ключевые герои */}
        <ComicCharacters key={book.id} characters={characters} />

        {/* 7. Обсуждение (нативный Pulp-Comic с полной логикой комментариев) */}
        <ComicComments
          slug={slug}
          bookTitle={book.title}
          initialItems={comments.items}
          initialTotal={comments.total}
        />

        {/* 8. Книги автора, похожие, тир-листы, подборки и знаменитости */}
        <ComicRelatedBlocks
          data={data}
          onOpenTierListDropdown={() => {
            window.scrollTo({ top: 0, behavior: "smooth" });
            onOpenTierListDropdown();
          }}
        />

        {/* 9. Призыв к регистрации для гостей */}
        <BookSignUpCta redirectTo={`/books/${slug}`} />
      </main>

      <ComicStickyCta
        heroRef={heroRef}
        footerRef={footerRef}
        bookTitle={book.title}
        shelfBookId={shelfBookId}
        shelfBookData={shelfBookData}
        onShelfStatusChange={onShelfStatusChange}
        onOpenTierListDropdown={onOpenTierListDropdown}
      />

      <div ref={footerRef}>
        <Footer />
      </div>
      <MobileBottomNav />
    </div>
  );
}

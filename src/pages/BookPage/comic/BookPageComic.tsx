// src/pages/BookPage/comic/BookPageComic.tsx
// Вариант B (A/B-тест): Pulp-Comic 1950-х на реальном BookPageData.
import { useRef } from "react";
import { Header } from "@/ui/Header";
import { Footer } from "@/ui/Footer";
import { MobileBottomNav } from "@/ui/MobileBottomNav";
import { BookSignUpCta } from "../BookSignUpCta";
import { BookToc } from "../BookToc";
import { BookTocMobile } from "../BookTocMobile";
import { buildTocItems } from "../toc/buildTocItems";
import { useActiveSection } from "../toc/useActiveSection";
import { useVisibleSimilarBooks } from "@/features/book-match/hooks/useVisibleSimilarBooks";
import { getAffiliateLinks } from "@/lib/affiliateLinks";
import type { BookPageViewProps } from "../BookPageTypes";
import { ComicHero } from "./sections/ComicHero";
import { ComicContextChain } from "./sections/ComicContextChain";
import { BookQuoteBlock } from "../BookQuoteBlock";
import { splitContextChain, splitHeroFact } from "../contextChain";
import { BookQuestion } from "@/components/BookQuestion/BookQuestion";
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
  // «За страницами книги»: блок «Книга» (или первый факт) уходит в hero (§9.2), цитата — отдельный блок (§1.3)
  const { facts, quote } = splitContextChain(book.contextChain);
  const { restFacts } = splitHeroFact(facts);
  // Якорь и пункт оглавления — только когда в рубрике есть карточки фактов;
  // цитата живёт отдельным блоком под рубрикой (§1.3)
  const hasContext = restFacts.length > 0;
  const affiliateLinks = getAffiliateLinks(book);

  // §8: состояние сетки похожих живёт здесь — и оглавление, и раздел смотрят
  // на один и тот же отфильтрованный список (ревью 25.12, замечание №21).
  const similar = useVisibleSimilarBooks(data.similarBooks);

  // Оглавление: те же правила и порядок, что в варианте A (§1)
  const tocItems = buildTocItems({
    hasContext,
    hasGuide: Boolean(book.readingGuide),
    insights: book.bookInsights,
    charactersCount: characters.length,
    hasMatch: Boolean(book.readingProfile),
    commentsTotal: comments.total,
    hasOtherBooksByAuthor: data.otherBooksByAuthor.length > 0,
    similarBooksCount: similar.visible.length,
    tierListsCount: data.tierLists.length,
    collectionsCount: data.collections.length,
    celebritiesCount: data.celebrities.length,
  });
  const { activeId, select: selectTocItem } = useActiveSection(
    tocItems.map((item) => item.id),
  );

  return (
    <div className="book-page-comic" data-book-variant="B">
      <Header showSearch={false} />

      <main className="relative pb-20 md:pb-10">
        {/* 1. Hero */}
        <ComicHero {...props} heroRef={heroRef} />

        <div className="bpc-toc-shell">
          <div className="bpc-toc-grid">
            <div className="bpc-toc-main">
              {/* 2. «Стоит ли читать?»: гид по чтению + ключевые акценты + VS-блок */}
              {book.readingGuide && (
                <>
                  <ComicReadingGuide guide={book.readingGuide} />
                  {/* §9.4: вопрос после гида, только при наличии раздела */}
                  <div className="bpc-wrap pb-2">
                    <BookQuestion
                      id="guide_value"
                      bookId={book.id}
                      bookSlug={book.slug}
                      variant="B"
                    />
                  </div>
                </>
              )}

              {/* 3. Совместимость + «Идеально под настроение» — выше глубокого разбора (§5) */}
              {book.readingProfile && (
                <div id="match" className="scroll-mt-24">
                  <ComicBookMatch
                    book={book.readingProfile}
                    bookTitle={book.title}
                    bookAuthor={book.author}
                    bookId={book.id}
                    bookSlug={book.slug ?? undefined}
                    bookGenre={book.genre}
                    bookTags={book.tags}
                  />
                </div>
              )}

              {/* 4. «За страницами книги»: остальные факты и цитата под ними */}
              {hasContext && (
                <div id="context" className="scroll-mt-24">
                  <ComicContextChain items={restFacts} />
                </div>
              )}
              {quote && (
                <BookQuoteBlock
                  variant="comic"
                  quote={quote}
                  bookTitle={book.title}
                  bookAuthor={book.author}
                />
              )}

              {/* §9.4: вопрос после последнего факта, только если факты есть */}
              {facts.length > 0 && (
                <div className="bpc-wrap pb-2">
                  <BookQuestion
                    id="facts_value"
                    bookId={book.id}
                    bookSlug={book.slug}
                    variant="B"
                  />
                </div>
              )}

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
                similar={similar}
                onOpenTierListDropdown={() => {
                  window.scrollTo({ top: 0, behavior: "smooth" });
                  onOpenTierListDropdown();
                }}
              />

              {/* 9. Призыв к регистрации для гостей */}
              <BookSignUpCta redirectTo={`/books/${slug}`} />
            </div>

            {/* Правая колонка: sticky-оглавление, под ним «Где читать» (§4) */}
            <aside className="bpc-toc-aside">
              <BookToc
                items={tocItems}
                activeId={activeId}
                onSelect={selectTocItem}
              />

              <div className="flex flex-col gap-3">
                {affiliateLinks.length > 0 ? (
                  <div>
                    <h3 className="bpc-font-comic mb-2.5 text-[11px] text-(--bpc-yellow)">
                      Где читать
                    </h3>
                    <div className="flex flex-col gap-2.5">
                      {affiliateLinks.map((link) => (
                        <div key={link.name}>
                          <a
                            href={link.stub ? undefined : link.url}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            onClick={
                              link.stub
                                ? (e) => e.preventDefault()
                                : undefined
                            }
                            className="bpc-btn bpc-font-comic bpc-btn--ghost w-full justify-center no-underline"
                          >
                            {link.name}
                          </a>
                          {link.disclaimer && (
                            <p className="mt-1 px-1 text-[9px] leading-tight text-(--bpc-muted)">
                              {link.disclaimer}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-(--bpc-faint)">
                    Где читать: скоро
                  </p>
                )}
              </div>
            </aside>
          </div>
        </div>

        {/* Мобильное оглавление: плавающая кнопка + панель снизу */}
        <BookTocMobile
          items={tocItems}
          activeId={activeId}
          onSelect={selectTocItem}
        />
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

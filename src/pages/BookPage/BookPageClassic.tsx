// src/pages/BookPage/BookPageClassic.tsx
// Вариант A (контроль): «Nocturne Editorial Bento» по референсу
// reference/stitch_book_page_ui_redesign (desktop + mobile).
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Breadcrumbs } from "@/components/SEO/Breadcrumbs";
import { Header } from "@/ui/Header";
import { Footer } from "@/ui/Footer";
import { MobileBottomNav } from "@/ui/MobileBottomNav";
import { ScrollToTopButton } from "@/components/ScrollToTopButton/ScrollToTopButton";
import { Icon } from "@/components/Icon";
import { BookCover3D } from "./BookCover3D";
import { BookRatingPanel } from "./BookRatingPanel";
import { BookReadingCounters } from "./BookReadingCounters";
import { BookToc } from "./BookToc";
import { BookTocMobile } from "./BookTocMobile";
import { buildTocItems } from "./toc/buildTocItems";
import { useActiveSection } from "./toc/useActiveSection";
import { BookContextChain } from "./BookContextChain";
import { BookQuestion } from "@/components/BookQuestion/BookQuestion";
import { BookFactsTeaser } from "./BookFactsTeaser";
import { BookQuoteBlock } from "./BookQuoteBlock";
import { BookReadingGuide } from "./BookReadingGuide";
import { splitContextChain } from "./contextChain";
import { BookInsights } from "./BookInsights";
import { BookCharacters } from "./BookCharacters";
import {
  BookMatch,
  BookMatchIndicator,
} from "@/features/book-match/components";
import { BookComments } from "./BookComments";
import { BookSignUpCta } from "./BookSignUpCta";
import { BookPageFeedbackPrompt } from "./BookPageFeedbackPrompt";
import { ShelfStatusControl } from "@/components/ShelfStatusControl/ShelfStatusControl";
import { getAffiliateLinks } from "@/lib/affiliateLinks";
import { rememberBookReturnScroll } from "@/utils/bookNavigation";
import { COMMUNITY_LINKS } from "@/lib/communityLinks";
import { hasBookInsights } from "@/lib/bookApi";
import { pluralize } from "@/lib/plural";
import { SERIES_ROLE_META } from "@/lib/seriesRoles";
import type { BookCard } from "@/lib/bookApi";
import { useVisibleSimilarBooks } from "@/features/book-match/hooks/useVisibleSimilarBooks";
import type { BookPageViewProps } from "./BookPageTypes";
import "./BookPage.css";

function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const reduce =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
}

const CARD =
  "rounded-[24px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container)/60 backdrop-blur-xl";

export function BookPageClassic({
  slug,
  canonicalSlug,
  data,
  breadcrumbs,
  genreHref,
  onBack,
  shelfBookId,
  shelfBookData,
  onShelfStatusChange,
  onOpenTierListDropdown,
  tierDropdownOpen,
  dropdownRef,
  myTierListMemberships,
  onOpenTierList,
  onAddToTierList,
  showCreateForm,
  setShowCreateForm,
  newListTitle,
  setNewListTitle,
  creatingList,
  createListError,
  setCreateListError,
  onCreateAndAdd,
}: BookPageViewProps) {
  // «В тир-листах: N» — сколько моих списков уже содержат эту книгу (§3.1)
  const addedToTierListsCount = myTierListMemberships.filter(
    (membership) => membership.isInList,
  ).length;

  const [descExpanded, setDescExpanded] = useState(false);
  // Обложка — источник полёта книги на полку при добавлении (flyOnAdd ниже)
  const coverRef = useRef<HTMLDivElement>(null);

  const {
    book,
    author,
    series,
    tierLists,
    collections,
    celebrities,
    similarBooks,
    otherBooksByAuthor,
    otherBooksByAuthorTotal,
    comments,
    characters = [],
  } = data;

  // Рубрика «За страницами книги»: первый факт уходит в hero (§9.2),
  // остальные — в секцию, цитата — отдельным блоком под ней (§1.3)
  const { facts, quote } = splitContextChain(book.contextChain);
  const heroFact = facts[0] ?? null;
  const restFacts = facts.slice(1);
  // Якорь и пункт оглавления — только когда в рубрике есть карточки фактов;
  // цитата живёт отдельным блоком под рубрикой (§1.3)
  const hasContext = restFacts.length > 0;
  const hasTags = book.tags.length > 0;
  const affiliateLinks = getAffiliateLinks(book);
  const insights = book.bookInsights;
  // Оглавление: тот же порядок, что и разделы на странице (§1)
  // §8: 4 → 8 → 12 с раскрытием и сворачиванием; показанные альтернативы BookMatch
  // исключаются, глубина раскрытия при пересчёте совместимости сохраняется.
  // Считаем ДО оглавления: пункт «Похожие книги» должен появляться ровно тогда,
  // когда раздел реально отрисован (ревью 25.12, замечание №21).
  const similar = useVisibleSimilarBooks(similarBooks);

  const tocItems = buildTocItems({
    hasContext,
    hasGuide: Boolean(book.readingGuide),
    insights,
    charactersCount: characters.length,
    hasMatch: Boolean(book.readingProfile),
    commentsTotal: comments.total,
    hasOtherBooksByAuthor: otherBooksByAuthor.length > 0,
    similarBooksCount: similar.visible.length,
    tierListsCount: tierLists.length,
    collectionsCount: collections.length,
    celebritiesCount: celebrities.length,
  });
  const tocIds = tocItems.map((item) => item.id);
  const { activeId, select: selectTocItem } = useActiveSection(tocIds);

  return (
    <div className="book-page" data-book-variant="A">
      {book.coverImageUrl && (
        <div className="book-page-backdrop" aria-hidden="true">
          <img
            src={book.coverImageUrl}
            alt=""
            className="book-page-backdrop__image"
          />
          <div className="book-page-backdrop__overlay" />
        </div>
      )}

      <Header showSearch={false} />

      <div className="book-page-content flex min-h-screen flex-col">
        <main className="book-page-main mx-auto flex w-full flex-1 flex-col gap-5 pb-16 pt-24 md:gap-8 md:pt-28">
          {/* Кнопка «Назад» + крошки */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onBack}
              className="flex items-center gap-2 text-[13px] text-(--bp-on-surface-variant) transition-colors hover:text-(--bp-on-surface)"
            >
              <Icon name="arrow_back" className="text-lg" />
              Назад
            </button>
            <div className="hidden md:block">
              <Breadcrumbs
                items={breadcrumbs.map((b) => ({
                  label: b.name,
                  href: b.url,
                }))}
              />
            </div>
          </div>

          {/* ── HERO BENTO GRID ── */}
          <section className="relative grid grid-cols-1 items-stretch gap-5 lg:grid-cols-[clamp(200px,22vw,288px)_minmax(0,1fr)] xl:grid-cols-[clamp(220px,18vw,288px)_minmax(0,1fr)_280px]">
            {/* Column 1: обложка + статус чтения.
                На мобильном и планшете parent становится contents, чтобы порядок был:
                обложка → инфо → статус → рейтинг. */}
            <div className="contents lg:col-start-1 lg:row-start-1 lg:flex lg:flex-col lg:items-start lg:justify-between lg:gap-4">
              <div className="relative z-10 order-1 flex w-full flex-col items-start gap-2.5">
                <div className="bp-cover-float relative group">
                  <BookCover3D
                    ref={coverRef}
                    coverImageUrl={book.coverImageUrl}
                    title={book.title}
                    liveVideoUrl={book.animatedCoverUrl || undefined}
                    ageRating={book.ageRating}
                  />
                </div>
              </div>
              <BookReadingCounters
                className="relative z-10 order-3 w-full lg:justify-start"
                counts={book.readingStatusCounts}
              />
            </div>

            {/* Column 2: мета, заголовок, серия, теги, описание, действия */}
            <div className="relative z-10 order-2 flex min-w-0 flex-col justify-between gap-4 lg:order-none lg:col-start-2 lg:row-start-1">
              <div className="flex flex-col gap-3">
                {/* Meta Row */}
                <div className="flex flex-wrap items-center gap-2 text-[13px]">
                  {book.genre && genreHref && (
                    <Link
                      to={genreHref}
                      className="bp-font-label text-[12px] font-bold uppercase tracking-[0.04em] text-(--bp-primary) hover:underline"
                    >
                      {book.genre}
                    </Link>
                  )}
                  {book.genre && book.publishedYear && (
                    <span className="text-(--bp-outline)">•</span>
                  )}
                  {book.publishedYear && (
                    <span className="bp-font-mono text-[12px] font-semibold text-(--bp-on-surface-variant)">
                      {book.publishedYear}
                    </span>
                  )}
                  {(book.genre || book.publishedYear) && book.pageCount ? (
                    <span className="text-(--bp-outline)">•</span>
                  ) : null}
                  {book.pageCount ? (
                    <span className="bp-font-mono text-[12px] font-semibold text-(--bp-on-surface-variant)">
                      {book.pageCount}{" "}
                      {pluralize(book.pageCount, [
                        "страница",
                        "страницы",
                        "страниц",
                      ])}
                    </span>
                  ) : null}
                  {book.ageRating && (
                    <span
                      className={`bp-age-rating-badge ${
                        book.ageRating === "18+"
                          ? "bp-age-rating-badge--adult"
                          : ""
                      }`}
                    >
                      {book.ageRating}
                    </span>
                  )}
                </div>

                {/* H1 + автор */}
                <div>
                  <h1 className="bp-font-display text-[clamp(32px,4.2vw,56px)] font-bold leading-[1.08] tracking-[-0.5px] text-(--bp-on-surface)">
                    {book.title}
                  </h1>
                  {book.author && (
                    <h2 className="bp-font-headline mt-1 inline-block text-[28px] font-semibold leading-[34px] text-(--bp-primary)">
                      {author?.slug ? (
                        <Link
                          to={`/authors/${author.slug}`}
                          className="underline-offset-4 hover:underline"
                        >
                          {book.author}
                        </Link>
                      ) : (
                        book.author
                      )}
                    </h2>
                  )}
                </div>

                {/* Series Info */}
                {series && (
                  <div className="flex flex-wrap items-center gap-2 rounded-[16px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container)/50 px-3.5 py-2 backdrop-blur-md">
                    <Icon
                      name="auto_stories"
                      className="text-[16px] text-(--bp-primary)"
                    />
                    <span className="bp-font-body text-[13px] leading-[18px] text-(--bp-on-surface-variant)">
                      Цикл:
                    </span>
                    <Link
                      to={`/series/${series.slug}`}
                      state={{ fromBookSlug: canonicalSlug }}
                      className="bp-font-label text-[12px] font-bold text-(--bp-on-surface) underline hover:text-(--bp-primary)"
                    >
                      {series.name}
                    </Link>
                    {book.seriesOrder != null && (
                      <span className="rounded-[6px] bg-(--bp-primary-container) px-1.5 py-0.5 bp-font-mono text-[11px] text-(--bp-on-primary-container)">
                        Книга #
                        {Number.isInteger(book.seriesOrder)
                          ? book.seriesOrder
                          : String(book.seriesOrder).replace(".", ",")}
                      </span>
                    )}
                    {book.seriesRole && SERIES_ROLE_META[book.seriesRole] && (
                      <span
                        className={`rounded-[6px] border px-2 py-0.5 bp-font-label text-[11px] font-bold ${SERIES_ROLE_META[book.seriesRole].badgeClass}`}
                      >
                        {SERIES_ROLE_META[book.seriesRole].label}
                      </span>
                    )}
                    <Link
                      to={`/series/${series.slug}`}
                      state={{ fromBookSlug: canonicalSlug }}
                      className="ml-auto bp-font-label text-[12px] font-bold text-(--bp-primary) hover:underline"
                    >
                      В каком порядке читать? →
                    </Link>
                  </div>
                )}

                {/* Tags */}
                {hasTags && (
                  <div className="flex flex-wrap gap-1.5">
                    {book.tags.slice(0, 5).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-(--bp-outline-variant)/60 bg-(--bp-surface-container)/80 px-2.5 py-1 bp-font-label text-[12px] font-bold text-(--bp-on-surface-variant)"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Описание — без отдельного фона и рамки (§2) */}
                {book.description && (
                  <div className="flex flex-col gap-1.5">
                    <p
                      className={`bp-font-body max-w-[78ch] text-[16px] leading-[24px] text-(--bp-on-surface)/90 transition-all ${
                        descExpanded ? "" : "line-clamp-4"
                      }`}
                    >
                      {book.description}
                    </p>
                    <button
                      type="button"
                      onClick={() => setDescExpanded((v) => !v)}
                      className="self-start bp-font-label text-[12px] font-bold text-(--bp-primary) hover:underline"
                    >
                      {descExpanded ? "Свернуть" : "Читать полностью"}
                    </button>
                  </div>
                )}

              </div>

              {/* Действия */}
              <div className="flex flex-col gap-3.5">
                <div
                  ref={dropdownRef}
                  className="relative flex flex-wrap items-center gap-2.5"
                >
                  <ShelfStatusControl
                    variant="glass"
                    bookId={shelfBookId}
                    bookData={shelfBookData}
                    onStatusChange={onShelfStatusChange}
                    split
                    flyOnAdd
                    flySourceRef={coverRef}
                  />

                  <div className="relative">
                    <button
                      type="button"
                      data-analytics="cta.book.add_tierlist"
                      data-analytics-value="A"
                      onClick={onOpenTierListDropdown}
                      aria-haspopup="menu"
                      aria-expanded={tierDropdownOpen}
                      className="inline-flex items-center gap-2 rounded-[12px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container-high)/85 px-4 py-2.5 bp-font-label text-[14px] font-bold leading-5 text-(--bp-on-surface) backdrop-blur-md transition-colors hover:border-(--bp-primary)"
                    >
                      <Icon
                        name="format_list_bulleted"
                        className="text-[18px] text-(--bp-primary)"
                      />
                      {addedToTierListsCount > 0
                        ? `В тир-листах: ${addedToTierListsCount}`
                        : "В тир-лист"}
                      <Icon
                        name="expand_more"
                        className="text-[16px]"
                        style={{
                          transform: tierDropdownOpen
                            ? "rotate(180deg)"
                            : "none",
                          transition: "transform 0.2s",
                        }}
                      />
                    </button>

                    {tierDropdownOpen && (
                      <div
                        role="menu"
                        aria-label="Мои тир-листы"
                        className="absolute left-0 top-full z-60 mt-2 flex max-h-[min(70vh,26rem)] w-80 max-w-[calc(100vw-2rem)] flex-col gap-1 overflow-y-auto rounded-[24px] border border-(--bp-outline-variant) bg-(--bp-surface-container-high) p-3 shadow-2xl"
                      >
                        <p className="bp-font-label px-1 text-[12px] font-bold uppercase tracking-[0.04em] text-(--bp-on-surface-variant)">
                          Мои тир-листы
                        </p>
                        {myTierListMemberships.length === 0 && (
                          <p className="px-1 py-2 bp-font-body text-[13px] text-(--bp-on-surface-variant)">
                            Нет тир-листов. Создайте первый ниже.
                          </p>
                        )}
                        {myTierListMemberships.map((membership) => (
                          <button
                            key={membership.tierListId}
                            type="button"
                            role="menuitem"
                            onClick={() =>
                              membership.isInList
                                ? onOpenTierList(membership.tierListId)
                                : onAddToTierList(membership.tierListId)
                            }
                            className="flex w-full items-start gap-2 rounded-[12px] px-3 py-2 text-left bp-font-body text-[13px] leading-[18px] text-(--bp-on-surface) transition-colors hover:bg-(--bp-surface-container)"
                          >
                            <Icon
                              name={
                                membership.isInList
                                  ? "check_circle"
                                  : "list_alt"
                              }
                              className={`mt-0.5 text-base ${
                                membership.isInList
                                  ? "text-(--bp-success)"
                                  : "text-(--bp-primary)"
                              }`}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate">
                                {membership.title}
                              </span>
                              {membership.isInList && (
                                <span className="mt-0.5 flex items-center gap-1.5 text-[11px] leading-4 text-(--bp-on-surface-variant)">
                                  {membership.tierTitle ? (
                                    <>
                                      <span
                                        aria-hidden="true"
                                        className="inline-block h-2.5 w-2.5 rounded-full"
                                        style={{
                                          backgroundColor:
                                            membership.tierColor ??
                                            "var(--bp-primary)",
                                        }}
                                      />
                                      Ряд: {membership.tierTitle}
                                    </>
                                  ) : (
                                    "Без ряда"
                                  )}
                                </span>
                              )}
                            </span>
                            {membership.isInList && (
                              <Icon
                                name="open_in_new"
                                className="mt-0.5 text-[14px] text-(--bp-on-surface-variant)"
                              />
                            )}
                          </button>
                        ))}

                        <div className="mt-1 border-t border-(--bp-outline-variant) pt-2">
                          {!showCreateForm ? (
                            <button
                              type="button"
                              onClick={() => setShowCreateForm(true)}
                              className="flex w-full items-center gap-2 rounded-[12px] px-3 py-2 text-left bp-font-body text-[13px] leading-[18px] text-(--bp-primary) transition-colors hover:bg-(--bp-surface-container)"
                            >
                              <Icon name="add" className="text-base" />
                              Новый тир-лист
                            </button>
                          ) : (
                            <div className="space-y-2 px-3 py-2">
                              <input
                                autoFocus
                                value={newListTitle}
                                onChange={(e) =>
                                  setNewListTitle(e.target.value)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") void onCreateAndAdd();
                                  if (e.key === "Escape") {
                                    setShowCreateForm(false);
                                    setNewListTitle("");
                                    setCreateListError(null);
                                  }
                                }}
                                placeholder="Название тир-листа"
                                className="w-full rounded-[12px] border border-(--bp-outline-variant) bg-(--bp-surface-container-low) px-2.5 py-1.5 bp-font-body text-[13px] text-(--bp-on-surface) placeholder-(--bp-outline) focus:border-(--bp-primary) focus:outline-none"
                              />
                              {createListError && (
                                <p className="text-xs text-(--bp-error)">
                                  {createListError}
                                </p>
                              )}
                              <button
                                type="button"
                                disabled={!newListTitle.trim() || creatingList}
                                onClick={() => void onCreateAndAdd()}
                                className="w-full rounded-[12px] bg-(--bp-primary) px-3 py-2 bp-font-label text-[12px] font-bold text-(--bp-on-primary) transition-colors hover:bg-(--bp-on-primary-container) disabled:opacity-50"
                              >
                                {creatingList
                                  ? "Создание..."
                                  : "Создать и добавить"}
                              </button>
                            </div>
                          )}
                          <a
                            href="/tier-lists"
                            className="mt-1 flex w-full items-center gap-2 rounded-[12px] px-3 py-2 bp-font-body text-[13px] leading-[18px] text-(--bp-on-surface-variant) transition-colors hover:bg-(--bp-surface-container) hover:text-(--bp-on-surface)"
                          >
                            <Icon name="edit" className="text-base" />
                            Редактор тир-листов
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {book.readingProfile && (
                  <div>
                    <BookMatchIndicator book={book.readingProfile} />
                  </div>
                )}

                {/* Польза гида и отсутствие полного текста — после совместимости, без окна (§2) */}
                <p className="flex items-start gap-2 bp-font-body text-[13px] leading-[18px] text-(--bp-on-surface-variant)">
                  <Icon
                    name="menu_book"
                    className="mt-px shrink-0 text-[16px] text-(--bp-primary)"
                  />
                  <span>
                    <span className="font-semibold text-(--bp-on-surface)">
                      Гид по книге без спойлеров
                    </span>{" "}
                    — поможем понять, подойдёт ли она вам. Полного текста и
                    файла для скачивания на BookStrata нет.
                  </span>
                </p>

                {heroFact && (
                  <BookFactsTeaser
                    fact={heroFact}
                    remaining={restFacts.length}
                    onMoreClick={() => scrollToId("context")}
                  />
                )}

                <div className="hidden items-center justify-between gap-3 border-t border-(--bp-outline-variant)/40 pt-3 text-[12px] text-(--bp-on-surface-variant) md:flex">
                  <span className="bp-font-body">
                    Сохраняйте книги и создавайте тир-листы из прочитанных
                  </span>
                  <a
                    href="#context"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToId("context");
                    }}
                    className="inline-flex items-center gap-1 bp-font-label text-[12px] font-bold text-(--bp-primary) hover:underline"
                  >
                    Дальше по странице
                    <Icon name="south" className="text-[15px]" />
                  </a>
                </div>
              </div>
            </div>

            {/* Column 3: рейтинг читателей (оглавление — ниже, в sticky-колонке) */}
            <aside
              className={`relative z-10 order-4 flex flex-col gap-4 p-4 lg:order-none lg:col-start-2 lg:row-start-2 xl:col-start-3 xl:row-start-1 ${CARD}`}
            >
              {/* Каталожная Book.rating здесь не показывается (§3): только рейтинг читателей */}
              <BookRatingPanel
                bookId={book.id}
                externalRating={book.externalRating ?? null}
              />
            </aside>
          </section>

          {/* Контент и sticky-колонка с оглавлением: на десктопе 9/3, на мобильном — одна колонка */}
          <div className="relative grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="flex flex-col gap-5 md:gap-8 xl:col-span-9">
              {/* ── 2. «Стоит ли читать?» ── */}
              {book.readingGuide && (
                <>
                  <BookReadingGuide guide={book.readingGuide} />
                  {/* §9.4: вопрос после гида, только при наличии раздела */}
                  <BookQuestion
                    id="guide_value"
                    bookId={book.id}
                    bookSlug={book.slug}
                    variant="A"
                  />
                </>
              )}

              {/* ── 3. Подойдёт ли вам книга: BookMatch выше углублённого разбора ── */}
              {book.readingProfile && (
                <div id="match" className="scroll-mt-24">
                  <BookMatch
                    book={book.readingProfile}
                    bookTitle={book.title}
                    bookSlug={book.slug ?? undefined}
                    bookAuthor={book.author}
                    bookGenre={book.genre}
                    bookTags={book.tags}
                    bookId={book.id}
                    bookCoverUrl={book.coverImageUrl}
                  />
                </div>
              )}

              {/* ── 4. «За страницами книги»: остальные факты и цитата под ними ── */}
              {hasContext && (
                <div id="context" className="scroll-mt-24">
                  <BookContextChain items={restFacts} />
                </div>
              )}
              {quote && (
                <BookQuoteBlock
                  quote={quote}
                  bookTitle={book.title}
                  bookAuthor={book.author}
                />
              )}

              {/* §9.4: вопрос после последнего факта, только если факты есть */}
              {facts.length > 0 && (
                <BookQuestion
                  id="facts_value"
                  bookId={book.id}
                  bookSlug={book.slug}
                  variant="A"
                />
              )}

              {/* ── 5. Смысловые блоки книги ── */}
              {hasBookInsights(insights) && (
                <section
                  aria-label="Смысловые блоки книги"
                  className="flex flex-col gap-6"
                >
                  <BookInsights insights={book.bookInsights} />
                </section>
              )}

              {/* ── 6. Ключевые герои ── */}
              <BookCharacters key={book.id} characters={characters} />

              {/* ── 7. Отзывы и обсуждение ── */}
              <BookComments
                slug={slug}
                initialItems={comments.items}
                initialTotal={comments.total}
              />

              {/* ── Другие книги автора ── */}
              {otherBooksByAuthor.length > 0 && (
                <section
                  id="author-books"
                  className="relative scroll-mt-24 py-6 md:py-8"
                >
                  <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
                    <h2 className="bp-display text-xl text-white md:text-2xl">
                      Другие книги автора
                    </h2>
                    {/* §7: ссылка нужна только когда карточек больше, чем помещается */}
                    {author?.slug &&
                      (otherBooksByAuthorTotal ?? otherBooksByAuthor.length) > otherBooksByAuthor.length && (
                        <Link
                          to={`/authors/${author.slug}`}
                          data-analytics="cta.book.author_all"
                          className="bp-font-label text-xs font-bold text-(--bp-primary) transition-colors hover:text-white"
                        >
                          Все книги автора →
                        </Link>
                      )}
                  </div>
                  <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
                    {otherBooksByAuthor.map((b) => (
                      <BookCardLink
                        key={b.id}
                        book={b}
                        analytics="cta.book.author_book_click"
                        badges={{
                          continuation: b.isSeriesContinuation,
                          matchScore: b.matchScore ?? null,
                        }}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* ── Похожие книги ── */}
              {similar.visible.length > 0 && (
                <section
                  id="similar"
                  className="relative scroll-mt-24 border-t border-primary/20 py-6 md:py-8"
                >
                  <h2 className="bp-display mb-6 text-xl text-white md:text-2xl">
                    Похожие книги
                  </h2>
                  <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
                    {similar.visible.map((b) => (
                      <BookCardLink key={b.id} book={b} />
                    ))}
                  </div>
                  {(similar.hasMore || similar.canCollapse) && (
                    <div className="mt-6 flex justify-center gap-3">
                      {similar.hasMore && (
                        <button
                          type="button"
                          onClick={similar.showMore}
                          data-analytics="cta.book.similar_more"
                          className="rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                        >
                          Показать ещё 4 книги
                        </button>
                      )}
                      {similar.canCollapse && (
                        <button
                          type="button"
                          onClick={similar.collapse}
                          className="rounded-xl px-4 py-2.5 text-xs font-semibold text-white/70 transition-colors hover:text-white"
                        >
                          Свернуть
                        </button>
                      )}
                    </div>
                  )}
                </section>
              )}

              {/* ── 9–11. Тир-листы, подборки, знаменитости ── */}
              {(tierLists.length > 0 ||
                collections.length > 0 ||
                celebrities.length > 0) && (
                <section className="flex flex-col gap-6 border-t border-(--bp-outline-variant)/60 pt-4">
                  <div className="grid grid-cols-1 gap-5 pb-6 md:grid-cols-3">
                    {tierLists.length > 0 && (
                      <div
                        id="tier-lists"
                        className={`${CARD} flex scroll-mt-24 flex-col gap-3 p-5`}
                      >
                        <h3 className="bp-font-title text-[16px] font-bold leading-6 text-(--bp-on-surface)">
                          Встречается в тир-листах
                        </h3>
                        {tierLists.map((tl) => (
                          <Link
                            key={tl.id}
                            to={`/tier-lists/${tl.slug || tl.id}`}
                            className="rounded-[16px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container-low)/75 p-3 transition-colors hover:border-(--bp-primary)"
                          >
                            <div className="bp-font-label text-[12px] font-bold text-(--bp-primary)">
                              {tl.title}
                            </div>
                            <div className="mt-0.5 bp-font-body text-[12px] text-(--bp-on-surface-variant)">
                              Автор: @{tl.authorUsername}
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}

                    {collections.length > 0 && (
                      <div
                        id="collections"
                        className={`${CARD} flex scroll-mt-24 flex-col gap-3 p-5`}
                      >
                        <h3 className="bp-font-title text-[16px] font-bold leading-6 text-(--bp-on-surface)">
                          В подборках
                        </h3>
                        {collections.map((c) => (
                          <Link
                            key={c.id}
                            to={`/collections/${c.slug}`}
                            className="rounded-[16px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container-low)/75 p-3 transition-colors hover:border-(--bp-primary)"
                          >
                            <div className="bp-font-label text-[12px] font-bold text-(--bp-on-surface)">
                              {c.title}
                            </div>
                            <div className="mt-0.5 bp-font-body text-[12px] text-(--bp-on-surface-variant)">
                              {c.type === "curated"
                                ? "Подборка редакции"
                                : c.type === "literary"
                                  ? "Литературная подборка"
                                  : c.type}
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}

                    {celebrities.length > 0 && (
                      <div className={`${CARD} flex flex-col gap-3 p-5`}>
                        <h3 className="bp-font-title text-[16px] font-bold leading-6 text-(--bp-on-surface)">
                          У знаменитостей
                        </h3>
                        <p className="bp-font-body text-[13px] leading-[18px] text-(--bp-on-surface-variant)">
                          Книгу или похожие сюжеты отмечали в рекомендациях:
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {celebrities.map((c) => (
                            <Link
                              key={c.id}
                              to={`/celebrities/${c.slug}`}
                              className="rounded-full border border-(--bp-outline-variant) bg-(--bp-surface-container-low)/80 px-3 py-1.5 bp-font-label text-[12px] font-bold text-(--bp-on-surface) transition-colors hover:border-(--bp-primary)"
                            >
                              {c.name}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* ── Призыв к регистрации для гостей ── */}
              <BookSignUpCta redirectTo={`/books/${slug}`} />

              {/* ── Пожелания по странице книги ── */}
              <BookPageFeedbackPrompt pageUrl={`/books/${canonicalSlug}`} />
            </div>

            {/* Правая колонка: sticky-оглавление, под ним «Где читать» и ссылки сервиса */}
            <aside className="hidden self-start xl:sticky xl:top-24 xl:col-span-3 xl:flex xl:max-h-[calc(100dvh-7rem)] xl:flex-col xl:gap-4 xl:overflow-y-auto">
              <BookToc
                items={tocItems}
                activeId={activeId}
                onSelect={selectTocItem}
              />

              <div className="flex flex-col gap-3 border-t border-(--bp-outline-variant)/60 pt-2">
                {affiliateLinks.length > 0 && (
                  <div>
                    <h3 className="mb-2 bp-font-label text-[12px] font-bold uppercase tracking-[0.04em] text-(--bp-on-surface-variant)">
                      Где читать
                    </h3>
                    <div className="flex flex-col gap-2">
                      {affiliateLinks.map((link) => (
                        <div key={link.name}>
                          <a
                            href={link.stub ? undefined : link.url}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            onClick={
                              link.stub ? (e) => e.preventDefault() : undefined
                            }
                            className={`flex items-center gap-2 rounded-[12px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container-low)/75 px-3 py-2 text-[13px] font-medium text-(--bp-on-surface) transition-colors hover:border-(--bp-primary) ${
                              link.stub ? "opacity-70" : ""
                            }`}
                          >
                            <span className="bp-font-label text-[12px] font-bold">
                              {link.name}
                            </span>
                          </a>
                          {link.disclaimer && (
                            <p className="mt-1 px-1 text-[9px] leading-tight text-(--bp-outline)">
                              {link.disclaimer}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 text-[12px]">
                  {affiliateLinks.length === 0 && (
                    <span className="text-(--bp-outline)">
                      Где читать: скоро
                    </span>
                  )}
                  <a
                    href={COMMUNITY_LINKS.telegram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto inline-flex items-center gap-1 text-(--bp-tertiary) hover:underline"
                  >
                    <span>Возможности сервиса</span>
                    <Icon
                      name="south"
                      className="rotate-[-135deg] text-[14px]"
                    />
                  </a>
                </div>
              </div>
            </aside>
          </div>

          {/* Мобильное оглавление: плавающая кнопка + панель снизу (вне desktop-колонки) */}
          <BookTocMobile
            items={tocItems}
            activeId={activeId}
            onSelect={selectTocItem}
          />
        </main>

        <Footer />
        <MobileBottomNav />
      </div>

      <ScrollToTopButton variant="book" />
    </div>
  );
}

interface BookCardBadges {
  /** Следующая часть цикла (§7) */
  continuation?: boolean;
  /** Процент BookMatch; null — не показываем */
  matchScore?: number | null;
}

function BookCardLink({
  book,
  analytics = "cta.book.similar_click",
  badges,
}: {
  book: BookCard;
  analytics?: string;
  badges?: BookCardBadges;
}) {
  if (!book.slug) return null;
  return (
    <Link
      to={`/books/${book.slug}`}
      data-analytics={analytics}
      data-analytics-value="A"
      onClick={rememberBookReturnScroll}
      className="group block transition-all duration-500 ease-out hover:-translate-y-3 hover:scale-[1.02]"
    >
      <div className="relative bp-book-hover-lift mb-3 aspect-2/3 overflow-hidden rounded-lg border border-white/10 shadow-lg">
        {book.coverImageUrl ? (
          <img
            src={book.coverImageUrl}
            alt=""
            aria-hidden="true"
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-(--bp-surface-container-high)">
            <span className="px-4 text-center text-sm text-white/50">
              {book.title}
            </span>
          </div>
        )}
        {badges?.continuation && (
          <span className="absolute left-2 top-2 rounded-full bg-(--bp-primary) px-2 py-0.5 bp-font-label text-[10px] font-bold uppercase tracking-[0.06em] text-white shadow-md">
            Продолжение
          </span>
        )}
        {badges?.matchScore != null && (
          <span className="absolute right-2 top-2 rounded-full bg-black/70 px-2 py-0.5 bp-font-mono text-[11px] font-bold text-emerald-300 backdrop-blur-sm">
            {badges.matchScore}%
          </span>
        )}
      </div>
      <h3 className="line-clamp-1 text-sm font-semibold text-white/90 transition-colors group-hover:text-(--bp-primary)">
        {book.title}
      </h3>
      {/* §8: до трёх общих тегов — объяснение, почему книга здесь */}
      {book.commonTags && book.commonTags.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Общие теги">
          {book.commonTags.map((tag) => (
            <li
              key={tag}
              className="rounded-full border border-(--bp-outline-variant)/60 px-2 py-0.5 text-[10px] text-white/60"
            >
              {tag}
            </li>
          ))}
        </ul>
      )}
    </Link>
  );
}

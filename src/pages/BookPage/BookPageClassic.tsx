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
import { BookReadingStatusPanel } from "./BookReadingStatusPanel";
import { BookContextChain } from "./BookContextChain";
import { BookReadingGuide } from "./BookReadingGuide";
import { BookInsights } from "./BookInsights";
import { BookCharacters } from "./BookCharacters";
import { BookMatch, BookMatchBadge } from "@/features/book-match/components";
import { BookComments } from "./BookComments";
import { BookSignUpCta } from "./BookSignUpCta";
import { BookPageFeedbackPrompt } from "./BookPageFeedbackPrompt";
import { ShelfStatusControl } from "@/components/ShelfStatusControl/ShelfStatusControl";
import { getAffiliateLinks } from "@/lib/affiliateLinks";
import { rememberBookReturnScroll } from "@/utils/bookNavigation";
import { pluralize } from "@/lib/plural";
import { COMMUNITY_LINKS } from "@/lib/communityLinks";
import { hasBookInsightEvidence, hasBookInsights } from "@/lib/bookApi";
import { SERIES_ROLE_META } from "@/lib/seriesRoles";
import type { BookCard } from "@/lib/bookApi";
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
  myTierLists,
  myTierListsLoading,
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
    comments,
    characters = [],
  } = data;

  const rating = book.rating;
  const contextChain = book.contextChain ?? [];
  const hasTags = book.tags.length > 0;
  const affiliateLinks = getAffiliateLinks(book);
  const insights = book.bookInsights;
  const insightsAnchors = [
    {
      id: "terms",
      label: "Глоссарий книги",
      filled: (insights?.terms?.length ?? 0) > 0,
    },
    {
      id: "frameworks",
      label: "Модели и схемы",
      filled: (insights?.frameworks?.length ?? 0) > 0,
    },
    {
      id: "practices",
      label: "Практикум",
      filled: (insights?.practices?.length ?? 0) > 0,
    },
    {
      id: "evidence",
      label: "Насколько это доказательно",
      filled: hasBookInsightEvidence(insights?.evidence),
    },
    {
      id: "questions",
      label: "Вопросы для размышления",
      filled: (insights?.questions?.length ?? 0) > 0,
    },
  ].filter((section) => section.filled);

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
          <section className="relative grid grid-cols-1 items-stretch gap-5 xl:grid-cols-12">
            {/* Column 1: обложка + статус чтения.
                На мобильном и планшете parent становится contents, чтобы порядок был:
                обложка → инфо → статус → рейтинг. */}
            <div className="contents xl:col-span-3 xl:flex xl:flex-col xl:items-center xl:justify-between xl:gap-4">
              <div className="relative z-10 order-1 flex w-full flex-col items-center gap-2.5">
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
              <BookReadingStatusPanel
                className="relative z-10 order-3 w-full"
                bookId={shelfBookId}
                bookData={shelfBookData}
                counts={book.readingStatusCounts}
                coverRef={coverRef}
              />
            </div>

            {/* Column 2: мета, заголовок, серия, теги, описание, действия */}
            <div className="relative z-10 order-2 flex flex-col justify-between gap-4 xl:order-none xl:col-span-6">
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
                  <h1 className="bp-font-display text-[32px] font-bold leading-[36px] tracking-[-0.25px] text-(--bp-on-surface) md:text-[56px] md:leading-[60px] md:tracking-[-0.5px]">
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

                {/* Glass Description Card */}
                {book.description && (
                  <div className="flex flex-col gap-2 rounded-[24px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container-low)/60 p-4 backdrop-blur-xl">
                    <div className="relative">
                      <p
                        className={`bp-font-body max-w-[78ch] text-[16px] leading-[24px] text-(--bp-on-surface)/90 transition-all ${
                          descExpanded ? "" : "line-clamp-4"
                        }`}
                      >
                        {book.description}
                      </p>
                      {!descExpanded && (
                        <div
                          aria-hidden
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-(--bp-surface-container-low) to-transparent"
                        />
                      )}
                    </div>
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
                    addOnly
                    flyOnAdd
                    flySourceRef={coverRef}
                  />

                  <div className="relative">
                    <button
                      type="button"
                      data-analytics="cta.book.add_tierlist"
                      data-analytics-value="A"
                      onClick={onOpenTierListDropdown}
                      className="inline-flex items-center gap-2 rounded-[12px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container-high)/85 px-4 py-2.5 bp-font-label text-[14px] font-bold leading-5 text-(--bp-on-surface) backdrop-blur-md transition-colors hover:border-(--bp-primary)"
                    >
                      <Icon
                        name="format_list_bulleted"
                        className="text-[18px] text-(--bp-primary)"
                      />
                      В тир-лист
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
                      <div className="absolute left-0 top-full z-60 mt-2 flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-[24px] border border-(--bp-outline-variant) bg-(--bp-surface-container-high) p-3 shadow-2xl">
                        <p className="bp-font-label text-[12px] font-bold uppercase tracking-[0.04em] text-(--bp-on-surface-variant)">
                          Мои тир-листы
                        </p>
                        {myTierListsLoading && (
                          <p className="px-1 py-2 bp-font-body text-[13px] text-(--bp-on-surface-variant)">
                            Загрузка...
                          </p>
                        )}
                        {!myTierListsLoading && myTierLists?.length === 0 && (
                          <p className="px-1 py-2 bp-font-body text-[13px] text-(--bp-on-surface-variant)">
                            Нет тир-листов. Создайте первый ниже.
                          </p>
                        )}
                        {!myTierListsLoading &&
                          myTierLists?.map((tl) => (
                            <button
                              key={tl.id}
                              type="button"
                              onClick={() => onAddToTierList(tl.id)}
                              className="flex w-full items-center gap-2 rounded-[12px] px-3 py-2 text-left bp-font-body text-[13px] leading-[18px] text-(--bp-on-surface) transition-colors hover:bg-(--bp-surface-container)"
                            >
                              <Icon
                                name="list_alt"
                                className="text-base text-(--bp-primary)"
                              />
                              {tl.title}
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
                                  if (e.key === "Enter")
                                    void onCreateAndAdd();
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
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {book.readingProfile && (
                  <div>
                    <BookMatchBadge book={book.readingProfile} />
                  </div>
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
                    Листай дальше
                    <Icon name="south" className="text-[15px]" />
                  </a>
                </div>
              </div>
            </div>

            {/* Column 3: рейтинг, якоря, сервисы */}
            <aside
              className={`relative z-10 order-4 flex flex-col justify-between gap-4 p-4 xl:order-none xl:col-span-3 ${CARD}`}
            >
              <div className="flex flex-col gap-3">
                {rating !== null && rating !== undefined && (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-baseline justify-between">
                      <span className="bp-font-label text-[12px] font-bold uppercase tracking-[0.04em] text-(--bp-on-surface-variant)">
                        Рейтинг
                      </span>
                      <span className="bp-font-mono text-[28px] font-bold leading-8 tracking-[-0.5px] text-(--bp-primary) tabular-nums">
                        {rating.toFixed(1)}
                      </span>
                    </div>
                    <RatingStars rating={rating} />
                  </div>
                )}
                <BookRatingPanel bookId={book.id} defaultRating={rating} />
              </div>

              <nav
                aria-label="Навигация по разделам книги"
                className="flex flex-col gap-1.5 border-t border-(--bp-outline-variant)/60 pt-3 text-[14px]"
              >
                <a
                  href="#discussion"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToId("discussion");
                  }}
                  className="flex items-center justify-between py-1 text-(--bp-on-surface) hover:text-(--bp-primary)"
                >
                  <span>Обсуждение книги</span>
                  <span className="bp-font-mono text-[12px] font-semibold text-(--bp-primary)">
                    {comments.total} {pluralize(comments.total, [
                      "мысль",
                      "мысли",
                      "мыслей",
                    ])}
                  </span>
                </a>
                {characters.length > 0 && (
                  <a
                    href="#characters"
                    aria-label={`Ключевые герои (${characters.length})`}
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToId("characters");
                    }}
                    className="flex items-center justify-between py-1 text-(--bp-on-surface) hover:text-(--bp-primary)"
                  >
                    <span>Ключевые герои</span>
                    <span className="bp-font-mono text-[12px] font-semibold text-(--bp-on-surface-variant)">
                      ({characters.length})
                    </span>
                  </a>
                )}
                {insightsAnchors.map((section) => (
                  <a
                    key={section.id}
                    href={`#${section.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToId(section.id);
                    }}
                    className="py-1 text-(--bp-on-surface-variant) hover:text-(--bp-primary)"
                  >
                    {section.label}
                  </a>
                ))}
              </nav>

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
                              link.stub
                                ? (e) => e.preventDefault()
                                : undefined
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
                    <span className="text-(--bp-outline)">Где читать: скоро</span>
                  )}
                  <a
                    href={COMMUNITY_LINKS.telegram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto inline-flex items-center gap-1 text-(--bp-tertiary) hover:underline"
                  >
                    <span>Возможности сервиса</span>
                    <Icon name="south" className="rotate-[-135deg] text-[14px]" />
                  </a>
                </div>
              </div>
            </aside>
          </section>

          {/* ── 1. Погружение в контекст ── */}
          {contextChain.length > 0 && <BookContextChain items={contextChain} />}

          {/* ── 2. Гид по чтению ── */}
          {book.readingGuide && <BookReadingGuide guide={book.readingGuide} />}

          {/* ── 3. Смысловые блоки книги ── */}
          {hasBookInsights(insights) && (
            <section aria-label="Смысловые блоки книги" className="flex flex-col gap-6">
              <BookInsights insights={book.bookInsights} />
            </section>
          )}

          {/* ── 4. Ключевые герои ── */}
          <BookCharacters key={book.id} characters={characters} />

          {/* ── 5. Book Match ── */}
          {book.readingProfile && (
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
          )}

          {/* ── 6. Обсуждение ── */}
          <BookComments
            slug={slug}
            initialItems={comments.items}
            initialTotal={comments.total}
          />

          {/* ── Другие книги автора ── */}
          {otherBooksByAuthor.length > 0 && (
            <section className="relative py-6 md:py-8">
              <h2 className="bp-display mb-6 text-xl text-white md:text-2xl">
                Другие книги автора
              </h2>
              <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
                {otherBooksByAuthor.map((b) => (
                  <BookCardLink key={b.id} book={b} />
                ))}
              </div>
            </section>
          )}

          {/* ── Похожие книги ── */}
          {similarBooks.length > 0 && (
            <section className="relative border-t border-primary/20 py-6 md:py-8">
              <h2 className="bp-display mb-6 text-xl text-white md:text-2xl">
                Похожие книги
              </h2>
              <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
                {similarBooks.slice(0, 4).map((b) => (
                  <BookCardLink key={b.id} book={b} />
                ))}
              </div>
            </section>
          )}

          {/* ── 9–11. Тир-листы, подборки, знаменитости ── */}
          {(tierLists.length > 0 ||
            collections.length > 0 ||
            celebrities.length > 0) && (
            <section className="flex flex-col gap-6 border-t border-(--bp-outline-variant)/60 pt-4">
              <div className="grid grid-cols-1 gap-5 pb-6 md:grid-cols-3">
                  {tierLists.length > 0 && (
                    <div className={`${CARD} flex flex-col gap-3 p-5`}>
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
                    <div className={`${CARD} flex flex-col gap-3 p-5`}>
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
        </main>

        <Footer />
        <MobileBottomNav />
      </div>

      <ScrollToTopButton variant="book" />
    </div>
  );
}

/** Звёзды рейтинга: Book.rating (0–10) → 5 звёзд (rating/2). */
function RatingStars({ rating }: { rating: number }) {
  const stars = Math.min(Math.max(rating / 2, 0), 5);
  const full = Math.floor(stars);
  const fraction = stars - full;

  return (
    <div
      role="img"
      className="relative inline-block"
      aria-label={`Рейтинг ${rating.toFixed(1)} из 10`}
    >
      <div className="flex items-center gap-1 text-(--bp-warning)">
        {Array.from({ length: 5 }, (_, i) => {
          if (i < full) return <StarGlyph key={i} variant="full" />;
          if (i === full && fraction > 0.01) {
            return <StarGlyph key={i} variant="partial" fraction={fraction} />;
          }
          return <StarGlyph key={i} variant="empty" />;
        })}
      </div>
    </div>
  );
}

function StarGlyph({
  variant,
  fraction,
}: {
  variant: "full" | "empty" | "partial";
  fraction?: number;
}) {
  if (variant === "full") {
    return (
      <Icon
        name="star"
        className="text-[18px] shrink-0 text-(--bp-warning)"
        style={{ fontVariationSettings: "'FILL' 1" }}
      />
    );
  }
  if (variant === "empty") {
    return (
      <Icon
        name="star"
        className="text-[18px] shrink-0 text-(--bp-outline-variant)"
      />
    );
  }
  const pct = Math.round((fraction ?? 0) * 100 * 10) / 10;
  return (
    <span className="text-[18px] shrink-0 relative inline-flex items-center">
      <Icon
        name="star"
        className="absolute inset-0 text-(--bp-outline-variant)"
        aria-hidden
        style={{ fontVariationSettings: "'FILL' 0" }}
      />
      <Icon
        name="star"
        className="relative text-(--bp-warning)"
        aria-hidden
        style={{
          fontVariationSettings: "'FILL' 1",
          backgroundImage: `linear-gradient(to right, var(--bp-warning) ${pct}%, transparent ${pct}%)`,
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          color: "transparent",
        }}
      />
    </span>
  );
}

function BookCardLink({ book }: { book: BookCard }) {
  if (!book.slug) return null;
  return (
    <Link
      to={`/books/${book.slug}`}
      data-analytics="cta.book.similar_click"
      data-analytics-value="A"
      onClick={rememberBookReturnScroll}
      className="group block transition-all duration-500 ease-out hover:-translate-y-3 hover:scale-[1.02]"
    >
      <div className="bp-book-hover-lift mb-3 aspect-2/3 overflow-hidden rounded-lg border border-white/10 shadow-lg">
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
      </div>
      <h3 className="line-clamp-1 text-sm font-semibold text-white/90 transition-colors group-hover:text-(--bp-primary)">
        {book.title}
      </h3>
    </Link>
  );
}

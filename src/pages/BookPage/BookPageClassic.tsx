// src/pages/BookPage/BookPageClassic.tsx
// Вариант A (контроль): «Nocturne Editorial» лонгрид.
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { Breadcrumbs } from "@/components/SEO/Breadcrumbs";
import { Header } from "@/ui/Header";
import { Footer } from "@/ui/Footer";
import { MobileBottomNav } from "@/ui/MobileBottomNav";
import { Icon } from "@/components/Icon";
import { BookCover3D } from "./BookCover3D";
import { BookRatingPanel } from "./BookRatingPanel";
import { BookContextChain } from "./BookContextChain";
import { BookReadingGuide } from "./BookReadingGuide";
import { BookInsights } from "./BookInsights";
import { BookCharacters } from "./BookCharacters";
import { BookMatch, BookMatchBadge } from "@/features/book-match/components";
import { BookComments } from "./BookComments";
import { BookSignUpCta } from "./BookSignUpCta";
import { ShelfStatusControl } from "@/components/ShelfStatusControl/ShelfStatusControl";
import { getAffiliateLinks } from "@/lib/affiliateLinks";
import { rememberBookReturnScroll } from "@/utils/bookNavigation";
import { pluralize } from "@/lib/plural";
import { COMMUNITY_LINKS } from "@/lib/communityLinks";
import { hasBookInsightEvidence, hasBookInsights } from "@/lib/bookApi";
import type { BookPageViewProps } from "./BookPageTypes";
import "./BookPage.css";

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
      icon: "menu_book",
      filled: (insights?.terms?.length ?? 0) > 0,
    },
    {
      id: "frameworks",
      label: "Модели и схемы",
      icon: "lightbulb",
      filled: (insights?.frameworks?.length ?? 0) > 0,
    },
    {
      id: "practices",
      label: "Практикум",
      icon: "check_circle",
      filled: (insights?.practices?.length ?? 0) > 0,
    },
    {
      id: "evidence",
      label: "Насколько это доказательно",
      icon: "fact_check",
      filled: hasBookInsightEvidence(insights?.evidence),
    },
    {
      id: "questions",
      label: "Вопросы для размышления",
      icon: "psychology",
      filled: (insights?.questions?.length ?? 0) > 0,
    },
  ].filter((section) => section.filled);

  return (
    <div className="book-page" data-book-variant="A">
      <Header showSearch={false} />

      <main className="relative">
        {/* ── HERO ── */}
        <header className="relative min-h-[min(calc(100dvh-4rem),56rem)] flex flex-col justify-start md:justify-center gap-8 md:gap-12 pt-24 pb-16 overflow-x-clip">
          {/* Cinematic backdrop: размытая обложка + градиент */}
          {book.coverImageUrl && (
            <div aria-hidden className="absolute inset-0 overflow-hidden">
              <div
                className="absolute inset-0 bg-cover bg-center w-full h-full scale-105"
                style={{
                  backgroundImage: `url(${book.coverImageUrl})`,
                  filter: "blur(16px) saturate(1.4)",
                  opacity: 0.55,
                }}
              />
              <div className="absolute inset-0 bg-linear-to-b from-[#101418]/70 via-[#101418]/10 to-[#101418]" />
            </div>
          )}

          <div className="relative z-30 w-full max-w-275 mx-auto px-4 md:px-5">
            {/* Кнопка «Назад» + хлебные крошки */}
            <div className="flex items-center justify-between mb-8">
              <button
                type="button"
                onClick={onBack}
                className="flex items-center gap-2 text-white/50 hover:text-white transition-colors text-sm"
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

            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
              {/* Левая колонка: 3D-обложка */}
              <div className="md:col-span-4 flex justify-center md:justify-end">
                <BookCover3D
                  ref={coverRef}
                  coverImageUrl={book.coverImageUrl}
                  title={book.title}
                  liveVideoUrl={book.animatedCoverUrl || undefined}
                  ageRating={book.ageRating}
                />
              </div>

              {/* Центр: метаданные + описание + действия */}
              <div className="md:col-span-5 flex flex-col justify-center relative z-20 md:pl-8">
                <div className="flex flex-wrap items-center gap-4 mb-2">
                  {book.genre && genreHref && (
                    <Link
                      to={genreHref}
                      className="bp-label-caps text-(--bp-primary) tracking-widest hover:underline underline-offset-4 transition-colors"
                    >
                      {book.genre}
                    </Link>
                  )}
                  {book.publishedYear && (
                    <span className="bp-label-caps text-(--bp-on-surface-variant) tracking-widest">
                      {book.publishedYear} г.
                    </span>
                  )}
                  {book.ageRating && (
                    <span
                      className={`bp-age-rating-badge ${
                        book.ageRating === "18+" ? "bp-age-rating-badge--adult" : ""
                      }`}
                    >
                      {book.ageRating}
                    </span>
                  )}
                  {hasTags && (
                    <>
                      <div className="h-3 w-px bg-white/10" />
                      <div className="flex flex-wrap gap-4">
                        {book.tags.slice(0, 5).map((tag) => (
                          <span
                            key={tag}
                            className="bp-label-caps bp-tag-caps text-(--bp-on-surface-variant) tracking-widest"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                <h1 className="bp-display text-[32px] md:text-5xl text-white drop-shadow-2xl mb-1 leading-[1.15]">
                  {book.title}
                </h1>
                {book.author && (
                  <h2 className="text-lg text-(--bp-primary)/90 drop-shadow-md mb-3">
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

                {series && (
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-white/80 mb-4">
                    <span className="text-white/55">Цикл:</span>
                    <Link
                      to={`/series/${series.slug}`}
                      state={{ fromBookSlug: canonicalSlug }}
                      className="font-semibold text-white hover:text-(--bp-primary) underline-offset-4 hover:underline transition-colors"
                    >
                      {series.name}
                    </Link>
                    {book.seriesOrder != null && (
                      <>
                        <span className="text-white/35">·</span>
                        <span className="text-(--bp-primary) font-medium">
                          №
                          {Number.isInteger(book.seriesOrder)
                            ? book.seriesOrder
                            : String(book.seriesOrder).replace(".", ",")}
                        </span>
                      </>
                    )}
                    {book.seriesRole === "prequel" && (
                      <>
                        <span className="text-white/35">·</span>
                        <span className="text-sky-300 font-medium">Приквел</span>
                      </>
                    )}
                    {book.seriesRole === "spin_off" && (
                      <>
                        <span className="text-white/35">·</span>
                        <span className="text-violet-300 font-medium">Спин-офф</span>
                      </>
                    )}
                    <span className="text-white/35">·</span>
                    <Link
                      to={`/series/${series.slug}`}
                      state={{ fromBookSlug: canonicalSlug }}
                      className="text-(--bp-primary) hover:underline underline-offset-4 transition-colors"
                    >
                      В каком порядке читать? →
                    </Link>
                  </p>
                )}

                {/* Описание с fade-out — видно всем */}
                {book.description && (
                  <div className="bg-black/40 backdrop-blur-xl p-6 rounded-2xl border border-white/10 shadow-2xl mb-8">
                    <div className="relative">
                      <p
                        className={`text-[15px] leading-relaxed text-white/90 max-w-prose overflow-hidden transition-all duration-500 ease-in-out ${
                          descExpanded ? "line-clamp-none" : "line-clamp-4"
                        }`}
                      >
                        {book.description}
                        <span
                          aria-hidden
                          className={`absolute bottom-0 left-0 w-full h-12 bg-linear-to-t from-black/80 to-transparent pointer-events-none transition-opacity duration-500 ${
                            descExpanded ? "opacity-0" : "opacity-100"
                          }`}
                        />
                      </p>
                      <button
                        type="button"
                        onClick={() => setDescExpanded((v) => !v)}
                        className="mt-4 flex items-center gap-2 text-(--bp-primary) hover:text-white transition-colors bp-label-caps tracking-widest"
                      >
                        <Icon
                          name={descExpanded ? "expand_less" : "expand_more"}
                          className="text-sm"
                        />
                        {descExpanded ? "Свернуть" : "Читать полностью"}
                      </button>
                    </div>
                  </div>
                )}

                {/* Действия */}
                <div
                  ref={dropdownRef}
                  className="relative flex flex-wrap items-center gap-2 sm:gap-4"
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

                  {/* «В тир-лист» — выпадающий список листов */}
                  <button
                    type="button"
                    data-analytics="cta.book.add_tierlist"
                    data-analytics-value="A"
                    onClick={onOpenTierListDropdown}
                    className="h-12 whitespace-nowrap bg-(--bp-primary) hover:bg-(--bp-primary-container) text-(--bp-on-primary) bp-label-caps bp-label-caps-compact px-3 sm:px-6 rounded-lg shadow-[0_0_20px_rgba(255,183,135,0.3)] hover:shadow-[0_0_30px_rgba(255,183,135,0.5)] transition-all flex items-center gap-2"
                  >
                    <Icon name="format_list_bulleted" className="text-sm" />
                    В тир-лист
                    <Icon
                      name="expand_more"
                      className="text-sm"
                      style={{
                        transform: tierDropdownOpen ? "rotate(180deg)" : "none",
                        transition: "transform 0.2s",
                      }}
                    />
                  </button>

                  {tierDropdownOpen && (
                    <div className="absolute top-full left-0 sm:left-auto sm:right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-primary/30 bg-(--bp-surface-container-high) backdrop-blur-xl shadow-2xl z-60 py-2">
                      <p className="bp-label-caps text-white/50 px-4 py-2 tracking-widest">
                        Добавить в тир-лист
                      </p>
                      {myTierListsLoading && (
                        <p className="px-4 py-3 text-sm text-white/60">
                          Загрузка...
                        </p>
                      )}
                      {!myTierListsLoading && myTierLists?.length === 0 && (
                        <p className="px-4 py-3 text-sm text-white/60">
                          Нет тир-листов. Создайте первый ниже.
                        </p>
                      )}
                      {!myTierListsLoading &&
                        myTierLists?.map((tl) => (
                          <button
                            key={tl.id}
                            type="button"
                            onClick={() => onAddToTierList(tl.id)}
                            className="w-full text-left px-4 py-2.5 text-sm text-white/85 hover:bg-white/10 hover:text-white transition-colors flex items-center gap-2"
                          >
                            <Icon
                              name="list_alt"
                              className="text-base text-(--bp-primary)"
                            />
                            {tl.title}
                          </button>
                        ))}

                      {/* Создание нового тир-листа прямо из выпадашки */}
                      <div className="border-t border-white/10 mt-1">
                        {!showCreateForm ? (
                          <button
                            type="button"
                            onClick={() => setShowCreateForm(true)}
                            className="w-full text-left px-4 py-2.5 text-sm text-(--bp-primary) hover:bg-white/10 hover:text-white transition-colors flex items-center gap-2"
                          >
                            <Icon name="add" className="text-base" />
                            Новый тир-лист
                          </button>
                        ) : (
                          <div className="px-3 py-2 space-y-2">
                            <input
                              autoFocus
                              value={newListTitle}
                              onChange={(e) => setNewListTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") void onCreateAndAdd();
                                if (e.key === "Escape") {
                                  setShowCreateForm(false);
                                  setNewListTitle("");
                                  setCreateListError(null);
                                }
                              }}
                              placeholder="Название тир-листа"
                              className="w-full px-3 py-2 text-sm bg-black/30 border border-white/15 rounded-lg text-white placeholder-white/40 focus:outline-none focus:border-(--bp-primary)"
                            />
                            {createListError && (
                              <p className="text-xs text-red-400">
                                {createListError}
                              </p>
                            )}
                            <button
                              type="button"
                              disabled={!newListTitle.trim() || creatingList}
                              onClick={() => void onCreateAndAdd()}
                              className="w-full px-3 py-2 text-sm rounded-lg bg-(--bp-primary) text-(--bp-on-primary) hover:bg-(--bp-primary-container) disabled:opacity-50 transition-colors"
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

                {/* Подсказка о механике сайта — под кнопками */}
                <p className="mt-3 text-xs text-white/70 leading-relaxed max-w-sm">
                  Сохраняйте книги и создавайте тир-листы из прочитанных
                </p>
                {book.readingProfile && (
                  <BookMatchBadge book={book.readingProfile} />
                )}

                {/* Scroll indicator: «Листай дальше» — сразу под кнопками действий */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 1 }}
                  className="mt-12 flex flex-col items-center gap-1 text-white/70 select-none"
                >
                  <span className="text-xs">Листай дальше</span>
                  <motion.div
                    animate={{ y: [0, 6, 0] }}
                    transition={{ duration: 2, repeat: Infinity }}
                  >
                    <Icon name="expand_more" className="text-base" />
                  </motion.div>
                </motion.div>
              </div>

              {/* Сайдбар: рейтинг */}
              <div className="md:col-span-3 pt-8 md:pt-0 md:pl-4 flex flex-col justify-center relative z-10">
                <div className="bg-black/30 backdrop-blur-md p-6 rounded-xl border border-white/10 shadow-2xl h-full">
                  {rating !== null && rating !== undefined && (
                    <div className="mb-8">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="bp-label-caps text-white/80 tracking-widest">
                          Рейтинг
                        </h3>
                        <span className="text-4xl font-bold text-(--bp-primary) drop-shadow-md">
                          {rating.toFixed(1)}
                        </span>
                      </div>
                      <RatingStars rating={rating} />
                    </div>
                  )}

                  {/* Оценить книгу: слайдер 0–10, одна оценка на пользователя */}
                  <BookRatingPanel bookId={book.id} defaultRating={rating} />

                  {/* Быстрый переход к обсуждению книги */}
                  <a
                    href="#discussion"
                    onClick={(e) => {
                      e.preventDefault();
                      document
                        .getElementById("discussion")
                        ?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className={`mt-4 ${characters.length > 0 || insightsAnchors.length > 0 ? "mb-3" : "mb-6"} flex items-center justify-between p-3 rounded-lg border border-primary/30 bg-primary/5 hover:bg-primary/10 transition-colors group`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon name="comment" className="text-primary text-base" />
                      <span className="text-xs text-white/90 font-medium group-hover:text-primary transition-colors">
                        {comments.total > 0
                          ? `${comments.total} ${pluralize(comments.total, ["мысль", "мысли", "мыслей"])}`
                          : "Обсуждение книги"}
                      </span>
                    </div>
                  </a>

                  {/* Быстрый переход к ключевым героям */}
                  {characters.length > 0 && (
                    <a
                      href="#characters"
                      onClick={(e) => {
                        e.preventDefault();
                        document
                          .getElementById("characters")
                          ?.scrollIntoView({ behavior: "smooth" });
                      }}
                      className={`${insightsAnchors.length > 0 ? "mb-3" : "mb-6"} flex items-center justify-between p-3 rounded-lg border border-primary/30 bg-primary/5 hover:bg-primary/10 transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--bp-primary)`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon
                          name="groups"
                          className="text-primary text-base"
                        />
                        <span className="text-xs text-white/90 font-medium group-hover:text-primary transition-colors">
                          Ключевые герои ({characters.length})
                        </span>
                      </div>
                    </a>
                  )}

                  {/* Быстрый переход к заполненным смысловым секциям */}
                  {insightsAnchors.map((section, idx) => (
                    <a
                      key={section.id}
                      href={`#${section.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        document
                          .getElementById(section.id)
                          ?.scrollIntoView({ behavior: "smooth" });
                      }}
                      className={`${idx === insightsAnchors.length - 1 ? "mb-6" : "mb-3"} flex items-center justify-between p-3 rounded-lg border border-primary/30 bg-primary/5 hover:bg-primary/10 transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--bp-primary)`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon
                          name={section.icon}
                          className="text-primary text-base"
                        />
                        <span className="text-xs text-white/90 font-medium group-hover:text-primary transition-colors">
                          {section.label}
                        </span>
                      </div>
                    </a>
                  ))}

                  {affiliateLinks.length > 0 && (
                    <div>
                      <h3 className="bp-label-caps text-white/80 tracking-widest mb-4">
                        Где читать
                      </h3>
                      <div className="flex flex-col gap-3">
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
                              className="bp-glass-panel p-3 rounded-lg flex items-center gap-4 hover:bg-white/10 border border-white/10 transition-all hover:shadow-lg group overflow-hidden"
                            >
                              <span className="text-[15px] text-white font-medium ml-2">
                                {link.name}
                              </span>
                            </a>
                            {link.disclaimer && (
                              <p className="text-[9px] text-white/20 mt-1 leading-tight px-1">
                                {link.disclaimer}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Telegram — видео о возможностях сервиса */}
                  <a
                    href={COMMUNITY_LINKS.telegram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 bp-glass-panel p-3 rounded-lg flex items-center gap-3 hover:bg-white/10 border border-white/10 transition-all hover:shadow-lg group"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      className="w-5 h-5 text-blue-400 group-hover:text-blue-300 shrink-0 transition-colors"
                    >
                      <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0Zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635Z" />
                    </svg>
                    <span className="text-[15px] text-white font-medium">
                      Возможности сервиса
                    </span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* ── Погружение в контекст ── */}
        {contextChain.length > 0 && <BookContextChain items={contextChain} />}

        {/* ── Гид по чтению (AI-паспорт) ── */}
        {book.readingGuide && <BookReadingGuide guide={book.readingGuide} />}

        {/* ── Смысловые блоки книги ── */}
        {hasBookInsights(insights) && (
          <section
            aria-label="Смысловые блоки книги"
            className="relative py-12 border-t border-primary/20 bg-(--bp-surface-container-lowest)"
          >
            <div className="max-w-275 mx-auto px-4 md:px-5">
              <BookInsights insights={book.bookInsights} />
            </div>
          </section>
        )}

        {/* ── Ключевые герои ── */}
        <BookCharacters key={book.id} characters={characters} />

        {/* ── Book Match — совместимость читателя и книги ── */}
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

        {/* ── Обсуждение ── */}
        <BookComments
          slug={slug}
          initialItems={comments.items}
          initialTotal={comments.total}
        />

        {/* ── Другие книги автора ── */}
        {otherBooksByAuthor.length > 0 && (
          <section className="relative py-12">
            <div className="max-w-275 mx-auto px-4 md:px-5">
              <h2 className="bp-display text-white text-xl md:text-2xl mb-6">
                Другие книги автора
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                {otherBooksByAuthor.map((b) => (
                  <BookCardLink key={b.id} book={b} />
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ── Похожие книги ── */}
        {similarBooks.length > 0 && (
          <section className="relative py-12 border-t border-primary/20">
            <div className="max-w-275 mx-auto px-4 md:px-5">
              <h2 className="bp-display text-white text-xl md:text-2xl mb-6">
                Похожие книги
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                {similarBooks.slice(0, 4).map((b) => (
                  <BookCardLink key={b.id} book={b} />
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ── Встречается в тир-листах ── */}
        {tierLists.length > 0 && (
          <section className="relative pt-4 pb-12 border-t border-primary/20">
            <div className="max-w-275 mx-auto px-4 md:px-5">
              <h2 className="bp-display text-white text-xl md:text-2xl mb-6">
                Встречается в тир-листах
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {tierLists.map((tl) => (
                  <Link
                    key={tl.id}
                    to={`/tier-lists/${tl.slug || tl.id}`}
                    className="group relative flex items-center gap-3 px-4 py-3 rounded-xl border border-white/5 hover:border-(--bp-primary)/30 bg-linear-to-r from-(--bp-primary)/5 to-transparent hover:from-(--bp-primary)/10 transition-all duration-300"
                  >
                    <Icon
                      name="format_list_numbered"
                      className="text-(--bp-primary) text-xl opacity-70 group-hover:opacity-100 transition-opacity"
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="text-white/80 group-hover:text-white text-sm font-medium transition-colors line-clamp-1">
                        {tl.title}
                      </span>
                      <span className="text-white/70 text-xs">
                        {tl.authorUsername}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ── В подборках ── */}
        {collections.length > 0 && (
          <section className="relative pt-4 pb-12 border-t border-primary/20">
            <div className="max-w-275 mx-auto px-4 md:px-5">
              <h2 className="bp-display text-white text-xl md:text-2xl mb-6">
                В подборках
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {collections.map((c) => (
                  <Link
                    key={c.id}
                    to={`/collections/${c.slug}`}
                    className="group relative flex items-center gap-3 px-4 py-3 rounded-xl border border-white/5 hover:border-(--bp-tertiary)/30 bg-linear-to-r from-(--bp-tertiary)/5 to-transparent hover:from-(--bp-tertiary)/10 transition-all duration-300"
                  >
                    <Icon
                      name="collections_bookmark"
                      className="text-(--bp-tertiary) text-xl opacity-70 group-hover:opacity-100 transition-opacity"
                    />
                    <span className="text-white/80 group-hover:text-white text-sm font-medium transition-colors line-clamp-1">
                      {c.title}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ── У знаменитостей ── */}
        {celebrities.length > 0 && (
          <section className="relative py-12 border-t border-primary/20">
            <div className="max-w-275 mx-auto px-4 md:px-5">
              <h2 className="bp-display text-white text-xl md:text-2xl mb-6">
                У знаменитостей
              </h2>
              <div className="flex flex-wrap gap-3">
                {celebrities.map((c) => (
                  <Link
                    key={c.id}
                    to={`/celebrities/${c.slug}`}
                    className="bp-glass-panel px-4 py-2.5 rounded-lg border border-white/10 hover:border-primary/50 text-white/80 hover:text-white text-sm transition-colors"
                  >
                    {c.name}
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ── Призыв к регистрации для гостей ── */}
        <BookSignUpCta redirectTo={`/books/${slug}`} />
      </main>

      <Footer />
      <MobileBottomNav />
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
      <div className="flex items-center gap-1">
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
        className="text-xl shrink-0 text-(--bp-primary) drop-shadow-[0_0_8px_rgba(255,183,135,0.5)]"
        style={{ fontVariationSettings: "'FILL' 1" }}
      />
    );
  }
  if (variant === "empty") {
    return <Icon name="star" className="text-xl shrink-0 text-white/30" />;
  }
  const pct = Math.round((fraction ?? 0) * 100 * 10) / 10;
  return (
    <span className="text-xl shrink-0 relative inline-flex items-center">
      <Icon
        name="star"
        className="absolute inset-0 text-white/30"
        aria-hidden
        style={{ fontVariationSettings: "'FILL' 0" }}
      />
      <Icon
        name="star"
        className="relative"
        aria-hidden
        style={{
          fontVariationSettings: "'FILL' 1",
          backgroundImage: `linear-gradient(to right, var(--bp-primary) ${pct}%, transparent ${pct}%)`,
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          color: "transparent",
        }}
      />
    </span>
  );
}

function BookCardLink({
  book,
}: {
  book: { slug: string | null; title: string; coverImageUrl: string };
}) {
  if (!book.slug) return null;
  return (
    <Link
      to={`/books/${book.slug}`}
      data-analytics="cta.book.similar_click"
      data-analytics-value="A"
      onClick={rememberBookReturnScroll}
      className="group block hover:-translate-y-3 hover:scale-[1.02] transition-all duration-500 ease-out"
    >
      <div className="aspect-2/3 rounded-lg overflow-hidden mb-3 border border-white/10 shadow-lg bp-book-hover-lift">
        {book.coverImageUrl ? (
          <img
            src={book.coverImageUrl}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full bg-(--bp-surface-container-high) flex items-center justify-center">
            <span className="text-white/50 text-sm text-center px-4">
              {book.title}
            </span>
          </div>
        )}
      </div>
      <h3 className="text-white/90 group-hover:text-(--bp-primary) transition-colors line-clamp-1 text-sm font-semibold">
        {book.title}
      </h3>
    </Link>
  );
}

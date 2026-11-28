import { useState, type RefObject } from "react";
import { Link } from "react-router-dom";
import { Breadcrumbs } from "@/components/SEO/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { BookMatchBadge } from "@/features/book-match/components";
import { pluralize } from "@/utils/pluralize";
import type { BookPageViewProps } from "../../BookPageTypes";
import { ComicButton, ComicSticker } from "../ui/ComicPrimitives";
import { ComicRatingPanel } from "./ComicRatingPanel";

interface ComicHeroProps extends BookPageViewProps {
  heroRef: RefObject<HTMLElement | null>;
}

export function ComicHero({
  heroRef,
  canonicalSlug,
  data,
  breadcrumbs,
  genreHref,
  isWantToRead,
  onBack,
  onWantToRead,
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
}: ComicHeroProps) {
  const [descExpanded, setDescExpanded] = useState(false);

  const { book, author, series, comments, characters = [] } = data;
  const rating = book.rating;

  const isLongDescription = Boolean(
    book.description && book.description.length > 420,
  );

  return (
    <header ref={heroRef} className="pt-20 md:pt-24 pb-8 md:pb-12">
      <div className="bpc-wrap">
        {/* Назад + хлебные крошки */}
        <div className="flex items-center justify-between gap-4 mb-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider font-bold text-(--bpc-muted) hover:text-(--bpc-yellow) transition-colors"
          >
            <Icon name="arrow_back" className="text-base" />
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

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(230px,290px)_1fr] gap-y-6 lg:gap-x-12 lg:gap-y-6 items-start">
          {/* 1. Обложка в комикс-рамке со стикерами (на мобильных сверху, на lg+ левая колонка строка 1) */}
          <div className="w-full max-w-65 sm:max-w-75 lg:max-w-none mx-auto lg:col-start-1 lg:row-start-1">
            <div className="bpc-cover-frame">
              {book.ageRating && (
                <ComicSticker
                  color="magenta"
                  rotate={6}
                  className="absolute -top-3 -right-2 sm:-right-3 z-10"
                >
                  {book.ageRating}
                </ComicSticker>
              )}
              {book.publishedYear && (
                <ComicSticker
                  color="yellow"
                  rotate={-6}
                  className="absolute top-[16%] -left-2 sm:-left-4 z-10"
                >
                  {book.publishedYear}
                </ComicSticker>
              )}
              {series && book.seriesOrder != null && (
                <ComicSticker
                  color="violet"
                  rotate={4}
                  className="absolute bottom-[12%] -right-2 sm:-right-3 z-10"
                >
                  Цикл №
                  {Number.isInteger(book.seriesOrder)
                    ? book.seriesOrder
                    : String(book.seriesOrder).replace(".", ",")}
                </ComicSticker>
              )}

              <div className="bpc-cover-art aspect-2/3">
                {book.coverImageUrl ? (
                  <img
                    src={book.coverImageUrl}
                    alt={`Обложка книги «${book.title}»`}
                    className="w-full h-full object-cover"
                    fetchPriority="high"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-linear-to-br from-(--bpc-grape) to-(--bpc-magenta)">
                    <span className="bpc-font-comic text-xl text-(--bpc-yellow) bpc-shadow-sm">
                      {book.title}
                    </span>
                    {book.author && (
                      <span className="mt-2 text-xs text-white/80">
                        {book.author}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 2. Основной контент: H1, автор, цикл, жанр/теги, описание, CTA, якоря и бейдж ДНК
                 (на мобильных сразу после обложки, на lg+ вся правая колонка) */}
          <div className="min-w-0 lg:col-start-2 lg:row-start-1 lg:row-span-2">
            <h1 className="bpc-font-comic bpc-shadow-title text-[clamp(28px,5.2vw,58px)] leading-[1.02] text-(--bpc-yellow) wrap-break-word mb-2">
              {book.title}
            </h1>

            {book.author && (
              <div className="bpc-font-comic text-xs sm:text-sm tracking-[0.12em] text-[#ff9dc0] mb-1.5">
                {author?.slug ? (
                  <Link
                    to={`/authors/${author.slug}`}
                    className="hover:text-(--bpc-yellow) transition-colors border-b-2 border-(--bpc-magenta) pb-0.5"
                  >
                    {book.author}
                  </Link>
                ) : (
                  book.author
                )}
              </div>
            )}

            {series && (
              <p className="text-[13.5px] text-(--bpc-muted) mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>Цикл</span>
                <Link
                  to={`/series/${series.slug}?from=${canonicalSlug}`}
                  className="text-(--bpc-yellow) font-semibold border-b-2 border-(--bpc-magenta) hover:text-white transition-colors"
                >
                  {series.name}
                </Link>
                {book.seriesOrder != null && (
                  <span>
                    · №
                    {Number.isInteger(book.seriesOrder)
                      ? book.seriesOrder
                      : String(book.seriesOrder).replace(".", ",")}
                  </span>
                )}
                <span>·</span>
                <Link
                  to={`/series/${series.slug}?from=${canonicalSlug}`}
                  className="text-(--bpc-yellow) border-b-2 border-(--bpc-magenta) hover:text-white transition-colors"
                >
                  в каком порядке читать →
                </Link>
              </p>
            )}

            {/* Жанр и теги — над описанием */}
            {(book.genre || book.tags.length > 0) && (
              <div className="bpc-ticker mt-4">
                <ul className="flex flex-wrap gap-x-6 gap-y-2 list-none m-0 p-0 text-[13px] text-(--bpc-body)">
                  {book.genre && (
                    <li>
                      <strong className="bpc-font-comic text-[11px] text-(--bpc-yellow) mr-1.5">
                        Жанр
                      </strong>
                      {genreHref ? (
                        <Link
                          to={genreHref}
                          className="underline decoration-(--bpc-magenta) decoration-2 underline-offset-4 hover:text-(--bpc-yellow)"
                        >
                          {book.genre}
                        </Link>
                      ) : (
                        book.genre
                      )}
                    </li>
                  )}
                  {book.tags.length > 0 && (
                    <li>
                      <strong className="bpc-font-comic text-[11px] text-(--bpc-yellow) mr-1.5">
                        Теги
                      </strong>
                      {book.tags.slice(0, 6).map((tag, idx) => (
                        <span key={tag}>
                          {idx > 0 && ", "}#{tag}
                        </span>
                      ))}
                    </li>
                  )}
                </ul>
              </div>
            )}

            {/* Caption-box «О ЧЁМ ЭТО» */}
            {book.description && (
              <div className="bpc-caption mt-6 mb-5">
                <span className="bpc-caption-label bpc-font-comic">
                  О чём это
                </span>
                <p
                  className={`m-0 ${
                    !descExpanded && isLongDescription ? "line-clamp-7" : ""
                  }`}
                >
                  {book.description}
                </p>
                {isLongDescription && (
                  <button
                    type="button"
                    onClick={() => setDescExpanded((v) => !v)}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-(--bpc-magenta) underline underline-offset-4 hover:text-(--bpc-grape)"
                  >
                    {descExpanded ? "Свернуть" : "Читать полностью"}
                  </button>
                )}
              </div>
            )}

            {/* CTA-ряд + выпадашка тир-листов */}
            <div
              ref={dropdownRef}
              className="relative flex flex-wrap items-center gap-3 mt-5"
            >
              <ComicButton
                variant="primary"
                data-analytics="cta.book.want_to_read"
                data-analytics-value="B"
                onClick={onWantToRead}
                className="flex-1 sm:flex-none"
              >
                <Icon
                  name="bookmarks"
                  className="text-base"
                  style={{
                    fontVariationSettings: isWantToRead
                      ? "'FILL' 1"
                      : "'FILL' 0",
                  }}
                />
                {isWantToRead ? "Уже в плане" : "+ Хочу прочитать"}
              </ComicButton>

              <ComicButton
                variant="ghost"
                data-analytics="cta.book.add_tierlist"
                data-analytics-value="B"
                onClick={onOpenTierListDropdown}
                className="flex-1 sm:flex-none"
              >
                <Icon name="format_list_bulleted" className="text-base" />
                В тир-лист
                <Icon
                  name="expand_more"
                  className="text-base"
                  style={{
                    transform: tierDropdownOpen ? "rotate(180deg)" : "none",
                    transition: "transform 0.2s",
                  }}
                />
              </ComicButton>

              {tierDropdownOpen && (
                <div className="absolute top-full left-0 mt-3 w-72 max-w-[calc(100vw-2rem)] border-[3px] border-white bg-(--bpc-ink) shadow-[6px_6px_0_var(--bpc-magenta)] z-50 py-2">
                  <p className="bpc-font-comic text-[10px] text-(--bpc-yellow) px-4 py-2">
                    Добавить в тир-лист
                  </p>
                  {myTierListsLoading && (
                    <p className="px-4 py-3 text-sm text-(--bpc-muted)">
                      Загрузка...
                    </p>
                  )}
                  {!myTierListsLoading && myTierLists?.length === 0 && (
                    <p className="px-4 py-3 text-sm text-(--bpc-muted)">
                      Нет тир-листов. Создайте первый ниже.
                    </p>
                  )}
                  {!myTierListsLoading &&
                    myTierLists?.map((tl) => (
                      <button
                        key={tl.id}
                        type="button"
                        onClick={() => onAddToTierList(tl.id)}
                        className="w-full text-left px-4 py-2.5 text-sm text-white hover:bg-(--bpc-grape) hover:text-(--bpc-yellow) transition-colors flex items-center gap-2"
                      >
                        <Icon
                          name="list_alt"
                          className="text-base text-(--bpc-yellow)"
                        />
                        <span className="truncate">{tl.title}</span>
                      </button>
                    ))}

                  <div className="border-t border-white/20 mt-1">
                    {!showCreateForm ? (
                      <button
                        type="button"
                        onClick={() => setShowCreateForm(true)}
                        className="w-full text-left px-4 py-2.5 text-sm font-bold text-(--bpc-yellow) hover:bg-(--bpc-grape) transition-colors flex items-center gap-2"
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
                          className="w-full px-3 py-2 text-sm bg-black/40 border-2 border-white text-white placeholder-white/45 focus:outline-none focus:border-(--bpc-yellow)"
                        />
                        {createListError && (
                          <p className="text-xs text-[#ff7aa2]">
                            {createListError}
                          </p>
                        )}
                        <ComicButton
                          variant="primary"
                          disabled={!newListTitle.trim() || creatingList}
                          onClick={() => void onCreateAndAdd()}
                          className="w-full py-2! text-xs! disabled:opacity-50"
                        >
                          {creatingList ? "Создание..." : "Создать и добавить"}
                        </ComicButton>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Быстрые якоря */}
            <div className="flex flex-wrap items-center gap-2.5 mt-4">
              <a
                href="#discussion"
                onClick={(e) => {
                  e.preventDefault();
                  document
                    .getElementById("discussion")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
                className="bpc-btn bpc-font-comic bpc-btn--mini no-underline"
              >
                <Icon name="comment" className="text-sm" />
                {comments.total > 0
                  ? `${comments.total} ${pluralize(comments.total, "мысль", "мысли", "мыслей")}`
                  : "Обсуждение"}
              </a>
              {characters.length > 0 && (
                <a
                  href="#characters"
                  onClick={(e) => {
                    e.preventDefault();
                    document
                      .getElementById("characters")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="bpc-btn bpc-font-comic bpc-btn--mini no-underline"
                >
                  <Icon name="groups" className="text-sm" />
                  Герои ({characters.length})
                </a>
              )}
              <a
                href="https://t.me/BookStrata"
                target="_blank"
                rel="noopener noreferrer"
                className="bpc-btn bpc-font-comic bpc-btn--mini no-underline"
              >
                Telegram
              </a>
            </div>

            {/* Компактный бейдж совместимости ДНК */}
            {book.readingProfile && (
              <div className="mt-3">
                <BookMatchBadge book={book.readingProfile} />
              </div>
            )}
          </div>

          {/* 3. Рейтинг и оценка: на мобильных после описания и CTA, на lg+ прямо под обложкой */}
          <div className="w-full max-w-md lg:max-w-none mx-auto lg:col-start-1 lg:row-start-2">
            <ComicRatingPanel bookId={book.id} defaultRating={rating} />
          </div>
        </div>
      </div>
    </header>
  );
}

import { useRef, useState, type RefObject } from "react";
import { Link } from "react-router-dom";
import { Breadcrumbs } from "@/components/SEO/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { BookMatchIndicator } from "@/features/book-match/components";
import { pluralize } from "@/lib/plural";
import { COMMUNITY_LINKS } from "@/lib/communityLinks";
import { SERIES_ROLE_META } from "@/lib/seriesRoles";
import type { BookPageViewProps } from "../../BookPageTypes";
import { ComicButton } from "../ui/ComicPrimitives";
import { ShelfStatusControl } from "@/components/ShelfStatusControl/ShelfStatusControl";
import { ComicLiveCover } from "./ComicLiveCover";
import { ComicRatingPanel } from "./ComicRatingPanel";
import { BookFactsTeaser } from "../../BookFactsTeaser";
import { splitContextChain } from "../../contextChain";

interface ComicHeroProps extends BookPageViewProps {
  heroRef: RefObject<HTMLElement | null>;
}

export function ComicHero({
  heroRef,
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
  onAddToTierList,
  onOpenTierList,
  myTierListMemberships,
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
  // Обложка в рамке — источник полёта книги на полку при добавлении (flyOnAdd ниже)
  const coverRef = useRef<HTMLDivElement>(null);

  const { book, author, series, comments, characters = [] } = data;
  // Первый факт рубрики показывается полностью в hero (§9.2)
  const { facts } = splitContextChain(book.contextChain);
  const heroFact = facts[0] ?? null;
  const remainingFacts = Math.max(facts.length - 1, 0);
  // «В тир-листах: N» — только те списки, где книга уже стоит (§3.3)
  const addedToTierListsCount = myTierListMemberships.filter(
    (membership) => membership.isInList,
  ).length;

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

        <div className="grid grid-cols-1 lg:grid-cols-[clamp(200px,22vw,288px)_minmax(0,1fr)] gap-y-6 lg:gap-x-10 lg:gap-y-6 items-start">
          {/* 1. Обложка в комикс-рамке со стикерами и поддержкой живого видео (на мобильных сверху, на lg+ слева) */}
          <div className="w-full max-w-65 sm:max-w-75 lg:max-w-none mx-0 lg:col-start-1 lg:row-start-1">
            <ComicLiveCover
              ref={coverRef}
              coverImageUrl={book.coverImageUrl}
              liveVideoUrl={book.animatedCoverUrl}
              title={book.title}
              author={book.author}
              ageRating={book.ageRating}
              publishedYear={book.publishedYear}
              seriesOrder={book.seriesOrder}
              hasSeries={Boolean(series)}
            />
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
                  to={`/series/${series.slug}`}
                  state={{ fromBookSlug: canonicalSlug }}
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
                {book.seriesRole &&
                  book.seriesRole !== "main" &&
                  SERIES_ROLE_META[book.seriesRole] && (
                    <span
                      className={`ml-1 inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${SERIES_ROLE_META[book.seriesRole].badgeClass}`}
                    >
                      {SERIES_ROLE_META[book.seriesRole].label}
                    </span>
                  )}
                <span>·</span>
                <Link
                  to={`/series/${series.slug}`}
                  state={{ fromBookSlug: canonicalSlug }}
                  className="text-(--bpc-yellow) border-b-2 border-(--bpc-magenta) hover:text-white transition-colors"
                >
                  в каком порядке читать →
                </Link>
              </p>
            )}

            {/* Жанр, теги и объём — над описанием */}
            {(book.genre || book.tags.length > 0 || book.pageCount) && (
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
                      {book.tags.slice(0, 5).map((tag, idx) => (
                        <span key={tag}>
                          {idx > 0 && ", "}#{tag}
                        </span>
                      ))}
                    </li>
                  )}
                  {book.pageCount ? (
                    <li>
                      <strong className="bpc-font-comic text-[11px] text-(--bpc-yellow) mr-1.5">
                        Объём
                      </strong>
                      {book.pageCount}{" "}
                      {pluralize(book.pageCount, [
                        "страница",
                        "страницы",
                        "страниц",
                      ])}
                    </li>
                  ) : null}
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
                    !descExpanded ? "line-clamp-7" : ""
                  }`}
                >
                  {book.description}
                </p>
                <button
                  type="button"
                  onClick={() => setDescExpanded((v) => !v)}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-(--bpc-magenta) underline underline-offset-4 hover:text-(--bpc-grape)"
                >
                  {descExpanded ? "Свернуть" : "Читать полностью"}
                </button>
              </div>
            )}

            {/* CTA-ряд + выпадашка тир-листов */}
            <div
              ref={dropdownRef}
              className="relative flex flex-wrap items-center gap-3 mt-5"
            >
              <ShelfStatusControl
                variant="comic"
                bookId={shelfBookId}
                bookData={shelfBookData}
                onStatusChange={onShelfStatusChange}
                split
                flyOnAdd
                flySourceRef={coverRef}
                className="flex-1 sm:flex-none"
                buttonClassName="flex-1"
              />

              <ComicButton
                variant="ghost"
                data-analytics="cta.book.add_tierlist"
                data-analytics-value="B"
                onClick={onOpenTierListDropdown}
                className="flex-1 sm:flex-none"
              >
                <Icon name="format_list_bulleted" className="text-base" />
                {addedToTierListsCount > 0
                  ? `В тир-листах: ${addedToTierListsCount}`
                  : "В тир-лист"}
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
                  {myTierListMemberships.length === 0 && (
                    <p className="px-4 py-3 text-sm text-(--bpc-muted)">
                      Нет тир-листов. Создайте первый ниже.
                    </p>
                  )}
                  {myTierListMemberships.map((membership) => (
                    <button
                      key={membership.tierListId}
                      type="button"
                      onClick={() =>
                        membership.isInList
                          ? onOpenTierList(membership.tierListId)
                          : onAddToTierList(membership.tierListId)
                      }
                      className="w-full text-left px-4 py-2.5 text-sm text-white hover:bg-(--bpc-grape) hover:text-(--bpc-yellow) transition-colors flex items-start gap-2"
                    >
                      <Icon
                        name={
                          membership.isInList ? "check_circle" : "list_alt"
                        }
                        className={`text-base ${
                          membership.isInList
                            ? "text-(--bpc-yellow)"
                            : "text-(--bpc-muted)"
                        }`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">
                          {membership.title}
                        </span>
                        {membership.isInList && (
                          <span className="mt-0.5 flex items-center gap-1.5 text-[11px] leading-4 text-(--bpc-muted)">
                            {membership.tierTitle ? (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="inline-block h-2.5 w-2.5 rounded-full"
                                  style={{
                                    backgroundColor:
                                      membership.tierColor ??
                                      "var(--bpc-yellow)",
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
                          className="text-[14px] text-(--bpc-muted)"
                        />
                      )}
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

            {heroFact && (
              <div className="mt-5 max-w-xl">
                <BookFactsTeaser
                  variant="comic"
                  fact={heroFact}
                  remaining={remainingFacts}
                  onMoreClick={() => {
                    document
                      .getElementById("context")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                />
              </div>
            )}

            {/* Подсказка о механике сайта — под кнопками */}
            <p className="mt-3 text-xs text-(--bpc-muted) leading-relaxed max-w-sm">
              Сохраняйте книги и создавайте тир-листы из прочитанных
            </p>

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
                  ? `${comments.total} ${pluralize(comments.total, ["мысль", "мысли", "мыслей"])}`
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
                href={COMMUNITY_LINKS.telegram}
                target="_blank"
                rel="noopener noreferrer"
                className="bpc-btn bpc-font-comic bpc-btn--mini no-underline"
              >
                Telegram
              </a>
            </div>

            {/* Индикатор совместимости: ДНК, ручная настройка или «узнать» */}
            {book.readingProfile && (
              <div className="mt-3">
                <BookMatchIndicator book={book.readingProfile} />
              </div>
            )}

            {/* Польза гида и отсутствие полного текста — после совместимости (§2) */}
            <p className="mt-3 flex items-start gap-2 text-[12.5px] leading-[18px] text-(--bpc-muted)">
              <Icon
                name="menu_book"
                className="mt-px shrink-0 text-base text-(--bpc-yellow)"
              />
              <span>
                <strong className="bpc-font-comic text-[10.5px] tracking-wider text-(--bpc-yellow)">
                  ГИД БЕЗ СПОЙЛЕРОВ
                </strong>{" "}
                — поможем понять, подойдёт ли вам книга. Полного текста и файла
                для скачивания здесь нет.
              </span>
            </p>

          </div>

          {/* 3. Рейтинг и оценка: на мобильных после описания и CTA, на lg+ прямо под обложкой */}
          <div className="w-full max-w-md lg:max-w-none mx-auto lg:col-start-1 lg:row-start-2">
            <ComicRatingPanel
              bookId={book.id}
              externalRating={book.externalRating ?? null}
            />
          </div>
        </div>
      </div>
    </header>
  );
}

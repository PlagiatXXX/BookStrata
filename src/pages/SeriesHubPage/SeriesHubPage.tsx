import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { SEOHead } from "@/components/SEO/SEOHead";
import { Breadcrumbs } from "@/components/SEO/Breadcrumbs";
import { Header } from "@/ui/Header";
import { Footer } from "@/ui/Footer";
import { MobileBottomNav } from "@/ui/MobileBottomNav";
import { pluralize } from "@/lib/plural";
import type { PublicSeriesSort, PublicSeriesSummary } from "@/lib/seriesApi";
import { resolveGenreTopicHref } from "@/pages/SeriesPage/seriesInsights";
import { useSeriesHub } from "./hooks/useSeriesHub";

const SITE_URL = import.meta.env.VITE_SITE_URL || "https://bookstrata.ru";
const PAGE_SIZE = 48;

/** Ширины skeleton-пилюль жанров при первой загрузке: высота ряда как у реальных кнопок. */
const GENRE_SKELETON_WIDTHS = [110, 80, 150, 95, 70, 130, 105, 85, 140, 90, 75, 120];

const SORT_OPTIONS: { value: PublicSeriesSort; label: string }[] = [
  { value: "popular", label: "По рейтингу" },
  { value: "books", label: "По числу книг" },
  { value: "name", label: "По алфавиту" },
];

function SeriesCoversCollage({ item }: { item: PublicSeriesSummary }) {
  const covers =
    item.previewCovers.length > 0
      ? item.previewCovers.slice(0, 3)
      : item.coverImageUrl
        ? [item.coverImageUrl]
        : [];

  if (covers.length === 0) {
    return (
      <div className="w-24 aspect-2/3 rounded-lg border border-white/10 bg-black/40 flex items-center justify-center text-[11px] text-white/40 text-center px-2 shrink-0">
        {item.name}
      </div>
    );
  }

  if (covers.length === 1) {
    return (
      <div className="w-20 aspect-2/3 rounded-lg overflow-hidden border border-white/15 bg-black/40 shrink-0 shadow-md">
        <img
          src={covers[0]}
          alt={item.name}
          width={80}
          height={120}
          loading="lazy"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className="flex items-center -space-x-6 shrink-0 pr-1">
      {covers.map((src, idx) => (
        <div
          key={src}
          className="w-16 aspect-2/3 rounded-lg overflow-hidden border border-white/20 bg-black/50 shadow-lg transition-transform duration-300 group-hover:translate-x-0.5"
          style={{ zIndex: covers.length - idx }}
        >
          <img
            src={src}
            alt={idx === 0 ? item.name : ""}
            width={64}
            height={96}
            loading="lazy"
            className="w-full h-full object-cover"
          />
        </div>
      ))}
    </div>
  );
}

export default function SeriesHubPage() {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedGenre, setSelectedGenre] = useState("");
  const [sort, setSort] = useState<PublicSeriesSort>("popular");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const { data, isLoading, isFetching, isError, refetch } = useSeriesHub({
    q: debouncedQuery,
    genre: selectedGenre,
    sort,
    page,
    limit: PAGE_SIZE,
  });

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const availableGenres = data?.availableGenres ?? [];
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const breadcrumbs = [
    { name: "Главная", url: "/" },
    { name: "Циклы книг", url: "/series" },
  ];

  const description =
    "Каталог книжных циклов и серий на BookStrata: в каком порядке читать книги, роль приквелов, годы публикации и анализ Reading DNA для каждой части.";

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Книжные циклы и серии книг",
    description,
    url: `${SITE_URL}/series`,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: items.length,
      itemListElement: items.map((s, idx) => ({
        "@type": "ListItem",
        position: (page - 1) * PAGE_SIZE + idx + 1,
        name: s.name,
        url: `${SITE_URL}/series/${s.slug}`,
      })),
    },
  };

  const resetFilters = () => {
    setSearchInput("");
    setDebouncedQuery("");
    setSelectedGenre("");
    setSort("popular");
    setPage(1);
  };

  return (
    <div className="min-h-screen bg-[#101418] text-white flex flex-col">
      <SEOHead
        title="Книжные циклы и серии книг — в каком порядке читать"
        description={description}
        url="/series"
        type="website"
        breadcrumbs={breadcrumbs}
      />
      <Helmet>
        <script type="application/ld+json">
          {JSON.stringify(collectionJsonLd)}
        </script>
      </Helmet>

      <Header showSearch={false} />

      <main className="flex-1 pt-24 pb-20">
        <div className="max-w-6xl mx-auto px-4 md:px-6">
          <div className="hidden md:block mb-4">
            <Breadcrumbs
              items={breadcrumbs.map((b) => ({ label: b.name, href: b.url }))}
            />
          </div>

          {/* Шапка хаба */}
          <header className="mb-8 p-6 md:p-8 rounded-2xl border border-white/10 bg-white/3">
            <p className="text-xs uppercase tracking-widest text-amber-300/90 font-semibold mb-2">
              Каталог циклов
            </p>
            <h1 className="text-3xl md:text-4xl font-bold text-white leading-tight mb-3">
              Книжные циклы и серии книг
            </h1>
            <p className="text-[15px] leading-relaxed text-white/75 max-w-2xl">
              {description}
            </p>
            {/* Строка счётчика рендерится всегда (min-h = высота строки text-xs):
                без неё появление текста после загрузки данных сдвигало фильтры вниз (CLS). */}
            <p className="mt-4 min-h-4 text-xs text-white/55">
              {data ? (
                <>
                  В каталоге {total}{" "}
                  {pluralize(total, ["цикл", "цикла", "циклов"])}
                </>
              ) : (
                <span data-testid="series-count-placeholder">&nbsp;</span>
              )}
            </p>
          </header>

          {/* Панель поиска, сортировки и жанров */}
          <section
            aria-label="Поиск и фильтры циклов"
            className="mb-8 space-y-4"
          >
            <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
              <div className="relative flex-1 max-w-md">
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Найти цикл или автора…"
                  aria-label="Поиск по циклам и авторам"
                  className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm text-white placeholder:text-white/40 transition-colors hover:border-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                />
              </div>

              <div
                role="group"
                aria-label="Сортировка циклов"
                className="flex flex-wrap items-center gap-2"
              >
                {SORT_OPTIONS.map((opt) => {
                  const active = sort === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setSort(opt.value);
                        setPage(1);
                      }}
                      aria-pressed={active}
                      className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                        active
                          ? "bg-amber-400 text-[#101418]"
                          : "bg-white/5 border border-white/10 text-white/75 hover:border-white/25 hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {availableGenres.length > 0 ? (
              <div
                role="group"
                aria-label="Фильтр по жанру"
                className="flex flex-wrap items-center gap-2"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGenre("");
                    setPage(1);
                  }}
                  aria-pressed={selectedGenre === ""}
                  className={`px-3 py-1.5 rounded-full text-xs transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    selectedGenre === ""
                      ? "bg-amber-400/20 border border-amber-400/60 text-amber-200"
                      : "bg-white/4 border border-white/10 text-white/65 hover:border-white/25 hover:text-white"
                  }`}
                >
                  Все жанры
                </button>
                {availableGenres.map((genre) => {
                  const active = selectedGenre === genre;
                  return (
                    <button
                      key={genre}
                      type="button"
                      onClick={() => {
                        setSelectedGenre(active ? "" : genre);
                        setPage(1);
                      }}
                      aria-pressed={active}
                      className={`px-3 py-1.5 rounded-full text-xs transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                        active
                          ? "bg-amber-400/20 border border-amber-400/60 text-amber-200"
                          : "bg-white/4 border border-white/10 text-white/65 hover:border-white/25 hover:text-white"
                      }`}
                    >
                      {genre}
                    </button>
                  );
                })}
              </div>
            ) : isLoading && !data ? (
              /* Skeleton жанров при первой загрузке: те же высота ряда и отступы,
                 что у реальных кнопок, — блок не «появляется» после данных (CLS). */
              <div
                role="group"
                aria-label="Фильтр по жанру"
                aria-busy="true"
                data-testid="genre-filters-skeleton"
                className="flex flex-wrap items-center gap-2"
              >
                {GENRE_SKELETON_WIDTHS.map((width, idx) => (
                  <span
                    key={idx}
                    aria-hidden="true"
                    className="h-7 rounded-full border border-white/10 bg-white/4"
                    style={{ width }}
                  />
                ))}
              </div>
            ) : null}
          </section>

          {/* Контент: загрузка / ошибка / пусто / сетка карточек */}
          {isLoading ? (
            /* Skeleton сетки вместо спиннера: без него блок результатов появлялся
               после загрузки и сдвигался относительно prerender-разметки (CLS). */
            <div
              role="region"
              aria-label="Результаты каталога циклов"
              aria-busy="true"
              data-testid="series-grid-skeleton"
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
            >
              {Array.from({ length: 6 }, (_, idx) => (
                <div
                  key={idx}
                  aria-hidden="true"
                  className="rounded-2xl border border-white/10 bg-white/3 p-5 animate-pulse"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-16 aspect-2/3 shrink-0 rounded-lg bg-white/5" />
                    <div className="flex-1 space-y-2.5">
                      <div className="h-5 w-3/4 rounded bg-white/5" />
                      <div className="h-3.5 w-1/2 rounded bg-white/5" />
                      <div className="h-3.5 w-2/5 rounded bg-white/5" />
                    </div>
                  </div>
                  <div className="mt-4 space-y-2 border-t border-white/8 pt-3">
                    <div className="h-3.5 w-full rounded bg-white/5" />
                    <div className="h-3.5 w-4/5 rounded bg-white/5" />
                  </div>
                </div>
              ))}
            </div>
          ) : isError ? (
            <div
              role="alert"
              className="rounded-2xl border border-white/10 bg-white/3 p-8 text-center space-y-4"
            >
              <p className="text-white/70">Не удалось загрузить каталог циклов</p>
              {isFetching && (
                <p role="status" className="sr-only">
                  Повторная загрузка каталога…
                </p>
              )}
              <button
                type="button"
                onClick={() => refetch()}
                disabled={isFetching}
                className="bg-amber-400 text-[#101418] font-semibold px-5 py-2.5 rounded-lg text-sm cursor-pointer disabled:opacity-60 disabled:cursor-wait"
              >
                {isFetching ? "Загружаем…" : "Попробовать снова"}
              </button>
            </div>
          ) : items.length === 0 ? (
            <div
              role="status"
              className="rounded-2xl border border-white/10 bg-white/3 p-10 text-center space-y-4"
            >
              <p className="text-white/70">
                Циклы по вашему запросу не найдены.
              </p>
              {(debouncedQuery || selectedGenre) && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-4 py-2 rounded-lg border border-amber-400/50 text-amber-300 text-xs font-semibold hover:bg-amber-400/10 transition-colors cursor-pointer"
                >
                  Сбросить фильтры
                </button>
              )}
            </div>
          ) : (
            <>
              {isFetching && (
                <p role="status" className="sr-only">
                  Обновляем каталог циклов…
                </p>
              )}
              <div
                role="region"
                aria-label="Результаты каталога циклов"
                aria-busy={isFetching}
                className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 transition-opacity ${
                  isFetching ? "opacity-75" : "opacity-100"
                }`}
                style={{
                  gridTemplateColumns: undefined,
                }}
              >
                {items.map((item) => (
                  <article
                    key={item.id}
                    className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-white/3 p-5 hover:border-amber-400/40 hover:bg-white/5 transition-all min-w-0"
                  >
                    <div className="flex items-start gap-4 min-w-0">
                      <SeriesCoversCollage item={item} />

                      <div className="flex-1 min-w-0">
                        <h2 className="text-lg font-bold text-white leading-snug mb-1">
                          <Link
                            to={`/series/${item.slug}`}
                            className="hover:text-amber-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded"
                          >
                            {item.name}
                          </Link>
                        </h2>

                        {item.author && (
                          <p className="text-xs text-white/65 mb-2 truncate">
                            {item.author.slug ? (
                              <Link
                                to={`/authors/${item.author.slug}`}
                                className="hover:text-amber-300 transition-colors"
                              >
                                {item.author.name}
                              </Link>
                            ) : (
                              item.author.name
                            )}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-white/65">
                          <span className="text-amber-300/90 font-medium">
                            {item.booksCount}{" "}
                            {pluralize(item.booksCount, ["книга", "книги", "книг"])}
                          </span>
                          {item.yearRange && (
                            <span>
                              {item.yearRange.from === item.yearRange.to
                                ? item.yearRange.from
                                : `${item.yearRange.from}–${item.yearRange.to}`}
                            </span>
                          )}
                          {item.avgRating != null && (
                            <span className="text-amber-300 font-medium">
                              ★ {item.avgRating.toFixed(1)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {(item.description || item.genres.length > 0) && (
                      <div className="mt-4 pt-3 border-t border-white/8 space-y-2.5">
                        {item.description && (
                          <p className="text-xs leading-relaxed text-white/70 line-clamp-2">
                            {item.description}
                          </p>
                        )}
                        {item.genres.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {item.genres.slice(0, 3).map((g) => {
                              const topicHref = resolveGenreTopicHref(g);
                              return topicHref ? (
                                <Link
                                  key={g}
                                  to={topicHref}
                                  title={`Подборки книг в жанре «${g}»`}
                                  className="text-[11px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-white/80 hover:border-amber-400/50 hover:text-amber-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                                >
                                  {g}
                                </Link>
                              ) : (
                                <span
                                  key={g}
                                  className="text-[11px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-white/70"
                                >
                                  {g}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>

              {totalPages > 1 && (
                <nav
                  aria-label="Пагинация циклов"
                  className="mt-10 flex items-center justify-center gap-3"
                >
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-4 py-2 rounded-lg border border-white/15 text-xs font-medium text-white/80 hover:border-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Назад
                  </button>
                  <span
                    aria-live="polite"
                    aria-atomic="true"
                    className="text-xs text-white/60"
                  >
                    Страница {page} из {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-4 py-2 rounded-lg border border-white/15 text-xs font-medium text-white/80 hover:border-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Вперёд
                  </button>
                </nav>
              )}
            </>
          )}
        </div>
      </main>

      <Footer />
      <MobileBottomNav />
    </div>
  );
}

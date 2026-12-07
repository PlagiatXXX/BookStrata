import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import { SEOHead } from "@/components/SEO/SEOHead";
import { Breadcrumbs } from "@/components/SEO/Breadcrumbs";
import { Header } from "@/ui/Header";
import { Footer } from "@/ui/Footer";
import { MobileBottomNav } from "@/ui/MobileBottomNav";
import { Spinner } from "@/components/Spinner";
import { Icon } from "@/components/Icon";
import NotFoundPage from "@/pages/NotFoundPage/NotFoundPage";
import { getSeries, type SeriesBookDnaAxes } from "@/lib/seriesApi";
import { pluralize } from "@/utils/pluralize";
import { AXIS_LABELS } from "@/features/book-match/domain/types";
import {
  buildSeriesFaqJsonLd,
  buildSeriesJsonLd,
  formatSeriesOrder,
} from "./seo";
import {
  buildSeriesAutoSummary,
  buildSeriesFaq,
  computeSeriesDnaProfile,
  computeSeriesStats,
  pickBookMoodBadges,
  resolveGenreTopicHref,
} from "./seriesInsights";

const DNA_DISPLAY_AXES: (keyof SeriesBookDnaAxes)[] = [
  "storyFocus",
  "emotionalWeight",
  "pace",
  "darkness",
  "scope",
  "complexity",
];

export default function SeriesPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const stateFromBook = (location.state as { fromBookSlug?: string } | null)
    ?.fromBookSlug;
  const fromBookSlug = stateFromBook ?? searchParams.get("from");

  const { data: series, isLoading, isError, refetch } = useQuery({
    queryKey: ["series", slug],
    queryFn: () => getSeries(slug!),
    enabled: Boolean(slug),
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#101418]">
        <Spinner size="lg" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[#101418] text-white">
        <p className="text-white/70">Не удалось загрузить страницу цикла</p>
        <button
          type="button"
          onClick={() => refetch()}
          className="bg-amber-400 text-[#101418] font-semibold px-5 py-2.5 rounded-lg cursor-pointer"
        >
          Попробовать снова
        </button>
      </div>
    );
  }

  if (!series) {
    return <NotFoundPage />;
  }

  const heroCover =
    series.coverImageUrl || series.books[0]?.coverImageUrl || null;
  const stats = computeSeriesStats(series);
  const booksCount = stats.totalBooks;
  const isThinContent = booksCount < 2;
  const leadSummary =
    series.description?.trim() || buildSeriesAutoSummary(series);
  const dnaProfile = computeSeriesDnaProfile(series.books);
  const faqItems = buildSeriesFaq(series);

  const breadcrumbs = [
    { name: "Главная", url: "/" },
    { name: "Циклы книг", url: "/series" },
    ...(series.author?.slug
      ? [{ name: series.author.name, url: `/authors/${series.author.slug}` }]
      : []),
    { name: series.name, url: `/series/${series.slug}` },
  ];

  const metaDescription =
    series.description?.trim() ||
    `В каком порядке читать цикл (серию книг) «${series.name}»${
      series.author ? ` (${series.author.name})` : ""
    }: ${booksCount > 0 ? `${booksCount} ${pluralize(booksCount, "книга", "книги", "книг")}, разбор Reading DNA и хронология на BookStrata.` : "полный список книг по порядку на BookStrata."}`;

  const jsonLd = buildSeriesJsonLd(series, heroCover);
  const faqJsonLd = buildSeriesFaqJsonLd(faqItems);

  return (
    <div className="min-h-screen bg-[#101418] text-white flex flex-col">
      <SEOHead
        title={`${series.name} — все книги цикла по порядку`}
        description={metaDescription}
        image={heroCover ?? undefined}
        url={`/series/${series.slug}`}
        type="website"
        noindex={isThinContent}
        breadcrumbs={breadcrumbs}
      />
      <Helmet>
        <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
        {faqJsonLd && (
          <script type="application/ld+json">
            {JSON.stringify(faqJsonLd)}
          </script>
        )}
      </Helmet>

      <Header showSearch={false} />

      <main className="flex-1 pt-24 pb-20">
        <div className="max-w-5xl mx-auto px-4 md:px-6">
          {/* Назад + хлебные крошки */}
          <div className="flex items-center justify-between gap-4 mb-8">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() =>
                  window.history.length > 1 ? navigate(-1) : navigate("/")
                }
                className="flex items-center gap-2 text-white/50 hover:text-white transition-colors text-sm cursor-pointer whitespace-nowrap"
              >
                <Icon name="arrow_back" className="text-lg" />
                Назад
              </button>
              <Link
                to="/series"
                className="md:hidden text-xs text-amber-300/90 hover:text-amber-200 transition-colors whitespace-nowrap"
              >
                Все циклы
              </Link>
            </div>
            <div className="hidden md:block">
              <Breadcrumbs
                items={breadcrumbs.map((b) => ({ label: b.name, href: b.url }))}
              />
            </div>
          </div>

          {/* Шапка цикла */}
          <header className="flex flex-col md:flex-row gap-6 md:gap-8 items-start mb-10 p-6 rounded-2xl border border-white/10 bg-white/3">
            {heroCover && (
              <div className="w-32 md:w-40 aspect-2/3 rounded-xl overflow-hidden border border-white/15 shrink-0 shadow-xl bg-black/40">
                <img
                  src={heroCover}
                  alt={series.name}
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-xs uppercase tracking-widest text-amber-300/90 font-semibold mb-2">
                Цикл книг · порядок чтения
              </p>
              <h1 className="text-3xl md:text-4xl font-bold text-white leading-tight mb-3">
                {series.name}
              </h1>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-white/75 mb-4">
                {series.author && (
                  <span>
                    Автор:{" "}
                    {series.author.slug ? (
                      <Link
                        to={`/authors/${series.author.slug}`}
                        className="text-amber-300 hover:underline underline-offset-4"
                      >
                        {series.author.name}
                      </Link>
                    ) : (
                      <span className="text-white/90">{series.author.name}</span>
                    )}
                  </span>
                )}
                {series.author && <span className="text-white/30">·</span>}
                <span>
                  {booksCount} {pluralize(booksCount, "книга", "книги", "книг")}
                  {(stats.prequelsCount > 0 || stats.spinOffsCount > 0) && (
                    <span className="text-white/55">
                      {" "}
                      ({stats.mainBooksCount}{" "}
                      {pluralize(
                        stats.mainBooksCount,
                        "основная",
                        "основные",
                        "основных",
                      )}
                      {stats.prequelsCount > 0 && (
                        <>
                          , {stats.prequelsCount}{" "}
                          {pluralize(
                            stats.prequelsCount,
                            "приквел",
                            "приквела",
                            "приквелов",
                          )}
                        </>
                      )}
                      {stats.spinOffsCount > 0 && (
                        <>
                          , {stats.spinOffsCount}{" "}
                          {pluralize(
                            stats.spinOffsCount,
                            "спин-офф",
                            "спин-оффа",
                            "спин-оффов",
                          )}
                        </>
                      )}
                      )
                    </span>
                  )}
                </span>
                {stats.yearRange && (
                  <>
                    <span className="text-white/30">·</span>
                    <span>
                      {stats.yearRange.from === stats.yearRange.to
                        ? `${stats.yearRange.from} г.`
                        : `${stats.yearRange.from}–${stats.yearRange.to} гг.`}
                    </span>
                  </>
                )}
                {stats.avgRating !== null && (
                  <>
                    <span className="text-white/30">·</span>
                    <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                      ★ {stats.avgRating.toFixed(1)}
                    </span>
                  </>
                )}
              </div>

              {stats.genres.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-4">
                  {stats.genres.slice(0, 4).map((genre) => {
                    const topicHref = resolveGenreTopicHref(genre);
                    return topicHref ? (
                      <Link
                        key={genre}
                        to={topicHref}
                        title={`Подборки книг в жанре «${genre}»`}
                        className="text-xs px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-white/85 hover:border-amber-400/50 hover:text-amber-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                      >
                        {genre}
                      </Link>
                    ) : (
                      <span
                        key={genre}
                        className="text-xs px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-white/80"
                      >
                        {genre}
                      </span>
                    );
                  })}
                </div>
              )}

              {leadSummary && (
                <p className="text-[15px] leading-relaxed text-white/80 max-w-prose">
                  {leadSummary}
                </p>
              )}

              {stats.prequelsCount > 0 && (
                <p className="mt-4 text-xs md:text-sm text-sky-200/90 bg-sky-500/10 border border-sky-400/25 rounded-lg px-3.5 py-2.5">
                  В цикле есть приквелы (отмечены бейджем). Если вы читаете серию
                  впервые, удобнее начать с книги №1 основной линии, а к
                  приквелам вернуться после погружения в мир.
                </p>
              )}
              {stats.spinOffsCount > 0 && (
                <p className="mt-3 text-xs md:text-sm text-violet-200/90 bg-violet-500/10 border border-violet-400/25 rounded-lg px-3.5 py-2.5">
                  В цикле есть спин-оффы (отмечены бейджем) — ответвления
                  основной истории. Их лучше читать после знакомства с
                  основной линией.
                </p>
              )}
            </div>
          </header>

          {/* Сводный профиль Reading DNA цикла */}
          {dnaProfile && (
            <section
              aria-labelledby="series-dna-heading"
              className="mb-10 p-6 rounded-2xl border border-white/10 bg-white/2"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
                <div>
                  <h2
                    id="series-dna-heading"
                    className="text-lg md:text-xl font-bold text-white"
                  >
                    Характер и эволюция цикла
                  </h2>
                  <p className="text-xs text-white/55 mt-0.5">
                    Усреднённый профиль Reading DNA по {dnaProfile.booksAnalyzed}{" "}
                    {pluralize(
                      dnaProfile.booksAnalyzed,
                      "книге",
                      "книгам",
                      "книгам",
                    )}
                  </p>
                </div>
                <Link
                  to="/reading-dna"
                  className="text-xs font-medium text-amber-300 hover:underline underline-offset-4 whitespace-nowrap self-start sm:self-auto"
                >
                  Проверить свой Книжный ДНК →
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {DNA_DISPLAY_AXES.map((axis) => {
                  const labels = AXIS_LABELS[axis];
                  const val = dnaProfile.averages[axis];
                  return (
                    <div
                      key={axis}
                      className="rounded-xl border border-white/8 bg-black/25 px-3.5 py-2.5 min-w-0"
                    >
                      <div className="flex items-center justify-between text-xs text-white/75 mb-1.5 gap-2">
                        <span>{labels.left}</span>
                        <span>{labels.right}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-linear-to-r from-sky-400 to-amber-400"
                          style={{ width: `${val}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {dnaProfile.shifts.length > 0 && (
                <ul className="mt-4 space-y-1.5 text-sm text-white/75">
                  {dnaProfile.shifts.map((shift) => (
                    <li key={shift} className="flex items-start gap-2">
                      <span className="text-amber-300 shrink-0" aria-hidden="true">
                        ·
                      </span>
                      <span>{shift}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* Список книг цикла */}
          <section aria-label="Книги цикла по порядку" className="mb-12">
            <h2 className="text-xl md:text-2xl font-bold text-white mb-6">
              В каком порядке читать
            </h2>

            {booksCount === 0 ? (
              <div className="rounded-xl border border-white/10 bg-white/2 p-8 text-center text-white/60">
                В цикле пока нет опубликованных книг.
              </div>
            ) : (
              <ol className="space-y-4">
                {series.books.map((book) => {
                  const isCurrent = Boolean(
                    fromBookSlug && book.slug && book.slug === fromBookSlug,
                  );
                  const bookHref = book.slug ? `/books/${book.slug}` : null;
                  const moodBadges = pickBookMoodBadges(
                    book.dnaAxes,
                    book.readingMeta,
                  );

                  return (
                    <li
                      key={book.id}
                      data-current={isCurrent ? "true" : undefined}
                      className={`group flex flex-col sm:flex-row items-start gap-4 p-4 md:p-5 rounded-xl border transition-all ${
                        isCurrent
                          ? "border-amber-400/70 bg-amber-400/10 shadow-[0_0_24px_rgba(251,191,36,0.12)]"
                          : "border-white/10 bg-white/3 hover:border-white/25 hover:bg-white/5"
                      }`}
                    >
                      <div className="flex items-start gap-3 shrink-0">
                        {/* Бейдж порядка */}
                        {book.seriesOrder != null && (
                          <div className="shrink-0 flex items-center justify-center min-w-11 h-9 px-2.5 rounded-lg bg-amber-400/15 border border-amber-400/35 text-amber-300 font-bold text-sm">
                            №{formatSeriesOrder(book.seriesOrder)}
                          </div>
                        )}
                        {book.seriesRole === "prequel" && (
                          <span className="shrink-0 rounded-lg bg-sky-400/15 border border-sky-400/35 px-2.5 py-1 text-xs font-semibold text-sky-300">
                            Приквел
                          </span>
                        )}
                        {book.seriesRole === "spin_off" && (
                          <span className="shrink-0 rounded-lg bg-violet-400/15 border border-violet-400/35 px-2.5 py-1 text-xs font-semibold text-violet-300">
                            Спин-офф
                          </span>
                        )}

                        {/* Обложка */}
                        <div className="w-16 sm:w-20 aspect-2/3 rounded-lg overflow-hidden border border-white/10 shrink-0 bg-black/40">
                          {book.coverImageUrl ? (
                            <img
                              src={book.coverImageUrl}
                              alt={book.title}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[10px] text-white/40 text-center px-1">
                              {book.title}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Метаданные и анализ книги */}
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                          {bookHref ? (
                            <Link
                              to={bookHref}
                              className="text-base md:text-lg font-semibold text-white group-hover:text-amber-300 transition-colors"
                            >
                              {book.title}
                            </Link>
                          ) : (
                            <span className="text-base md:text-lg font-semibold text-white">
                              {book.title}
                            </span>
                          )}
                          {isCurrent && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 border border-amber-400/40">
                              Текущая книга
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs md:text-sm text-white/65">
                          {book.author && <span>{book.author}</span>}
                          {book.publishedYear && <span>{book.publishedYear} г.</span>}
                          {book.genre &&
                            (() => {
                              const topicHref = resolveGenreTopicHref(book.genre);
                              return topicHref ? (
                                <Link
                                  to={topicHref}
                                  title={`Подборки книг в жанре «${book.genre}»`}
                                  className="text-amber-300/85 hover:text-amber-200 hover:underline underline-offset-4 transition-colors"
                                >
                                  {book.genre}
                                </Link>
                              ) : (
                                <span className="text-amber-300/80">{book.genre}</span>
                              );
                            })()}
                          {book.ageRating && (
                            <span className="px-1.5 py-0.5 rounded bg-white/8 text-white/75 text-[11px] font-medium">
                              {book.ageRating}
                            </span>
                          )}
                          {book.rating != null && book.rating > 0 && (
                            <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                              ★ {book.rating.toFixed(1)}
                            </span>
                          )}
                        </div>

                        {moodBadges.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-2.5">
                            {moodBadges.map((badge) => (
                              <span
                                key={badge}
                                className="text-[11px] px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-white/75"
                              >
                                {badge}
                              </span>
                            ))}
                          </div>
                        )}

                        {book.summary && (
                          <p className="mt-2.5 text-sm leading-relaxed text-white/80">
                            {book.summary}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          {/* FAQ по циклу */}
          {faqItems.length > 0 && (
            <section
              aria-labelledby="series-faq-heading"
              className="p-6 rounded-2xl border border-white/10 bg-white/2"
            >
              <h2
                id="series-faq-heading"
                className="text-lg md:text-xl font-bold text-white mb-5"
              >
                Частые вопросы о цикле
              </h2>
              <dl className="space-y-4">
                {faqItems.map((item) => (
                  <div
                    key={item.question}
                    className="border-b border-white/8 last:border-b-0 pb-4 last:pb-0"
                  >
                    <dt className="text-sm md:text-base font-semibold text-white mb-1.5">
                      {item.question}
                    </dt>
                    <dd className="text-sm leading-relaxed text-white/75">
                      {item.answer}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>
      </main>

      <Footer />
      <MobileBottomNav />
    </div>
  );
}

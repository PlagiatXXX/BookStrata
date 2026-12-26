// Страница тропа /topics/:slug/:trope — книги одного сюжетного хода в жанре.
// Показываем только при ≥6 книгах (иначе страница тонкая — 404, ведём на хаб
// жанра через NotFound=null-паттерн: рендерим NotFoundPage).
import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Star } from "lucide-react";
import { api } from "@/lib/api-client";
import { SEOHead } from "@/components/SEO/SEOHead";
import { Breadcrumbs } from "@/components/SEO/Breadcrumbs";
import { DashboardLayout } from "@/layouts/DashboardLayout/DashboardLayout";
import { CATEGORIES } from "@/data/mockData";
import { TOPIC_CONTENT } from "@/data/topic-content";
import { pluralize } from "@/lib/plural";
import type { TopicResponse } from "@/types/topic";
import NotFoundPage from "@/pages/NotFoundPage/NotFoundPage";
import { buildSlugIndex, matchTropeBooks } from "./lib/matchTropeBooks";
import { BookCover } from "./components/BookCover";
import { TOPIC_CARD_STYLE } from "./lib/cardSurface";

const MIN_BOOKS = 6;
const SITE_URL = import.meta.env.VITE_SITE_URL || "https://bookstrata.ru";

export default function TopicTropePage() {
  const { slug, trope: tropeId } = useParams<{ slug: string; trope: string }>();
  const category = slug ? CATEGORIES.find((c) => c.id === slug) : undefined;
  const content = slug ? TOPIC_CONTENT[slug] : undefined;
  const trope = content?.tropes?.find((t) => t.id === tropeId);

  const { data, isLoading, isError, error, refetch } = useQuery<TopicResponse>({
    queryKey: ["topic", slug],
    queryFn: () => api.get(`/topics/${slug}`),
    enabled: Boolean(slug && category && trope),
  });

  if (!category || !trope) {
    return <NotFoundPage />;
  }

  if (isLoading) {
    return (
      <DashboardLayout showSearch={false}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12" data-loading>
          <div className="animate-pulse space-y-6">
            <div className="h-4 bg-(--bg-1) rounded w-20" />
            <div className="h-10 bg-(--bg-1) rounded w-1/2" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mt-8">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-48 bg-(--bg-1) rounded" />
              ))}
            </div>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const status =
    error && typeof error === "object" && "status" in error
      ? (error as { status?: unknown }).status
      : undefined;

  if (isError && status !== 404) {
    return (
      <DashboardLayout showSearch={false}>
        <SEOHead
          title={`${trope.title} — не удалось загрузить`}
          description={`Не удалось загрузить книги жанра «${category.label}». Попробуйте обновить страницу.`}
          url={`/topics/${slug}/${trope.id}`}
        />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-20 text-center" data-loading>
          <h1 className="text-2xl font-bold text-(--ink-2) mb-4">
            Не удалось открыть жанр. Попробуйте обновить страницу
          </h1>
          <button
            type="button"
            onClick={() => refetch()}
            className="font-semibold text-(--accent-main) hover:underline"
          >
            Повторить
          </button>
        </div>
      </DashboardLayout>
    );
  }

  const books = matchTropeBooks(trope.bookSlugs, buildSlugIndex(data?.books ?? []));

  if (books.length < MIN_BOOKS) {
    return <NotFoundPage />;
  }

  const Icon = trope.icon;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${trope.title} — книги в жанре «${category.label}»`,
    itemListElement: books
      .filter((b) => b.slug)
      .map((b, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: b.title,
        url: `${SITE_URL}/books/${b.slug}`,
      })),
  };

  return (
    <>
      <SEOHead
        title={`${trope.title} — книги в жанре «${category.label}»`}
        description={`${trope.description} Подборка книг на BookStrata: ${books
          .slice(0, 4)
          .map((b) => b.title)
          .join(", ")}. Рейтинги читателей и книжные подборки.`}
        url={`/topics/${slug}/${trope.id}`}
        breadcrumbs={[
          { name: "Главная", url: "/" },
          { name: "Подборки книг", url: "/collections" },
          { name: category.label, url: `/topics/${slug}` },
          { name: trope.title, url: `/topics/${slug}/${trope.id}` },
        ]}
        jsonLd={jsonLd}
      />
      <DashboardLayout showSearch={false}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-12">
          <Link
            to={`/topics/${slug}`}
            className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-(--ink-2) hover:text-(--accent-main) transition-colors"
          >
            <ArrowLeft size={15} aria-hidden /> К жанру «{category.label}»
          </Link>
          <Breadcrumbs
            items={[
              { label: "Главная", href: "/" },
              { label: "Подборки книг", href: "/collections" },
              { label: category.label, href: `/topics/${slug}` },
              { label: trope.title },
            ]}
            theme="light"
          />

          <div className="mb-8 mt-4">
            <div className="flex items-center gap-3 mb-3">
              <Icon size={24} className="text-(--accent-main)" aria-hidden />
              <span className="text-sm font-medium text-(--accent-main) uppercase tracking-wider">
                {category.label}
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-(--ink-0) mb-3">
              {trope.title}
            </h1>
            <p className="text-(--ink-1) text-base leading-relaxed max-w-3xl">
              {trope.description}
            </p>
            <p className="mt-3 text-sm text-(--ink-2)">
              {books.length} {pluralize(books.length, ["книга", "книги", "книг"])} в жанре
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {books.map((book) => (
              <div
                key={book.id}
                style={TOPIC_CARD_STYLE}
                className="rounded-xl border shadow-[0_10px_36px_rgba(0,0,0,0.35)] p-4 flex gap-4"
              >
                <BookCover book={book} width={200} className="w-20 h-30 rounded-[4px]" />
                <div className="min-w-0">
                  <h2 className="font-bold text-(--ink-0) leading-snug">
                    {book.slug ? (
                      <Link
                        to={`/books/${book.slug}`}
                        className="hover:text-(--accent-main) transition-colors"
                      >
                        {book.title}
                      </Link>
                    ) : (
                      book.title
                    )}
                  </h2>
                  <p className="text-sm text-(--ink-2) truncate">
                    {book.authorRef?.name ?? book.author ?? ""}
                  </p>
                  <p className="text-sm text-(--ink-1) mt-2 inline-flex items-center gap-1.5">
                    {book.stats.overall !== null && (
                      <>
                        <Star size={14} className="text-(--accent-main)" fill="currentColor" aria-hidden />
                        <span className="font-bold">{book.stats.overall.toFixed(1)}</span>
                      </>
                    )}
                    <span className="text-(--ink-2) text-xs">
                      {book.stats.votes > 0
                        ? `${book.stats.votes} ${pluralize(book.stats.votes, ["оценка", "оценки", "оценок"])} читателей`
                        : "оценка редакции"}
                    </span>
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </DashboardLayout>
    </>
  );
}

import { lazy, Suspense, useState, useEffect, useCallback } from "react";
import { useParams, useSearchParams, useNavigate, Link } from "react-router-dom";
import { Tag } from "lucide-react";
import { DashboardLayout } from "@/layouts/DashboardLayout/DashboardLayout";
import { SEOHead } from "@/components/SEO/SEOHead";
import { Breadcrumbs } from "@/components/SEO/Breadcrumbs";
import { BookViewModal } from "@/components/BookViewModal/BookViewModal";
import { sileo } from "sileo";
import { useCollection } from "./hooks/useCollection";
import type { Book } from "@/types";
import { proxyImageUrl } from "@/utils/imageProxy";
import { COLLECTION_TITLES } from "@/data/collection-seo";
import { CATEGORIES } from "@/data/categories";
import { TAG_TO_CATEGORY } from "@/data/tag-to-category";
import { buildCollectionSeoDesc, buildCollectionSeoTitle } from "./seo";
import { useBookshelf } from "@/hooks/useBookshelf";
import { collectionShelf } from "@/lib/shelfIdentity";
import { useAuth } from "@/hooks/useAuthContext";
import { getThemeById } from "@/themes/registry";
import { ThemeProvider } from "@/themes/ThemeProvider";
import { ThemeSection } from "@/themes/ThemeSection";
import { ThemeDecor } from "@/themes/ThemeDecor";
import { DefaultCollectionLayout } from "./DefaultCollectionLayout";
import { CollectionBooksGuide } from "./components/CollectionBooksGuide";
import NotFoundPage from "@/pages/NotFoundPage/NotFoundPage";
import "./CollectionPage.css";

const HalloweenCollectionLayout = lazy(async () => {
  const module = await import("@/themes/HalloweenCollectionLayout");
  return { default: module.HalloweenCollectionLayout };
});

export default function CollectionPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const isPreview = searchParams.get("preview") === "1";
  const navigate = useNavigate();
  const { collection, isLoading: loading, isError } = useCollection(slug, isPreview);
  const { shelf, slugShelf } = useBookshelf();
  const statuses = collectionShelf(collection?.books as Record<string, Book>, shelf, slugShelf);
  const { user: authUser } = useAuth();
  const currentUserId = authUser?.userId ?? null;

  const [viewedBook, setViewedBook] = useState<Book | null>(null);

  const handleViewBook = useCallback((book: Book) => {
    setViewedBook(book);
  }, []);

  // Theme state (filters managed by themed section or default layout)
  const [filterGenre, setFilterGenre] = useState<string | null>(null);

  // Ошибка загрузки → тост
  useEffect(() => {
    if (!isError) return;
    if (typeof window !== "undefined" && window.__PRERENDER__) {
      console.warn("[prerender] API недоступно, показываем SEO-заглушку");
    } else {
      console.error("Failed to load collection:", slug);
      sileo.error({
        title: "Ошибка загрузки",
        description: "Не удалось загрузить коллекцию",
        duration: 3000,
      });
    }
  }, [isError, slug]);

  // SEO data — available even during loading/error for prerender
  const seoTitle = buildCollectionSeoTitle(collection?.title, slug || "", COLLECTION_TITLES[slug || ""] || "");
  const seoDesc = buildCollectionSeoDesc(collection?.excerpt, slug || "", seoTitle);
  const seoImage = collection?.coverImageUrl
    ? (proxyImageUrl(collection.coverImageUrl) || undefined)
    : undefined;
  const seoUrl = slug ? `/collections/${slug}` : undefined;

  const genreCategory =
    collection?.categoryId && collection.categoryId !== "all"
      ? CATEGORIES.find((c) => c.id === collection.categoryId)
      : undefined;

  const seoBreadcrumbs = slug
    ? [
        { name: "Главная", url: "/" },
        { name: "Рейтинги", url: "/rankings" },
        ...(genreCategory
          ? [{ name: genreCategory.label, url: `/topics/${genreCategory.id}` }]
          : []),
        { name: seoTitle || "Подборка", url: `/collections/${slug}` },
      ]
    : undefined;

  // Resolve theme config from DB field
  const themeConfig = collection?.theme ? getThemeById(collection.theme) : null;

  if (loading) {
    return (
      <>
        <SEOHead
          title={seoTitle}
          description={seoDesc}
          image={seoImage}
          url={seoUrl}
          breadcrumbs={seoBreadcrumbs}
        />
        <DashboardLayout showSearch={false} bgVariant="collection">
          {/* min-h-svh: футер ниже экрана на время загрузки, иначе загруженный
              контент выталкивает его из вьюпорта и даёт CLS ≈ 0,47 */}
          <div className="max-w-4xl mx-auto px-6 py-12 min-h-svh" data-testid="collection-loading-skeleton" data-loading>
            <div className="animate-pulse">
              <div className="h-4 bg-(--bg-1) rounded w-20 mb-4" />
              <div className="h-10 bg-(--bg-1) rounded w-3/4 mb-6" />
              <div className="h-4 bg-(--bg-1) rounded w-40 mb-8" />
              <div className="space-y-4">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-4 bg-(--bg-1) rounded w-full" />
                ))}
              </div>
            </div>
          </div>
        </DashboardLayout>
      </>
    );
  }

  // Коллекция не найдена на сервере (404)
  if (!loading && !isError && collection === null) {
    return <NotFoundPage />;
  }

  // Ошибка загрузки сети / сервера
  if (isError || !collection) {
    return (
      <DashboardLayout showSearch={false} bgVariant="collection">
        <div className="max-w-4xl mx-auto px-6 py-16 text-center">
          <h1 className="text-2xl font-bold mb-4 text-white">Не удалось загрузить коллекцию</h1>
          <p className="text-slate-400 mb-6">Произошла ошибка при загрузке данных с сервера. Попробуйте обновить страницу.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 cursor-pointer"
          >
            Попробовать снова
          </button>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <>
      {/* SEO — для пререндера и гидрации */}
      <SEOHead
        title={seoTitle}
        description={seoDesc}
        image={seoImage}
        url={seoUrl}
        publishedTime={collection.createdAt}
        dateModified={collection.updatedAt}
        author={collection.type === "literary" ? "Фёдор" : undefined}
        type={collection.type === "literary" ? "article" : "website"}
        breadcrumbs={seoBreadcrumbs}
      />

      <DashboardLayout
        showSearch={false}
        bgVariant="collection"
      >
        {themeConfig?.id === "halloween" ? (
          <Suspense fallback={<div className="min-h-svh" aria-hidden="true" />}>
            <HalloweenCollectionLayout collection={collection} theme={themeConfig} />
          </Suspense>
        ) : themeConfig ? (
          /* ── Themed layout ── */
          <ThemeProvider theme={themeConfig}>
            {themeConfig.decor && <ThemeDecor name={themeConfig.decor} />}
            <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-12">
              {/* Breadcrumbs */}
              <div className="pt-6 pb-4">
                <Breadcrumbs
                  theme="light"
                  items={[
                    { label: "Главная", href: "/" },
                    { label: "Рейтинги", href: "/rankings" },
                    ...(genreCategory
                      ? [{ label: genreCategory.label, href: `/topics/${genreCategory.id}` }]
                      : []),
                    { label: collection.title },
                  ]}
                />
                <button
                  onClick={() => navigate(-1)}
                  className="text-xs text-slate-500 hover:text-orange-600 transition-colors cursor-pointer mt-1"
                >
                  ← Назад к подборкам
                </button>
              </div>

              {/* Byline автора для литературных коллекций */}
              {collection.type === "literary" && (
                <p className="mb-4 text-sm" style={{ color: "var(--theme-on-surface-variant)" }}>
                  {`Автор: Фёдор · обновлено ${new Date(collection.updatedAt).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })}`}
                </p>
              )}

              {themeConfig.sections.map((sectionType, index) => (
                <ThemeSection
                  key={`${sectionType}-${index}`}
                  type={sectionType}
                  collection={collection}
                  filterGenre={filterGenre ?? undefined}
                  onFilterGenreChange={(g) => setFilterGenre(g)}
                  onViewBook={handleViewBook}
                  statuses={statuses}
                  collectionSlug={collection.slug}
                  currentUserId={currentUserId}
                />
              ))}

              {/* Гид по книгам рейтинга (для читателей и SEO) */}
              {collection.type === "curated" && collection.tiers && collection.tierOrder && collection.books && (
                <div className="mt-12">
                  <CollectionBooksGuide
                    tiers={collection.tiers as Record<string, import("@/types").Tier>}
                    tierOrder={collection.tierOrder}
                    books={collection.books as Record<string, import("@/types").Book>}
                  />
                </div>
              )}

              {/* Tags footer */}
              {collection.tags.length > 0 && (
                <footer className="mt-12 pt-8 border-t border-(--line-soft)">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Tag size={16} className="text-(--ink-1)" />
                    <span className="text-sm text-(--ink-1)">Теги:</span>
                    {collection.tags.map((tag) => {
                      const categoryId = TAG_TO_CATEGORY[tag];
                      if (categoryId) {
                        return (
                          <Link
                            key={tag}
                            to={`/topics/${categoryId}`}
                            className="text-sm text-(--accent-main) hover:text-(--accent-hover) transition-colors"
                          >
                            #{tag}
                          </Link>
                        );
                      }
                      return (
                        <Link
                          key={tag}
                          to={`/search?q=${encodeURIComponent(tag)}`}
                          className="text-sm text-(--accent-main) hover:text-(--accent-hover) transition-colors"
                        >
                          #{tag}
                        </Link>
                      );
                    })}
                  </div>
                </footer>
              )}
            </div>
          </ThemeProvider>
        ) : (
          /* ── Default layout (no theme) ── */
          <DefaultCollectionLayout collection={collection} />
        )}
      </DashboardLayout>

      <BookViewModal
        book={viewedBook}
        isOpen={!!viewedBook}
        onClose={() => setViewedBook(null)}
        isReadOnly
        hideThoughts
      />
    </>
  );
}

import { useState, useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { DashboardLayout } from "@/layouts/DashboardLayout/DashboardLayout";
import { SEOHead } from "@/components/SEO/SEOHead";
import { AiLibrarianModal } from "@/components/AiLibrarian/AiLibrarianModal";
import { getFeaturedCollections } from "@/lib/collectionsApi";
import { getTrendingBooks } from "@/lib/bookApi";
import { RankingsHero } from "./components/RankingsHero";
import { TrendingBooksCarousel } from "./components/TrendingBooksCarousel";
import { NeonFlipCollectionCard } from "./components/NeonFlipCollectionCard";
import { GenreNavigation } from "./components/GenreNavigation";
import { CreateRatingCta } from "./components/CreateRatingCta";
import { arrangeCollections } from "./lib/rankingsUtils";
import "./rankings-v2.css";

export default function RankingsPage() {
  const [isAiOpen, setAiOpen] = useState(false);
  const handleAiOpen = useCallback(() => setAiOpen(true), []);
  const handleAiClose = useCallback(() => setAiOpen(false), []);

  const { data: collections = [], isLoading: collLoading, isError: collError } = useQuery({
    queryKey: ["featured-collections"],
    queryFn: getFeaturedCollections,
    staleTime: 120_000,
  });

  const arranged = useMemo(() => arrangeCollections(collections), [collections]);

  const { data: trendingBooks = [], isLoading: trendingLoading } = useQuery({
    queryKey: ["trending-books"],
    queryFn: getTrendingBooks,
    staleTime: 300_000,
  });

  return (
    <>
      <SEOHead
        title="Рейтинг книг — лучшие книги и что почитать"
        description="Редакционные подборки BookStrata: лучшие книги в жанрах, составленные редакцией."
        url="/rankings"
        breadcrumbs={[{ name: "Главная", url: "/" }, { name: "Рейтинг книг", url: "/rankings" }]}
      />
      <DashboardLayout showSearch={false}>
        <RankingsHero onAiOpen={handleAiOpen} />

        <div className="max-w-7xl mx-auto px-4 md:px-16 pt-1 pb-8 min-h-[260px]">
          {trendingLoading ? (
            <div data-loading>
              <h2 className="font-display text-xl md:text-2xl font-bold text-on-surface mb-6 text-glow-subtle">
                Тренды недели
              </h2>
              <div className="flex gap-4 py-6 px-4">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="shrink-0 w-28 md:w-40 aspect-2/3 rounded-lg animate-pulse bg-white/5" />
                ))}
              </div>
            </div>
          ) : trendingBooks.length > 0 ? (
            <TrendingBooksCarousel books={trendingBooks} />
          ) : null}
        </div>

        <section
          aria-labelledby="rk-collections-title"
          className="max-w-7xl mx-auto px-4 md:px-16 py-8 min-h-[560px]"
        >
          <h2
            id="rk-collections-title"
            className="font-display text-xl md:text-2xl font-bold text-on-surface mb-1 text-glow-subtle"
          >
            Рейтинги редакции
          </h2>
          <p className="mt-1 text-sm text-white/60">
            Переверни карточку — увидишь верх рейтинга. Понравилась книга — сразу на полку.
          </p>
          {collLoading ? (
            <div data-loading className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 grid-flow-dense gap-6 w-full">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="animate-pulse h-[280px] rounded-xl bg-white/5" />
              ))}
            </div>
          ) : collError ? (
            <p className="text-center text-red-400/80 py-12">Не удалось загрузить подборки</p>
          ) : arranged.length === 0 ? (
            <p className="text-center text-white/40 py-12">Редакционные подборки готовятся</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 grid-flow-dense gap-6 w-full">
              {arranged.map(({ collection, seasonality, featured }, i) => (
                <NeonFlipCollectionCard
                  key={collection.id}
                  collection={collection}
                  index={i}
                  featured={featured}
                  seasonality={seasonality}
                />
              ))}
            </div>
          )}
        </section>

        <GenreNavigation />
        <CreateRatingCta />
      </DashboardLayout>

      <AiLibrarianModal isOpen={isAiOpen} onClose={handleAiClose} context={{ pageType: "rankings" }} />
    </>
  );
}

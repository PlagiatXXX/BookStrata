import { useEffect, useState, memo, lazy, Suspense } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { TrendingUp, ArrowUpRight } from "lucide-react";
import { SEOHead } from "@/components/SEO/SEOHead";
import { Breadcrumbs } from "@/components/SEO/Breadcrumbs";
import { Reveal } from "@/components/Reveal/Reveal";
import { DashboardLayout } from "@/layouts/DashboardLayout/DashboardLayout";
import { CategoryTabs } from "@/components/CommunityComponents/CategoryTabs";
import { CollectionGrid } from "@/components/CommunityComponents/CollectionGrid";
import { HeroSection } from "@/components/CommunityComponents/HeroSection";
import "./CommunityPage.css";

// Мемоизируем компоненты выше фолда
const MemoizedHeroSection = memo(HeroSection);
const MemoizedCategoryTabs = memo(CategoryTabs);
const MemoizedCollectionGrid = memo(CollectionGrid);

// Lazy-load секции ниже фолда (TBT)
const LazyNewsSection = lazy(() =>
  import("@/components/CommunityComponents/NewsSection").then((m) => ({
    default: m.NewsSection,
  })),
);
const LazyExternalNewsSection = lazy(() =>
  import("@/components/CommunityComponents/ExternalNewsSection").then((m) => ({
    default: m.ExternalNewsSection,
  })),
);
const LazyCollectionsSection = lazy(() =>
  import("@/components/CommunityComponents/CollectionsSection").then((m) => ({
    default: m.CollectionsSection,
  })),
);

export default function CommunityPage() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeCategory, setActiveCategory] = useState(
    () => searchParams.get("category") || "all",
  );

  // Прокрутка к якорю при переходе с других страниц
  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace("#", "");
      // Ждём рендера lazy-компонентов и прокручиваем
      requestAnimationFrame(() => {
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    }
  }, [location.hash]);

  // Синхронизируем category с URL, чтобы при навигации назад сохранялся раздел
  useEffect(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (activeCategory === "all") {
          next.delete("category");
        } else {
          next.set("category", activeCategory);
        }
        return next;
      },
      { replace: true },
    );
  }, [activeCategory, setSearchParams]);

  return (
    <DashboardLayout
      showTemplatesNav={true}
      showSearch={false}
      activeItem="Подборки"
      bgVariant="dark"
    >
      <SEOHead
        title="Новости и сообщество книжных рейтингов"
        description="Подборки книг, редакционные статьи, новости книжного мира. Найдите вдохновение для следующего тир-листа в сообществе BookStrata."
        url="/community"
        breadcrumbs={[
          { name: "Главная", url: "/" },
          { name: "Новости и сообщество", url: "/community" },
        ]}
      />
      <div className="px-6 pt-6 pb-2">
        <Breadcrumbs items={[{ label: "Главная", href: "/" }, { label: "Новости и сообщество" }]} />
      </div>
      <div className="community-shell min-h-screen">
        <main className="max-w-7xl mx-auto px-6 pb-20 cursor-default text-(--ink-0)">
          <MemoizedHeroSection />

          <MemoizedCategoryTabs
            activeCategory={activeCategory}
            setActiveCategory={setActiveCategory}
          />

          <Reveal
            id="collections"
            className="flex items-end justify-between mb-6"
          >
            <h2 className="community-heading text-2xl md:text-3xl font-black tracking-tight flex items-center gap-2">
              <TrendingUp className="text-(--accent-main)" size={28} />
              Подборки BookStrata
            </h2>
            <Link
              to="/collections"
              className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-(--accent-main) px-4 py-2 text-sm font-semibold text-(--accent-main) no-underline hover:bg-(--accent-main)/10 transition-colors"
            >
              Все коллекции
              <ArrowUpRight size={14} />
            </Link>
          </Reveal>

          <MemoizedCollectionGrid
            activeCategory={activeCategory}
          />

          <Reveal className="flex items-center gap-4 my-12">
            <div className="community-rule flex-1" />
            <span className="text-[10px] font-semibold uppercase tracking-[0.35em] text-(--ink-1)">
              Далее
            </span>
            <div className="community-rule flex-1" />
          </Reveal>

          {/* Fallback'и размечены data-loading: пока lazy-чанк секции не
              загрузился, pageHasContent() в prerender.mjs должен считать
              страницу недогруженной (иначе снимок /community ловит
              skeleton-guard на смонтировавшемся скелетоне секции). */}
          <Suspense fallback={<div className="h-48" data-loading aria-busy="true" />}>
            <LazyNewsSection />
          </Suspense>

          <Suspense fallback={<div className="h-48" data-loading aria-busy="true" />}>
            <LazyExternalNewsSection />
          </Suspense>

          <Suspense fallback={<div className="h-32" data-loading aria-busy="true" />}>
            <LazyCollectionsSection />
          </Suspense>
        </main>
      </div>
    </DashboardLayout>
  );
}

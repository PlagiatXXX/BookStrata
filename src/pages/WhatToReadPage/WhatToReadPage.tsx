import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, TrendingUp, Sparkles } from "lucide-react";
import { DashboardLayout } from "@/layouts/DashboardLayout/DashboardLayout";
import { SEOHead } from "@/components/SEO/SEOHead";
import { Breadcrumbs } from "@/components/SEO/Breadcrumbs";
import { CollectionCard } from "@/components/CommunityComponents/CollectionCard";
import { getCollections } from "@/lib/collectionsApi";

interface MoodCard {
  emoji: string;
  title: string;
  description: string;
  slug: string;
  image?: string;
}

const MOODS: MoodCard[] = [
  { emoji: "😂", title: "Посмеяться", description: "Юмористические книги и комедийные романы", slug: "top-smeshnyh-knig-luchshie-vesyolye-knigi-dlya-nastroeniya-3tjad8", image: "/funny_small.webp" },
  { emoji: "😱", title: "Испугаться", description: "Хорроры и мистика", slug: "horror-books", image: "/scary_small.webp" },
  { emoji: "🤔", title: "Задуматься", description: "Философская проза и интеллектуальные романы", slug: "best-books-ever", image: "/philosoph.webp" },
  { emoji: "💕", title: "Влюбиться", description: "Любовные романы и истории", slug: "top-romance", image: "/loveis.webp" },
  { emoji: "🧙‍♂️", title: "Убежать от реала", description: "Фэнтези и магические миры", slug: "top-fantasy", image: "/fantast.webp" },
  { emoji: "🔍", title: "Раскрыть тайну", description: "Детективы и триллеры", slug: "top-detective", image: "/sherlock.webp" },
];

const WHAT_TO_READ_FAQ = [
  {
    question: "Как выбрать, что почитать?",
    answer:
      "Выберите настроение на странице «Что почитать» — мы подберём жанр и подборку. Либо откройте каталог подборок и выберите по жанру или теме.",
  },
  {
    question: "Где найти лучшие книги по жанрам?",
    answer:
      "В разделе «Подборки книг» собраны топы по жанрам: фэнтези, детективы, ужасы, романтика, классика и другие. Каждая подборка содержит рейтинг и отзывы читателей.",
  },
  {
    question: "Что такое тир-лист книг?",
    answer:
      "Тир-лист — это визуальный рейтинг книг от S до F, который можно составить самому или посмотреть у других читателей. Помогает быстро понять, какие книги стоит читать в первую очередь.",
  },
] as const;

const whatToReadFaqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: WHAT_TO_READ_FAQ.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: { "@type": "Answer", text: item.answer },
  })),
};

export default function WhatToReadPage() {
  const { data: collections = [] } = useQuery({
    queryKey: ["published-collections"],
    queryFn: getCollections,
    staleTime: 60 * 1000,
    retry: 2,
  });

  // Только curated (тир-листы), literary — на странице сообщества
  const curatedCollections = collections.filter((c) => c.type === "curated");
  const popularCollections = curatedCollections.slice(0, 4);

  return (
    <>
      <SEOHead
        title="Что почитать — подборки книг по настроению | BookStrata"
        description="Подбери книгу под настроение: фэнтези, детективы, классика, романтика, ужасы. Интерактивные рейтинги книг в формате тир-листов."
        url="/what-to-read"
        breadcrumbs={[{ name: "Главная", url: "/" }, { name: "Что почитать", url: "/what-to-read" }]}
      />
      <Helmet>
        <script type="application/ld+json">{JSON.stringify(whatToReadFaqJsonLd)}</script>
      </Helmet>
      <DashboardLayout showSearch={false} activeItem="Подборки">
        <div className="px-6 pt-6 pb-4">
          <Breadcrumbs items={[{ label: "Главная", href: "/" }, { label: "Что почитать" }]} />
        </div>

        <div className="max-w-6xl mx-auto px-6 pb-12">
          {/* Hero */}
          <div className="mb-10">
            <h1 className="community-heading text-3xl font-black leading-tight sm:text-4xl md:text-5xl mb-4">
              Что почитать?
            </h1>
            <p className="text-lg text-(--ink-2) max-w-2xl">
              Найди книгу под настроение или посмотри популярные подборки читателей BookStrata.
            </p>
          </div>

          {/* Mood selector — 6 карточек */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 mb-12">
            {MOODS.map((mood) => (
              <Link
                key={mood.slug}
                to={`/collections/${mood.slug}`}
                className="brutal-card brutal-border p-5 sm:p-6 text-center hover-lift transition-all duration-200 group min-h-45 sm:min-h-0"
              >
                <div className="mb-3 group-hover:scale-110 transition-transform flex items-center justify-center">
                  {mood.image ? (
                    <img src={mood.image} alt={mood.title} className="w-16 h-auto max-h-24 rounded" />
                  ) : (
                    <span className="text-4xl">{mood.emoji}</span>
                  )}
                </div>
                <h2 className="text-sm font-bold mb-1">{mood.title}</h2>
                <p className="text-xs text-(--ink-2) leading-relaxed">
                  {mood.description}
                </p>
              </Link>
            ))}
          </div>

          {/* Популярные подборки */}
          {popularCollections.length > 0 && (
            <div className="mb-12">
              <div className="flex items-center gap-2 mb-6">
                <TrendingUp size={20} className="text-(--accent-main)" />
                <h2 className="text-xl font-bold">Популярные подборки</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 auto-rows-[200px]">
                {popularCollections.map((collection) => (
                  <CollectionCard key={collection.id} collection={collection} />
                ))}
              </div>
            </div>
          )}

          {/* Final CTA */}
          <div className="brutal-card brutal-border p-8 text-center">
            <div className="flex items-center justify-center gap-2 mb-3">
              <Sparkles size={24} className="text-(--accent-main)" />
              <h2 className="text-2xl font-bold">Создай свой гид по книгам</h2>
            </div>
            <p className="text-(--ink-2) mb-6 max-w-lg mx-auto">
              Собери собственную подборку любимых книг в формате тир-листа и поделись с сообществом.
            </p>
            <Link
              to="/auth?mode=register&redirect=/what-to-read"
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-bold uppercase tracking-wider bg-white text-black border-2 border-black shadow-[4px_4px_0_0_var(--accent-main)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all duration-100"
            >
              <BookOpen size={18} />
              Создать аккаунт
            </Link>
          </div>
        </div>
      </DashboardLayout>
    </>
  );
}

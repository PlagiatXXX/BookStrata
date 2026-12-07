import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/hooks/useAuthContext";
import { ArrowRight, BarChart3, BookMarked, ChevronDown, ChevronUp, Library, Menu, Star, Users, X, Dna } from "lucide-react";
import { Logo } from "@/ui/Logo";
import { Footer } from "@/ui/Footer";
import { Spinner } from "@/components/Spinner";
import { SEOHead } from "@/components/SEO/SEOHead";
import { hasSession } from "@/lib/authApi";
import { getPublicTierLists } from "@/lib/tierListApi";
import { getForumStats } from "@/lib/battlesApi";
import { getFeaturedCollections } from "@/lib/collectionsApi";
import { heroPhrases } from "./landingData";
import "./LandingPage.css";

// Ленивая загрузка секций ниже фолда (motion, иконки, API-данные — в отдельном чанке)
const LandingBody = lazy(() => import("./LandingBody"));

const HERO_PREVIEW_TIERS = [
  {
    tier: "S",
    color: "#FF6B6B",
    covers: [
      "/images/books/master-i-margarita.webp",
      "/images/books/sto-let-odinochestva.webp",
    ],
  },
  {
    tier: "A",
    color: "#4ECDC4",
    covers: [
      "/images/books/prestuplenie-i-nakazanie.webp",
      "/images/books/imya-vetra.webp",
      "/images/books/schegol.webp",
    ],
  },
  {
    tier: "B",
    color: "#45B7D1",
    covers: [
      "/images/books/anna-karenina.webp",
      "/images/books/voyna-i-mir.webp",
      "/images/books/bratya-karamazovy.webp",
    ],
  },
] as const;

/* ---------- Nav ---------- */
function LandingNav() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [ratingsOpen, setRatingsOpen] = useState(false);
  const ratingsRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // Закрытие дропдауна «Рейтинг книг» по клику вне его
  useEffect(() => {
    if (!ratingsOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!ratingsRef.current?.contains(event.target as Node)) {
        setRatingsOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [ratingsOpen]);

  const goRatingsItem = (path: string) => {
    setRatingsOpen(false);
    setMobileOpen(false);
    navigate(path);
  };

  return (
    <nav className="landing-nav">
      <div className="landing-nav__inner">
        <Logo onClick={() => navigate("/")} />

        <div
          className={`landing-nav__links ${mobileOpen ? "landing-nav__links--open" : ""}`}
        >
          <button
            data-analytics="nav.landing.featured"
            onClick={() => navigate("/templates?section=public")}
            className="landing-nav__link"
            type="button"
          >
            Популярные тир-листы
          </button>
          <div className="relative landing-nav__ratings" ref={ratingsRef}>
            <button
              type="button"
              data-analytics="nav.landing.rankings"
              aria-haspopup="menu"
              aria-expanded={ratingsOpen}
              onClick={() => setRatingsOpen((v) => !v)}
              className="landing-nav__link inline-flex items-center gap-1"
            >
              Рейтинг книг
              <ChevronDown
                size={14}
                aria-hidden="true"
                className={`transition-transform ${ratingsOpen ? "rotate-180" : ""}`}
              />
            </button>
            {ratingsOpen && (
              <div
                role="menu"
                aria-label="Рейтинг книг"
                className="landing-nav__ratings-menu absolute left-0 top-full z-50 mt-1 w-56 rounded-xl border border-slate-700/50 bg-[#0f1525]/95 py-1.5 shadow-2xl shadow-black/60 backdrop-blur-xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  data-analytics="nav.landing.ratings_books"
                  onClick={() => goRatingsItem("/rankings")}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-gray-300 transition-colors hover:bg-slate-800/50 hover:text-white"
                >
                  <BarChart3 size={16} className="shrink-0 text-cyan-400" />
                  <span>Лучшие книги 2026</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-analytics="nav.landing.ratings_celebrities"
                  onClick={() => goRatingsItem("/celebrities")}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-gray-300 transition-colors hover:bg-slate-800/50 hover:text-white"
                >
                  <Star size={16} className="shrink-0 text-amber-400" />
                  <span>Топ знаменитостей</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-analytics="nav.landing.ratings_authors"
                  onClick={() => goRatingsItem("/authors")}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-gray-300 transition-colors hover:bg-slate-800/50 hover:text-white"
                >
                  <Users size={16} className="shrink-0 text-orange-400" />
                  <span>Все авторы</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-analytics="nav.landing.ratings_series"
                  onClick={() => goRatingsItem("/series")}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-gray-300 transition-colors hover:bg-slate-800/50 hover:text-white"
                >
                  <Library size={16} className="shrink-0 text-emerald-400" />
                  <span>Циклы книг</span>
                </button>
              </div>
            )}
          </div>
          <Link
            data-analytics="nav.landing.shelf"
            to="/shelf"
            className="landing-nav__link inline-flex items-center gap-1.5"
          >
            <BookMarked size={15} aria-hidden="true" className="text-yellow-400" />
            Книжная полка
          </Link>
          <Link
            data-analytics="nav.landing.reading_dna"
            to="/reading-dna"
            className="landing-nav__link relative inline-flex items-center gap-1.5"
          >
            <span>Книжный ДНК</span>
            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider bg-linear-to-r from-amber-400 to-amber-500 text-slate-950 border border-amber-300/50 shadow-xs">
              Новинка
            </span>
          </Link>

          <div className="landing-nav__auth">
            <button
              data-analytics="auth.login_landing"
              onClick={() => navigate("/auth")}
              className="landing-nav__link"
              type="button"
            >
              Войти
            </button>
            <button
              data-analytics="auth.register_landing"
              onClick={() => navigate("/auth?mode=register&redirect=/")}
              className="landing-nav__cta landing-nav__cta--primary"
              type="button"
            >
              Регистрация
            </button>
          </div>
        </div>

        <button
          data-analytics="ui.landing.menu_toggle"
          onClick={() => setMobileOpen((v) => !v)}
          className="landing-nav__burger"
          type="button"
          aria-label="Меню"
        >
          {mobileOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>
    </nav>
  );
}

/* ---------- Main landing page ---------- */
export default function LandingPage() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();

  const { data: tierListsData } = useQuery({
    queryKey: ["landing-tierlists"],
    queryFn: () => getPublicTierLists(1, 4, "likes"),
    staleTime: 120_000,
    gcTime: 300_000,
  });

  const { data: forumStats } = useQuery({
    queryKey: ["landing-stats"],
    queryFn: () => getForumStats(),
    staleTime: 120_000,
    gcTime: 300_000,
  });

  const { data: collections } = useQuery({
    queryKey: ["landing-collections"],
    queryFn: getFeaturedCollections,
    staleTime: 120_000,
    gcTime: 300_000,
  });

  const tierLists = tierListsData?.data;
  const videoRef = useRef<HTMLVideoElement>(null);

  const [showScrollTop, setShowScrollTop] = useState(false);
  const [phraseIndex, setPhraseIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setPhraseIndex((prev) => (prev + 1) % heroPhrases.length);
    }, 2500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    video.playbackRate = 0.7;

    // Poster уже в CSS background-image — LCP не зависит от видео.
    // Стартуем видео после загрузки страницы, чтобы не конкурировать за ресурсы.
    const startVideo = () => {
      video.play().catch(() => {
        /* автоплей заблокирован браузером — ок */
      });
    };

    if (document.readyState === "complete") {
      startVideo();
    } else {
      window.addEventListener("load", startVideo, { once: true });
    }

    return () => {
      window.removeEventListener("load", startVideo);
    };
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop(window.scrollY > window.innerHeight * 0.5);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Только если у пользователя была активная сессия — ждём восстановления,
  // чтобы сразу перенаправить на /dashboard без моргания лендинга.
  // Для гостей (PageSpeed, новые пользователи) контент рендерится сразу,
  // не ломая пререндер и LCP.
  if (isAuthLoading && hasSession()) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0a0a0a]">
        <Spinner size="lg" />
      </div>
    );
  }

  // Авторизованные пользователи — редирект на дашборд
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="landing-page">
      <SEOHead
        title="Тир-листы книг онлайн — создавай рейтинги и делись"
        description="Создавай тир-листы книг и делись вкусами: визуальные рейтинги, личная библиотека, подборки с ИИ и сообщество читателей. Бесплатно, без ограничений."
        image="/og-landing.webp"
        url="/"
        preloadImage="/library-bg.webp"
        preloadImageType="image/webp"
      />
      <LandingNav />

      {/* ============ HERO ============ */}
      <section className="landing-hero">
        <video
          className="landing-hero__video"
          src="/lending-hero.mp4"
          muted
          loop
          playsInline
          preload="none"
          ref={videoRef}
          poster="/library-bg.webp"
          aria-hidden="true"
          tabIndex={-1}
        >
          <track kind="captions" src="data:text/vtt,WEBVTT" label="Без звука" default />
        </video>
        <div className="landing-hero__gradient" />
        <div className="landing-hero__pattern" />

        <div className="landing-hero__content">
          <div className="landing-hero__badge">
            Пользовательские рейтинги книг
          </div>

          <h1 className="landing-hero__title">
            Рейтинг книг и тир-листы:{" "}
            <br />
            <span className="landing-hero__carousel">
              <span
                key={phraseIndex}
                className="landing-hero__gradient-text landing-hero__phrase"
              >
                {heroPhrases[phraseIndex]}
              </span>
            </span>
          </h1>

          <p className="landing-hero__subtitle">
            Создавайте тир-листы, ведите личную библиотеку, находите книги по
            вкусу с&nbsp;ИИ и общайтесь с&nbsp;единомышленниками.
          </p>

          <div className="landing-hero__actions">
            <button
              data-analytics="cta.landing.start_free_hero"
              onClick={() => navigate("/tier-lists/new")}
              className="landing-hero__btn landing-hero__btn--primary"
              type="button"
            >
              Создать свой тир-лист
              <ArrowRight size={18} />
            </button>
            <button
              data-analytics="cta.landing.reading_dna_hero"
              onClick={() => navigate("/reading-dna")}
              className="landing-hero__btn landing-hero__btn--secondary"
              type="button"
            >
              <Dna size={18} />
              Узнать свой Книжный ДНК
            </button>
          </div>
        </div>

        {/* Живое превью тир-листа (видимо на десктопе и мобильных) */}
        <div className="landing-hero__mockup" aria-hidden="true">
          <div className="landing-hero__mockup-inner">
            <div className="landing-hero__mockup-header">
              <span>Пример тир-листа</span>
              <span className="landing-hero__mockup-tag">S — B</span>
            </div>
            {HERO_PREVIEW_TIERS.map((row) => (
              <div key={row.tier} className="landing-hero__mockup-row">
                <span
                  className="landing-hero__mockup-tier"
                  style={{ backgroundColor: row.color }}
                >
                  {row.tier}
                </span>
                <div className="landing-hero__mockup-books">
                  {row.covers.map((src) => (
                    <img
                      key={src}
                      src={src}
                      alt=""
                      width={40}
                      height={58}
                      loading="eager"
                      decoding="async"
                      className="landing-hero__mockup-cover"
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============ СЕКЦИИ НИЖЕ ФОЛДА (ленивая загрузка) ============ */}
      <Suspense fallback={<BodySkeleton />}>
        <LandingBody
          tierLists={tierLists}
          forumStats={forumStats}
          collections={collections}
        />
      </Suspense>

      {/* Scroll-to-top button */}
      <button
        data-analytics="ui.landing.scroll_to_top"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        className="fixed left-3 bottom-6 z-40 flex size-9 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/10 text-white backdrop-blur-sm transition-all hover:opacity-70"
        style={{
          opacity: showScrollTop ? 0.35 : 0,
          pointerEvents: showScrollTop ? "auto" : "none",
        }}
        aria-label="Наверх"
        type="button"
      >
        <ChevronUp size={18} />
      </button>

      <Footer variant="landing" />
    </div>
  );
}

/* ---------- Скелетон для ленивых секций ---------- */
function BodySkeleton() {
  return (
    <div className="flex flex-col items-center gap-6 py-20 px-4">
      <div className="w-48 h-4 rounded bg-white/5 animate-pulse" />
      <div className="w-64 h-3 rounded bg-white/5 animate-pulse" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 w-full max-w-5xl">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="aspect-3/4 rounded-xl bg-white/5 animate-pulse"
          />
        ))}
      </div>
    </div>
  );
}

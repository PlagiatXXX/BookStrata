import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BarChart3, ChevronDown, FileText, Library, Menu, Moon, Snowflake, Star, Users, X, type LucideIcon } from "lucide-react";

import { useAuth } from "@/hooks/useAuthContext";
import { Logo } from "@/ui/Logo";
import { Spinner } from "@/components/Spinner";
import { ScrollToTopButton } from "@/components/ScrollToTopButton/ScrollToTopButton";
import { SEOHead } from "@/components/SEO/SEOHead";
import { hasSession } from "@/lib/authApi";
import { getPublicTierLists } from "@/lib/tierListApi";
import { getPublicReadingTickets } from "@/lib/readingDnaApi";
import { getFeaturedCollections } from "@/lib/collectionsApi";

import { HeroBoard } from "./HeroBoard";
import { StrataBands } from "./StrataBands";
import { LANDING_THEMES, useLandingTheme, type LandingTheme } from "./useLandingTheme";
import "./LandingPage.css";

// Секции ниже первого экрана — отдельным чанком (как и раньше)
const LandingBody = lazy(() => import("./LandingBody"));
// Подвал на главной не нужен до прокрутки вниз — грузим лениво
const Footer = lazy(() =>
  import("@/ui/Footer").then((m) => ({ default: m.Footer })),
);

const RATINGS_MENU = [
  { path: "/rankings", label: "Лучшие книги 2026", analytics: "nav.landing.ratings_books", Icon: BarChart3 },
  { path: "/celebrities", label: "Топ знаменитостей", analytics: "nav.landing.ratings_celebrities", Icon: Star },
  { path: "/authors", label: "Все авторы", analytics: "nav.landing.ratings_authors", Icon: Users },
  { path: "/series", label: "Циклы книг", analytics: "nav.landing.ratings_series", Icon: Library },
] as const;

/* ---------- Переключатель тем ---------- */
const THEME_META: Record<LandingTheme, { label: string; Icon: LucideIcon }> = {
  paper: { label: "Бумага", Icon: FileText },
  night: { label: "Ночь", Icon: Moon },
  newyear: { label: "Новый год", Icon: Snowflake },
};

function ThemeSwitch({ theme, onChange }: { theme: LandingTheme; onChange: (t: LandingTheme) => void }) {
  return (
    <div className="lp-theme-switch" role="group" aria-label="Тема оформления">
      {LANDING_THEMES.map((t) => {
        const { label, Icon } = THEME_META[t];
        return (
          <button
            key={t}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={theme === t}
            onClick={() => onChange(t)}
            data-analytics={`ui.landing.theme_${t}`}
          >
            <Icon size={15} aria-hidden="true" />
            <i className="tt-text">{label}</i>
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Навигация ---------- */
function LandingNav({ theme, onThemeChange }: { theme: LandingTheme; onThemeChange: (t: LandingTheme) => void }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [ratingsOpen, setRatingsOpen] = useState(false);
  const ratingsRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!ratingsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!ratingsRef.current?.contains(event.target as Node)) setRatingsOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setRatingsOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [ratingsOpen]);

  const closeAll = () => {
    setRatingsOpen(false);
    setMobileOpen(false);
  };

  return (
    <header className={`lp-nav${mobileOpen ? " is-open" : ""}`}>
      <div className="lp-container lp-nav__inner">
        {/* Настоящий логотип; light — вариант для светлой «бумажной» темы */}
        <Logo light={theme === "paper"} onClick={() => navigate("/")} />

        <nav className="lp-nav__links" aria-label="Основная навигация">
          <Link to="/templates?section=public" className="lp-nav__link" data-analytics="nav.landing.featured" onClick={closeAll}>
            Тир-листы
          </Link>

          <div className="lp-nav__ratings" ref={ratingsRef}>
            <button
              type="button"
              className="lp-nav__link"
              aria-haspopup="menu"
              aria-expanded={ratingsOpen}
              data-analytics="nav.landing.rankings"
              onClick={() => setRatingsOpen((v) => !v)}
            >
              Рейтинги
              <ChevronDown size={14} aria-hidden="true" className={ratingsOpen ? "lp-rot" : ""} />
            </button>
            {ratingsOpen && (
              <div role="menu" aria-label="Рейтинги" className="lp-nav__menu">
                {RATINGS_MENU.map(({ path, label, analytics, Icon }) => (
                  <Link key={path} role="menuitem" to={path} data-analytics={analytics} onClick={closeAll}>
                    <Icon size={16} aria-hidden="true" />
                    {label}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <Link to="/shelf" className="lp-nav__link" data-analytics="nav.landing.shelf" onClick={closeAll}>
            Полка
          </Link>
          <Link to="/reading-dna" className="lp-nav__link" data-analytics="nav.landing.reading_dna" onClick={closeAll}>
            Книжный ДНК<span className="lp-badge-new">new</span>
          </Link>
          <Link to="/auth" className="lp-nav__link lp-nav__mobile-only" data-analytics="auth.login_landing" onClick={closeAll}>
            Войти
          </Link>
        </nav>

        <div className="lp-nav__right">
          <ThemeSwitch theme={theme} onChange={onThemeChange} />
          <Link to="/auth" className="lp-btn lp-btn--ghost lp-btn--sm lp-nav__desktop-only" data-analytics="auth.login_landing">
            Войти
          </Link>
          <Link
            to="/auth?mode=register&redirect=/"
            className="lp-btn lp-btn--primary lp-btn--sm lp-nav__desktop-only"
            data-analytics="auth.register_landing"
          >
            Регистрация
          </Link>
          <button
            type="button"
            className="lp-nav__burger"
            aria-label="Меню"
            aria-expanded={mobileOpen}
            data-analytics="ui.landing.menu_toggle"
            onClick={() => setMobileOpen((v) => !v)}
          >
            {mobileOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>
    </header>
  );
}

/* ---------- Страница ---------- */
export default function LandingPage() {
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const { theme, setTheme } = useLandingTheme();

  // Монтируем тяжёлые секции ниже первого экрана после загрузки/idle,
  // чтобы их рендер не блокировал главный поток в окне замера (TBT).
  // При пререндере — сразу, иначе в SEO-снапшот контент не попадёт.
  const [bodyReady, setBodyReady] = useState(
    () => !!(window as Window & { __PRERENDER__?: boolean }).__PRERENDER__,
  );
  useEffect(() => {
    if (bodyReady) return;
    let cancelled = false;
    const markReady = () => {
      if (!cancelled) setBodyReady(true);
    };
    const onScroll = () => {
      if (window.scrollY > 120) markReady();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    const ric = (
      window as Window & {
        requestIdleCallback?: (
          cb: IdleRequestCallback,
          opts?: IdleRequestOptions,
        ) => number;
        cancelIdleCallback?: (id: number) => void;
      }
    ).requestIdleCallback;
    let idleId: number | undefined;
    let timer: number | undefined;
    if (ric) {
      idleId = ric(markReady, { timeout: 1500 });
    } else {
      timer = window.setTimeout(markReady, 300);
    }
    return () => {
      cancelled = true;
      window.removeEventListener("scroll", onScroll);
      const cic = (
        window as Window & { cancelIdleCallback?: (id: number) => void }
      ).cancelIdleCallback;
      if (idleId !== undefined) cic?.(idleId);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [bodyReady]);

  const { data: tierListsData } = useQuery({
    queryKey: ["landing-tierlists", 8],
    queryFn: () => getPublicTierLists(1, 8, "likes"),
    staleTime: 120_000,
    gcTime: 300_000,
  });

  const { data: dnaTickets } = useQuery({
    queryKey: ["landing-dna-tickets"],
    queryFn: () => getPublicReadingTickets(6),
    staleTime: 120_000,
    gcTime: 300_000,
  });

  const { data: collections } = useQuery({
    queryKey: ["landing-collections"],
    queryFn: getFeaturedCollections,
    staleTime: 120_000,
    gcTime: 300_000,
  });

  // Была активная сессия — ждём восстановления, чтобы сразу уйти на /dashboard без моргания лендинга.
  if (isAuthLoading && hasSession()) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0d121c]">
        <Spinner size="lg" />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="lp-root" data-theme={theme}>
      <SEOHead
        title="Тир-листы книг онлайн — создавай рейтинги и делись"
        description="Создавай тир-листы книг и делись вкусами: визуальные рейтинги, личная библиотека, подборки с ИИ и сообщество читателей. Бесплатно, без ограничений."
        image="/og-landing.webp"
        url="/"
      />

      <LandingNav theme={theme} onThemeChange={setTheme} />
      {theme === "newyear" && <div className="lp-snow" aria-hidden="true" />}

      <main>
        {/* ============ СЛОЙ 01 · ПЕРВЫЙ ЭКРАН ============ */}
        <section className="lp-hero" id="lp-layer-hero" data-layer="Поверхность">
          <div className="lp-container lp-hero__grid">
            <div>
              {theme === "newyear" && (
                <Link to="/tier-lists/new?mode=year-2026" className="lp-ny-ribbon" data-analytics="cta.landing.ny_results">
                  🎄 Книжные итоги 2026: соберите тир-лист прочитанного за&nbsp;год →
                </Link>
              )}
              <p className="lp-eyebrow">Тир-листы книг · бесплатно и без лимитов</p>
              <h1 className="lp-hero__title">
                Расставь книги по&nbsp;полочкам.{" "}
                <em>
                  Буквально.
                  <svg className="lp-hero__underline" viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                    <path d="M3 9 C 45 2, 85 13, 125 6 S 182 5, 197 8" stroke="currentColor" strokeWidth="3.5" fill="none" strokeLinecap="round" />
                  </svg>
                </em>
              </h1>
              <p className="lp-lead lp-hero__lead">
                Соберите тир-лист прочитанного от&nbsp;S до&nbsp;D, узнайте свой читательский архетип и&nbsp;найдите людей
                с&nbsp;таким же вкусом. Попробуйте прямо здесь — перетащите любую книгу в&nbsp;другой ряд.
              </p>
              <div className="lp-hero__actions">
                <Link to="/tier-lists/new" className="lp-btn lp-btn--primary" data-analytics="cta.landing.start_free_hero">
                  Собрать свой тир-лист
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
                <Link to="/reading-dna" className="lp-btn lp-btn--ghost" data-analytics="cta.landing.reading_dna_hero">
                  Узнать свой Книжный ДНК
                </Link>
              </div>
              <div className="lp-hero__meta">
                <span>Без регистрации</span>
                <span>2 минуты</span>
                <span>Импорт с LiveLib</span>
              </div>
            </div>

            <HeroBoard />
          </div>
        </section>

        <StrataBands height={46} top={8} gap={11} amp={5} seed={1} />

        {bodyReady ? (
          <Suspense fallback={<BodySkeleton />}>
            <LandingBody theme={theme} tierLists={tierListsData?.data} dnaTickets={dnaTickets} collections={collections} />
          </Suspense>
        ) : (
          <BodySkeleton />
        )}
      </main>

      <div className="lp-footer-wrap">
        <Suspense fallback={<div aria-hidden="true" style={{ minHeight: 160 }} />}>
          <Footer variant="landing" />
        </Suspense>
      </div>

      <ScrollToTopButton variant="landing" />
    </div>
  );
}

function BodySkeleton() {
  return (
    <div className="lp-container lp-skeleton" aria-hidden="true">
      <div className="lp-skeleton__line" />
      <div className="lp-skeleton__line lp-skeleton__line--short" />
      <div className="lp-skeleton__grid">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="lp-skeleton__card" />
        ))}
      </div>
    </div>
  );
}

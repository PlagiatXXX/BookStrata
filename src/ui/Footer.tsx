import { useState, useEffect, useCallback, useRef } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Sparkles,
  List,
  Folder,
  Users,
  Star,
  User,
  HelpCircle,
  Copy,
  Check,
  ScrollText,
  Shield,
  Info,
  CircleHelp,
  BarChart3,
  BookOpen,
  Library,
  Coffee,
  Scale,
  Shuffle,
} from "lucide-react";
import { CoffeeCup } from "./CoffeeCup";
import { FooterSocials } from "./FooterSocials";
import { Fur } from "@/components/Fur";
import { getDonors } from "@/lib/donorsApi";
import { getCollections } from "@/lib/collectionsApi";
import { YM_GOALS } from "@/lib/ym-goals";
import type { CollectionItem } from "@/types/collection";

const footerStyles = `
@keyframes footer-marquee {
  from { transform: translateX(0); }
  to { transform: translateX(-50%); }
}
.footer-marquee-track {
  animation: footer-marquee 24s linear infinite;
}
.footer-marquee:hover .footer-marquee-track {
  animation-play-state: paused;
}
.footer-display {
  font-family: 'Space Grotesk', 'Montserrat', sans-serif;
}
@media (prefers-reduced-motion: reduce) {
  .footer-marquee-track {
    animation: none;
  }
}
`;

const islandClass =
  "relative z-10 rounded-3xl border border-white/10 bg-[#111a29]/85 p-4 shadow-[0_20px_50px_rgba(0,0,0,0.45)] backdrop-blur-xl sm:p-6";

const linkClass =
  "group flex min-h-9 items-center gap-2 rounded-md px-1 py-1 -mx-1 text-[13.5px] text-slate-300 transition-colors hover:text-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 lg:min-h-7";

const iconClass = "shrink-0 text-slate-500 transition-colors group-hover:text-sky-400";

const legalAnalyticsKeys = new Set([
  "privacy",
  "terms",
  "copyright",
  "privacy_policy",
  "terms_of_use",
]);

function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: "smooth" });
}

const mainLinks = [
  { href: "/", label: "Главная", analyticsKey: "home", icon: <List size={14} /> },
  { href: "/reading-dna", label: "Книжный ДНК", analyticsKey: "reading_dna", icon: <BookOpen size={14} /> },
  { href: "/blog", label: "Блог", analyticsKey: "blog", icon: <BookOpen size={14} /> },
  { href: "/rankings", label: "Рейтинг книг", analyticsKey: "rankings", icon: <BarChart3 size={14} /> },
  { href: "/what-to-read", label: "Что почитать", analyticsKey: "what_to_read", icon: <BookOpen size={14} /> },
  { href: "/celebrities", label: "Знаменитости", analyticsKey: "celebrities", icon: <Star size={14} /> },
  { href: "/authors", label: "Все авторы", analyticsKey: "authors", icon: <Users size={14} /> },
  { href: "/series", label: "Циклы книг", analyticsKey: "series", icon: <Library size={14} /> },
  { href: "/templates", label: "Тир-листы", analyticsKey: "tier_lists", icon: <Folder size={14} /> },
  { href: "/community", label: "Сообщество", analyticsKey: "community", icon: <Users size={14} /> },
];

const landingLinks: { label: string; analyticsKey: string; icon: React.ReactNode; sectionId?: string; href?: string }[] = [
  { sectionId: "features", label: "Возможности", analyticsKey: "features", icon: <Sparkles size={14} /> },
  { sectionId: "pricing", label: "Всё бесплатно", analyticsKey: "pricing", icon: <Shield size={14} /> },
  { sectionId: "screenshots", label: "Как это выглядит", analyticsKey: "screenshots", icon: <List size={14} /> },
  { href: "/reading-dna", label: "Книжный ДНК", analyticsKey: "reading_dna", icon: <BookOpen size={14} /> },
  { href: "/templates?section=public", label: "Тир-листы", analyticsKey: "tier_lists", icon: <Folder size={14} /> },
  { href: "/collections", label: "Подборки", analyticsKey: "collections", icon: <Library size={14} /> },
  { href: "/what-to-read", label: "Что почитать", analyticsKey: "what_to_read", icon: <BookOpen size={14} /> },
];

const userLinks = [
  { href: "/profile", label: "Профиль", analyticsKey: "profile", icon: <User size={14} /> },
  { href: "/about", label: "О проекте", analyticsKey: "about", icon: <Info size={14} /> },
  { href: "/pricing", label: "Поддержать проект", analyticsKey: "donate", icon: <Coffee size={14} /> },
  { href: "/contact", label: "Контакты", analyticsKey: "contact", icon: <HelpCircle size={14} /> },
  { href: "/faq", label: "Вопросы и ответы", analyticsKey: "faq", icon: <CircleHelp size={14} /> },
  { href: "/privacy", label: "Политика", analyticsKey: "privacy", icon: <ScrollText size={14} /> },
  { href: "/terms", label: "Условия", analyticsKey: "terms", icon: <Shield size={14} /> },
  { href: "/copyright", label: "Правообладателям", analyticsKey: "copyright", icon: <Scale size={14} /> },
];

const landingUserLinks: { label: string; analyticsKey: string; icon: React.ReactNode; href?: string; isExternal?: boolean }[] = [
  { href: "/privacy", label: "Политика конфиденциальности", analyticsKey: "privacy_policy", icon: <ScrollText size={14} /> },
  { href: "/terms", label: "Условия использования", analyticsKey: "terms_of_use", icon: <Shield size={14} /> },
  { href: "/copyright", label: "Правообладателям", analyticsKey: "copyright", icon: <Scale size={14} /> },
  { href: "/about", label: "О проекте", analyticsKey: "about", icon: <Info size={14} /> },
  { href: "/contact", label: "Контакты", analyticsKey: "contact", icon: <HelpCircle size={14} /> },
  { href: "/faq", label: "Вопросы и ответы", analyticsKey: "faq", icon: <CircleHelp size={14} /> },
];

const aboutLinks = userLinks.filter((link) => !legalAnalyticsKeys.has(link.analyticsKey));
const aboutLandingLinks = landingUserLinks.filter(
  (link) => !legalAnalyticsKeys.has(link.analyticsKey),
);

type TabKey = "nav" | "collections" | "about";
const TAB_ORDER: TabKey[] = ["nav", "collections", "about"];

type PopupDirection = "above" | "below";

export const Footer = ({ variant }: { variant?: "default" | "landing" }) => {
  const [isDonateOpen, setIsDonateOpen] = useState(false);
  const [popupDirection, setPopupDirection] = useState<PopupDirection>("above");
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("nav");
  const [pickIndex, setPickIndex] = useState(0);
  const location = useLocation();
  const tabRefs = useRef<Record<TabKey, HTMLButtonElement | null>>({
    nav: null,
    collections: null,
    about: null,
  });

  const isLanding = variant === "landing";

  const { data: donors = [] } = useQuery({
    queryKey: ["donors"],
    queryFn: () => getDonors().then((data) => data.map((d) => d.name)),
    staleTime: 5 * 60 * 1000,
    retry: 2,
  });

  const footerRef = useRef<HTMLElement>(null);
  const [shouldFetchCollections, setShouldFetchCollections] = useState(
    () =>
      typeof window === "undefined" ||
      typeof IntersectionObserver === "undefined" ||
      !!(window as Window & { __PRERENDER__?: boolean }).__PRERENDER__,
  );

  useEffect(() => {
    if (shouldFetchCollections) return;
    const el = footerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldFetchCollections(true);
          observer.disconnect();
        }
      },
      { rootMargin: "400px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldFetchCollections]);

  // Популярные подборки — перелинковка коллекций со всех страниц (SEO).
  // Тот же queryKey, что на странице коллекции — общий кэш.
  // Запрос отложен до приближения скролла к футеру, чтобы не блокировать LCP и первый экран.
  const { data: collections = [] } = useQuery({
    queryKey: ["all-collections"],
    queryFn: getCollections,
    staleTime: 60 * 1000,
    retry: 2,
    enabled: shouldFetchCollections,
  });

  const cardNumber = import.meta.env.VITE_DONATE_CARD_NUMBER?.trim() || "";

  const handleCopyCard = async () => {
    try {
      await navigator.clipboard.writeText(cardNumber);
      setCopied(true);
      window.ym?.(109755750, "reachGoal", YM_GOALS.DONATE_COPY);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const el = document.createElement("textarea");
      el.value = cardNumber;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      window.ym?.(109755750, "reachGoal", YM_GOALS.DONATE_COPY);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const recalcPosition = useCallback(() => {
    const button = document.getElementById("donate-button");
    if (!button) return;
    const rect = button.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const popupHeight = 232; // ~220px + 12px gap

    if (spaceBelow >= popupHeight && window.innerWidth >= 768) {
      setPopupDirection("below");
    } else if (spaceAbove >= popupHeight) {
      setPopupDirection("above");
    } else {
      setPopupDirection(spaceAbove > spaceBelow ? "above" : "below");
    }
  }, []);

  const toggleDonate = useCallback(() => {
    if (!isDonateOpen) {
      recalcPosition();
    }
    setIsDonateOpen((prev) => !prev);
  }, [isDonateOpen, recalcPosition]);

  useEffect(() => {
    if (!isDonateOpen) return;
    const handle = () => recalcPosition();
    window.addEventListener("scroll", handle, { passive: true });
    window.addEventListener("resize", handle, { passive: true });
    return () => {
      window.removeEventListener("scroll", handle);
      window.removeEventListener("resize", handle);
    };
  }, [isDonateOpen, recalcPosition]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isDonateOpen) {
        setIsDonateOpen(false);
      }
    };

    const handleClickOutside = (e: MouseEvent) => {
      const button = document.getElementById("donate-button");
      const menu = document.getElementById("donate-menu");
      if (
        isDonateOpen &&
        !button?.contains(e.target as Node) &&
        !menu?.contains(e.target as Node)
      ) {
        setIsDonateOpen(false);
      }
    };

    document.addEventListener("keydown", handleEscape);
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isDonateOpen]);

  // Hide footer on admin and profile pages
  const isHidden =
    location.pathname.startsWith("/admin") || location.pathname === "/profile";
  if (isHidden) return null;

  const handleTabKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>, key: TabKey) => {
    const idx = TAB_ORDER.indexOf(key);
    let next: TabKey | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      next = TAB_ORDER[(idx + 1) % TAB_ORDER.length];
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      next = TAB_ORDER[(idx - 1 + TAB_ORDER.length) % TAB_ORDER.length];
    } else if (e.key === "Home") {
      next = TAB_ORDER[0];
    } else if (e.key === "End") {
      next = TAB_ORDER[TAB_ORDER.length - 1];
    }
    if (next) {
      e.preventDefault();
      setActiveTab(next);
      tabRefs.current[next]?.focus();
    }
  };

  const pick: CollectionItem | undefined =
    collections.length > 0 ? collections[pickIndex % collections.length] : undefined;
  const pickExcerpt = pick?.excerpt ? pick.excerpt.replace(/<[^>]*>/g, "").trim() : "";
  const displayedCollections = collections.slice(0, 8);

  const tabLabels: Record<TabKey, string> = {
    nav: "Навигация",
    collections: "Подборки",
    about: "О проекте",
  };

  return (
    <footer
      ref={footerRef}
      className="relative bg-[radial-gradient(90%_120%_at_80%_100%,#10262b_0%,#0b1321_60%,#09101a_100%)] px-4 py-8 text-slate-200 md:px-8 md:py-10"
    >
      <style>{footerStyles}</style>

      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4">
        <div className={islandClass}>
          {/* Island Top Bar: Brand + Tabs + Actions */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-4 border-b border-white/[0.08] pb-5 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-center">
            <div className="order-1 flex min-w-0 flex-col items-start gap-1 lg:order-none lg:col-start-1 lg:row-start-1 lg:justify-self-start">
              <div className="h-11 w-40 shrink-0 sm:h-14 sm:w-60">
                <Fur text="Букстрата" color="#a855f7" className="h-full w-full">
                  <h2 className="sr-only">Букстрата</h2>
                </Fur>
              </div>
              <span className="pl-1 text-[11px] text-slate-400 sm:text-[12px]">
                Книжное пространство
              </span>
            </div>

            <div
              role="tablist"
              aria-label="Разделы футера"
              className="order-3 inline-flex w-full items-center rounded-full border border-white/[0.08] bg-white/[0.04] p-1 lg:order-none lg:col-start-2 lg:row-start-1 lg:w-auto lg:justify-self-center"
            >
              {TAB_ORDER.map((key) => {
                const isActive = activeTab === key;
                return (
                  <button
                    key={key}
                    ref={(el) => {
                      tabRefs.current[key] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`footer-tab-${key}`}
                    aria-selected={isActive}
                    aria-controls={`footer-panel-${key}`}
                    tabIndex={isActive ? 0 : -1}
                    data-analytics={`nav.footer.tab_${key}`}
                    onClick={() => setActiveTab(key)}
                    onKeyDown={(e) => handleTabKeyDown(e, key)}
                    className={`flex min-h-9 flex-1 cursor-pointer items-center justify-center rounded-full border px-2 py-1.5 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 sm:px-4 sm:text-[13px] lg:min-h-0 lg:flex-none ${
                      isActive
                        ? "border-sky-400/35 bg-sky-500/18 text-sky-300"
                        : "border-transparent text-slate-300 hover:text-white"
                    }`}
                  >
                    {tabLabels[key]}
                    {key === "collections" && displayedCollections.length > 0 && (
                      <span className="ml-1 hidden sm:inline">
                        ({displayedCollections.length})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="contents lg:order-none lg:col-start-3 lg:row-start-1 lg:flex lg:items-center lg:justify-self-end lg:gap-2.5">
              <div className="order-4 w-full lg:order-none lg:w-auto">
                <FooterSocials />
              </div>

              {cardNumber ? (
                <div className="relative order-2 ml-auto flex justify-center lg:order-none lg:ml-0" data-nosnippet>
                  <button
                    type="button"
                    id="donate-button"
                    data-analytics="cta.footer.donate"
                    onClick={toggleDonate}
                    className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-[#f5ead6] px-3 py-2 text-[12px] font-semibold text-[#281b0e] shadow-[3px_3px_0_rgba(255,255,255,0.18)] transition-all hover:translate-x-[2px] hover:translate-y-[2px] hover:bg-[#faefd9] hover:shadow-[1px_1px_0_rgba(255,255,255,0.18)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 sm:px-4 sm:text-[13px]"
                    aria-expanded={isDonateOpen}
                    aria-controls="donate-menu"
                  >
                    <CoffeeCup className="h-4 w-4 shrink-0 text-amber-700" />
                    <span className="whitespace-nowrap">Угостить автора кофе</span>
                  </button>

                  {isDonateOpen && (
                    <div
                      id="donate-menu"
                      className={`absolute z-30 w-[min(calc(100vw-3rem),320px)] max-h-[60dvh] overflow-y-auto rounded-2xl border bg-slate-900/95 backdrop-blur-md transition-all duration-300 origin-bottom-right ${
                        popupDirection === "below" ? "top-full mt-2" : "bottom-full mb-2"
                      } pointer-events-auto scale-100 border-white/15 opacity-100 shadow-[0_20px_50px_rgba(0,0,0,0.5)] right-0`}
                    >
                      <div className="relative p-5">
                        <h4 className="text-base font-bold text-white">Угостить автора</h4>
                        <p className="mt-2 text-left text-xs leading-relaxed text-white/60">
                          Ваша помощь помогает оплачивать сервера и делать BookStrata
                          лучше. Спасибо, что вы с нами!
                        </p>

                        <div className="mt-4 flex flex-col items-stretch gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2.5 sm:flex-row sm:items-center">
                          <span className="text-center font-mono text-xs font-bold tracking-wider text-white sm:text-left">
                            {cardNumber}
                          </span>
                          <button
                            data-analytics="donate.footer.copy_card"
                            onClick={handleCopyCard}
                            className="flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/20 px-2 py-1.5 text-[10px] font-medium text-white/80 transition-colors hover:bg-white/10 sm:py-1"
                            type="button"
                            aria-label="Копировать номер карты"
                          >
                            {copied ? (
                              <Check className="h-3 w-3 text-green-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            {copied ? "Скопировано" : "Копировать"}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>

          {/* Island Content Row: Tabbed Links + Random Collection Card */}
          <div className="grid grid-cols-1 gap-6 pt-6 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-8">
              <div
                id="footer-panel-nav"
                role="tabpanel"
                aria-labelledby="footer-tab-nav"
                hidden={activeTab !== "nav"}
              >
                <nav
                  aria-label="Основная навигация футера"
                  className="grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3"
                >
                  {isLanding
                    ? landingLinks.map((link) => {
                        const isScroll = Boolean(link.sectionId);
                        const analyticsName = `nav.footer.${link.analyticsKey}`;
                        const key = isScroll ? link.sectionId! : link.href!;
                        return isScroll ? (
                          <button
                            key={key}
                            type="button"
                            data-analytics={analyticsName}
                            onClick={() => scrollToSection(link.sectionId!)}
                            className={`${linkClass} cursor-pointer text-left`}
                          >
                            <span className={iconClass} aria-hidden="true">
                              {link.icon}
                            </span>
                            {link.label}
                          </button>
                        ) : (
                          <Link
                            key={key}
                            to={link.href!}
                            data-analytics={analyticsName}
                            className={linkClass}
                          >
                            <span className={iconClass} aria-hidden="true">
                              {link.icon}
                            </span>
                            {link.label}
                          </Link>
                        );
                      })
                    : mainLinks.map((link) => (
                        <Link
                          key={link.href}
                          to={link.href}
                          data-analytics={`nav.footer.${link.analyticsKey}`}
                          className={linkClass}
                        >
                          <span className={iconClass} aria-hidden="true">
                            {link.icon}
                          </span>
                          {link.label}
                        </Link>
                      ))}
                </nav>
              </div>

              <div
                id="footer-panel-collections"
                role="tabpanel"
                aria-labelledby="footer-tab-collections"
                hidden={activeTab !== "collections"}
              >
                <nav
                  aria-label="Популярные подборки"
                  className="grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2"
                >
                  {displayedCollections.length > 0 ? (
                    displayedCollections.map((collection) => (
                      <Link
                        key={collection.id}
                        to={`/collections/${collection.slug}`}
                        className={`${linkClass} min-w-0`}
                      >
                        <span className="truncate">{collection.title}</span>
                      </Link>
                    ))
                  ) : (
                    <Link to="/collections" className={linkClass}>
                      Все подборки
                    </Link>
                  )}
                </nav>
              </div>

              <div
                id="footer-panel-about"
                role="tabpanel"
                aria-labelledby="footer-tab-about"
                hidden={activeTab !== "about"}
              >
                <nav
                  aria-label="О проекте и помощь"
                  className="grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3"
                >
                  {(isLanding ? aboutLandingLinks : aboutLinks).map((link) => (
                    <Link
                      key={link.analyticsKey}
                      to={link.href!}
                      data-analytics={`nav.footer.${link.analyticsKey}`}
                      className={linkClass}
                    >
                      <span className={iconClass} aria-hidden="true">
                        {link.icon}
                      </span>
                      {link.label}
                    </Link>
                  ))}
                </nav>
              </div>
            </div>

            <div className="lg:col-span-4">
              {pick && (
                <div
                  data-testid="random-pick"
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-4"
                >
                  <div className="min-w-0">
                    <div className="footer-display text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                      Случайная идея
                    </div>
                    <Link
                      to={`/collections/${pick.slug}`}
                      data-analytics="nav.footer.random_pick"
                      className="mt-0.5 block line-clamp-2 text-[13.5px] font-semibold text-white transition-colors hover:text-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 rounded-sm"
                    >
                      {pick.title}
                    </Link>
                    <div className="line-clamp-1 text-[12px] text-slate-400">
                      {pickExcerpt || "Подборка книг"}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPickIndex((prev) => (prev + 1) % collections.length)}
                    aria-label="Показать другую подборку"
                    title="Другая подборка"
                    className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/[0.07] text-slate-200 transition-colors hover:bg-sky-500/20 hover:text-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
                  >
                    <Shuffle size={16} aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 px-1">
          {donors.length > 0 && (
            <div
              data-testid="donor-marquee"
              className="flex min-w-0 items-center gap-3"
            >
              <span className="footer-display shrink-0 text-[10px] font-semibold uppercase tracking-wider text-slate-400 sm:text-[11px]">
                Меценаты проекта:
              </span>
              <div className="footer-marquee relative min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_5%,black_95%,transparent)]">
                <div className="footer-marquee-track flex w-max gap-6 text-[12px] text-slate-300">
                  <div className="flex shrink-0 items-center gap-6">
                    {donors.map((name, i) => (
                      <span
                        key={`${name}-${i}`}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <span className="text-red-500" aria-hidden="true">
                          ♥
                        </span>
                        {name}
                      </span>
                    ))}
                  </div>
                  <div
                    aria-hidden="true"
                    className="flex shrink-0 items-center gap-6"
                  >
                    {donors.map((name, i) => (
                      <span
                        key={`dup-${name}-${i}`}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <span className="text-red-500">♥</span>
                        {name}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col items-center gap-3 border-t border-white/[0.08] pt-4 text-center">
            <p className="max-w-4xl text-[11px] leading-relaxed text-slate-400">
              Все права на представленные на сайте изображения обложек, названия и
              цитируемые материалы принадлежат их законным правообладателям. Материалы
              используются исключительно в информационных, культурных и ознакомительных
              целях в соответствии со ст. 1274 ГК РФ.{" "}
              <Link
                to="/copyright"
                className="text-slate-300 underline underline-offset-2 transition-colors hover:text-white"
              >
                Информация для правообладателей
              </Link>
            </p>
            <div className="flex flex-col items-center gap-2 text-[11px] text-slate-400 sm:flex-row sm:gap-4">
              <p>© {new Date().getFullYear()} BookStrata. Все права защищены.</p>
              <span className="hidden text-white/20 sm:inline">•</span>
              <nav
                aria-label="Правовая информация"
                className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1"
              >
                <Link to="/privacy" className="transition-colors hover:text-white">
                  Политика конфиденциальности
                </Link>
                <span className="text-white/20">|</span>
                <Link to="/terms" className="transition-colors hover:text-white">
                  Условия использования
                </Link>
                <span className="text-white/20">|</span>
                <Link to="/copyright" className="transition-colors hover:text-white">
                  Правообладателям
                </Link>
              </nav>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};

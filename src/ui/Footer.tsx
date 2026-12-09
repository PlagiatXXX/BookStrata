import { useState, useEffect, useCallback, useRef } from "react";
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
} from "lucide-react";
import { SocialIcons } from "./SocialIcons";
import { CoffeeCup } from "./CoffeeCup";
import { Fur } from "@/components/Fur";
import { getDonors } from "@/lib/donorsApi";
import { getCollections } from "@/lib/collectionsApi";
import { YM_GOALS } from "@/lib/ym-goals";

const marqueeStyle = `
@keyframes marquee {
  from { transform: translateX(100cqw); }
  to { transform: translateX(-100%); }
}
.animate-marquee {
  animation: marquee 27s linear infinite;
}
.marquee-container {
  container-type: inline-size;
}
`

const glassCard = "backdrop-blur-xl rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.04] to-transparent p-6 shadow-[0_25px_50px_-12px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.18)]";

const TELEGRAM_URL = "https://t.me/PasFedor";
const VK_URL = "https://vk.ru/club237287277";

function scrollToSection(id: string) {
  const el = document.getElementById(id)
  if (el) el.scrollIntoView({ behavior: "smooth" })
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

const combinedLinks = [...mainLinks, ...userLinks];
const combinedLandingLinks = [...landingLinks, ...landingUserLinks];

type PopupDirection = "above" | "below";

export const Footer = ({ variant }: { variant?: "default" | "landing" }) => {
  const [isDonateOpen, setIsDonateOpen] = useState(false);
  const [popupDirection, setPopupDirection] = useState<PopupDirection>("above");
  const [copied, setCopied] = useState(false);
  const location = useLocation();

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
      window.ym?.(109755750, 'reachGoal', YM_GOALS.DONATE_COPY)
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const el = document.createElement("textarea");
      el.value = cardNumber;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      window.ym?.(109755750, 'reachGoal', YM_GOALS.DONATE_COPY)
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

    // На мобилке футер внизу — всегда открываем выше
    // Если сверху тоже не хватает — ставим куда больше места
    if (spaceBelow >= popupHeight && window.innerWidth >= 768) {
      setPopupDirection("below");
    } else if (spaceAbove >= popupHeight) {
      setPopupDirection("above");
    } else {
      // В крайнем случае — выше, попап будет с overflow
      setPopupDirection(spaceAbove > spaceBelow ? "above" : "below");
    }
  }, []);

  const toggleDonate = useCallback(() => {
    if (!isDonateOpen) {
      recalcPosition();
    }
    setIsDonateOpen((prev) => !prev);
  }, [isDonateOpen, recalcPosition]);

  // Пересчитываем позицию при скролле/ресайзе пока открыт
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

  return (
    <footer
      ref={footerRef}
      className="relative overflow-hidden bg-linear-to-b from-[#0d1b2a] via-[#1b263b] to-[#133d28] px-6 pt-16 pb-10"
    >
      <style>{marqueeStyle}</style>

      {/* Organic wave overlays at top */}
      <div className="absolute top-0 left-0 w-full overflow-hidden leading-none">
        <svg viewBox="0 0 1440 120" fill="none" xmlns="http://www.w3.org/2000/svg" className="relative block w-full h-15 md:h-20" preserveAspectRatio="none">
          <path d="M0,40 C180,100 360,10 540,60 C720,110 900,20 1080,60 C1260,100 1350,30 1440,50 L1440,0 L0,0 Z" fill="url(#wave1)" fillOpacity="0.4" />
          <path d="M0,60 C240,110 480,20 720,70 C960,120 1200,30 1440,60 L1440,0 L0,0 Z" fill="url(#wave2)" fillOpacity="0.3" />
          <defs>
            <linearGradient id="wave1" x1="0" y1="0" x2="1440" y2="0">
              <stop offset="0%" stopColor="#1b263b" />
              <stop offset="50%" stopColor="#243447" />
              <stop offset="100%" stopColor="#1b263b" />
            </linearGradient>
            <linearGradient id="wave2" x1="0" y1="0" x2="1440" y2="0">
              <stop offset="0%" stopColor="#133d28" />
              <stop offset="50%" stopColor="#1a4a32" />
              <stop offset="100%" stopColor="#133d28" />
            </linearGradient>
          </defs>
        </svg>
      </div>
      {/* Wave inner glow border */}
      <div className="absolute top-13.75 md:top-18.75 left-0 w-full h-px bg-white/10" />

      {/* Floating books background */}
      <div
        className="absolute inset-0 opacity-[0.15] pointer-events-none"
        style={{ backgroundImage: "url(/footer-bg.webp)", backgroundSize: "cover", backgroundPosition: "center" }}
      />

      {/* Subtle radial glow */}
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.04),transparent_70%)]" />

      <div className="mx-auto flex w-full flex-col gap-8 relative z-10">
        {/* Бренд */}
        <div className="self-start w-56 md:w-72 h-11 md:h-14">
          <Fur text="Букстрата" color="#a855f7" className="w-full h-full">
            {/* семантический заголовок для SEO/скринридеров: визуально заменён мехом */}
            <h2 className="sr-only">Букстрата</h2>
          </Fur>
        </div>

        {/* Main content area */}
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Основное — слева */}
          <div className={glassCard}>
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-white mb-3">
              Основное
            </h3>
            <nav aria-label="Основная навигация футера">
              <ul className="flex flex-col gap-1">
                {(isLanding ? combinedLandingLinks : combinedLinks).map((link) => {
                  const isScroll = "sectionId" in link && link.sectionId;
                  const key = isScroll ? link.sectionId! : ("href" in link ? link.href! : "");
                  const analyticsName = `nav.footer.${link.analyticsKey}`;
                  return (
                    <li key={key}>
                      {isScroll ? (
                        <button
                          data-analytics={analyticsName}
                          onClick={() => scrollToSection(link.sectionId!)}
                          className="group flex items-center gap-1.5 text-[13px] text-white/70 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 rounded-md px-1 py-1 -mx-1 min-h-7 cursor-pointer"
                        >
                          <span className="text-white/40 group-hover:text-white/70 transition-colors">
                            {link.icon}
                          </span>
                          {link.label}
                        </button>
                      ) : (
                        <Link
                          data-analytics={analyticsName}
                          to={"href" in link ? link.href! : ""}
                          className="group flex items-center gap-1.5 text-[13px] text-white/70 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 rounded-md px-1 py-1 -mx-1 min-h-7"
                        >
                          <span className="text-white/40 group-hover:text-white/70 transition-colors">
                            {link.icon}
                          </span>
                          {link.label}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>

          {/* Подборки + Соцсети — по центру */}
          <div className="flex-1 flex flex-col sm:flex-row gap-8 justify-center">
            <div className={glassCard}>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-white mb-3">
                Подборки
              </h3>
              <nav aria-label="Популярные подборки">
                <ul className="flex flex-col gap-1">
                  {collections.slice(0, 8).map((collection) => (
                    <li key={collection.id}>
                      <Link
                        to={`/collections/${collection.slug}`}
                        className="group flex items-center text-[13px] text-white/70 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 rounded-md px-1 py-1 -mx-1 min-h-7"
                      >
                        {collection.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            </div>

            {/* Соцсети + Донат */}
            <div className="flex flex-col gap-5">
              <div className={`${glassCard} flex flex-col items-center text-center py-5!`}>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-white mb-3">
                  Соцсети
                </h3>
                <SocialIcons
                  links={{
                    telegram: TELEGRAM_URL,
                    vk: VK_URL,
                    github: "https://github.com/PlagiatXXX",
                    mail: "mailto:bookstrata@mail.ru",
                    youtube: "https://www.youtube.com/@bookstrata",
                  }}
                />
              </div>

            {/* Donate button */}
            {cardNumber ? (
              <div className="relative flex justify-center" data-nosnippet>
                <button
                  type="button"
                  id="donate-button"
                  data-analytics="cta.footer.donate"
                  onClick={toggleDonate}
                  className="group relative z-20 inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#f6ebd7] px-5 py-2.5 text-sm font-medium text-slate-900 shadow-[0_0_25px_rgba(246,235,215,0.3)] transition-all hover:bg-white hover:scale-[1.02]"
                  aria-expanded={isDonateOpen}
                  aria-controls="donate-menu"
                >
                  <CoffeeCup className="h-5 w-5 text-amber-700 shrink-0" />
                  <span>Угостить автора кофе</span>
                </button>

                {isDonateOpen && (
                  <div
                    id="donate-menu"
                    className={`absolute z-10 w-[min(calc(100vw-3rem),320px)] max-h-[60dvh] overflow-y-auto rounded-2xl border bg-slate-900/95 backdrop-blur-md transition-all duration-300 origin-bottom-right ${
                      popupDirection === "below"
                        ? "top-full mt-2"
                        : "bottom-full mb-2"
                    } pointer-events-auto scale-100 border-white/15 opacity-100 shadow-[0_20px_50px_rgba(0,0,0,0.5)] right-0`}
                  >
                    <div className="relative p-5">
                      <h4 className="text-base font-bold text-white">
                        Угостить автора
                      </h4>
                      <p className="mt-2 text-xs text-white/60 leading-relaxed text-left">
                        Ваша помощь помогает оплачивать сервера и делать BookStrata
                        лучше. Спасибо, что вы с нами!
                      </p>

                      <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2.5">
                        <span className="font-mono text-xs font-bold text-white tracking-wider text-center sm:text-left">
                          {cardNumber}
                        </span>
                        <button
                          data-analytics="donate.footer.copy_card"
                          onClick={handleCopyCard}
                          className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/20 px-2 py-1.5 sm:py-1 text-[10px] font-medium text-white/80 transition-colors hover:bg-white/10 shrink-0"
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
        </div>

        {/* Donor Marquee */}
        {donors.length > 0 && (
          <div data-testid="donor-marquee" className="flex items-center gap-4 w-full border-t border-white/6 pt-6">
            <span className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-white/60">
              Меценаты проекта:
            </span>
            <div className="marquee-container relative flex-1 overflow-hidden">
              <div className="animate-marquee w-fit whitespace-nowrap text-[11px] font-medium text-white/30">
                {donors.map((name) => `♥ ${name}`).join('  ·  ')}
              </div>
            </div>
          </div>
        )}

        {/* Bottom: Disclaimer + Copyright + Links */}
        <div className="flex flex-col items-center text-center gap-3 border-t border-white/6 pt-6 max-w-4xl mx-auto">
          <p className="text-[11px] leading-relaxed text-white/45">
            Все права на представленные на сайте изображения обложек, названия и цитируемые материалы принадлежат их законным правообладателям. Материалы используются исключительно в информационных, культурных и ознакомительных целях в соответствии со ст. 1274 ГК РФ.{" "}
            <Link to="/copyright" className="text-white/70 underline underline-offset-2 hover:text-white transition-colors">
              Информация для правообладателей
            </Link>
          </p>
          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-[11px] text-white/50">
            <p>© {new Date().getFullYear()} BookStrata. Все права защищены.</p>
            <span className="hidden sm:inline text-white/20">•</span>
            <p className="flex items-center gap-2">
              <Link to="/privacy" className="hover:text-white transition-colors">Политика конфиденциальности</Link>
              <span>|</span>
              <Link to="/terms" className="hover:text-white transition-colors">Условия использования</Link>
              <span>|</span>
              <Link to="/copyright" className="hover:text-white transition-colors">Правообладателям</Link>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
};

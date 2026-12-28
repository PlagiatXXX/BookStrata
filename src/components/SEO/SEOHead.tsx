import { COMMUNITY_LINKS } from "@/lib/communityLinks";
import { useEffect } from "react";
import { Helmet } from "react-helmet-async";
import { entityLink } from "./entities";

const SITE_NAME = "BookStrata";
const DEFAULT_DESC = "BookStrata — твоё книжное пространство. Создавайте тир-листы, ведите личную библиотеку, находите книги по вкусу с ИИ и делитесь впечатлениями.";
const DEFAULT_IMAGE = "/og-landing.webp";
const SITE_URL = import.meta.env.VITE_SITE_URL || "https://bookstrata.ru";
const BRAND_SUFFIX = ` | ${SITE_NAME}`;
const ROBOTS_INDEX = "index, follow, max-image-preview:large";
const ROBOTS_NOINDEX = "noindex, nofollow";

/** Обрезка под лимит соцсетей: режем заголовок, бренд оставляем целиком. */
function truncateKeepingBrand(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const base = text.endsWith(BRAND_SUFFIX)
    ? text.slice(0, -BRAND_SUFFIX.length)
    : text;
  const keep = maxLength - BRAND_SUFFIX.length - 1;
  if (keep <= 0) return `${text.slice(0, maxLength - 1)}…`;
  return `${base.slice(0, keep).trimEnd()}…${BRAND_SUFFIX}`;
}

interface SEOHeadProps {
  title?: string;
  description?: string;
  image?: string;
  url?: string;
  type?: "website" | "article" | "profile";
  publishedTime?: string;
  /** Дата последнего изменения (article:modified_time, dateModified в JSON-LD) */
  dateModified?: string;
  author?: string;
  /** Ссылка на профиль/страницу автора для Article JSON-LD */
  authorUrl?: string;
  noindex?: boolean;
  breadcrumbs?: { name: string; url: string }[];
  /** Не добавлять «| BookStrata» к <title> (страницы книг: место в выдаче важнее бренда). og:title/twitter:title всё равно получают бренд. */
  hideSiteName?: boolean;
  /** Данные для Person JSON-LD (страницы людей: профили, знаменитости, авторы) */
  person?: {
    name: string;
    image?: string;
    description?: string;
    knowsAbout?: string;
    jobTitle?: string;
  };
  /** URL изображения для LCP предзагрузки в <head> */
  preloadImage?: string;
  /** MIME-тип предзагружаемого изображения (по умолчанию image/webp) */
  preloadImageType?: string;
  /** Показывать RSS-фид в <head> (по умолчанию true только для контентных страниц: /blog, /news, /community) */
  hasRssFeed?: boolean;
  /** Произвольная JSON-LD разметка страницы (FAQPage, ItemList и т.п.) */
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${SITE_URL}#organization`,
  name: SITE_NAME,
  url: SITE_URL,
  logo: `${SITE_URL}/logo.svg`,
  description: DEFAULT_DESC,
  sameAs: [COMMUNITY_LINKS.telegram, COMMUNITY_LINKS.vk],
};

// Без SearchAction: /search осознанно noindex и закрыт в robots —
// sitelinks-searchbox при таких сигналах не строится, а разметка
// противоречила бы остальной политике индексации
const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}#website`,
  name: SITE_NAME,
  url: SITE_URL,
};

// SiteNavigationElement — основные разделы для быстрых ссылок в поиске
const siteNavigationJsonLd = {
  "@context": "https://schema.org",
  "@type": "SiteNavigationElement",
  "@id": `${SITE_URL}#sitenav`,
  name: "Основные разделы",
  description: "Навигация по разделам BookStrata",
  url: SITE_URL,
  hasPart: [
    { "@type": "SiteNavigationElement", name: "Главная", url: `${SITE_URL}/` },
    { "@type": "SiteNavigationElement", name: "Рейтинг книг", url: `${SITE_URL}/rankings` },
    { "@type": "SiteNavigationElement", name: "Книжный ДНК", url: `${SITE_URL}/reading-dna` },
    { "@type": "SiteNavigationElement", name: "Что почитать", url: `${SITE_URL}/what-to-read` },
    { "@type": "SiteNavigationElement", name: "Коллекции", url: `${SITE_URL}/collections` },
    { "@type": "SiteNavigationElement", name: "Новости и сообщество", url: `${SITE_URL}/community` },
    { "@type": "SiteNavigationElement", name: "Знаменитости", url: `${SITE_URL}/celebrities` },
    { "@type": "SiteNavigationElement", name: "Все авторы", url: `${SITE_URL}/authors` },
    { "@type": "SiteNavigationElement", name: "Циклы книг", url: `${SITE_URL}/series` },
    { "@type": "SiteNavigationElement", name: "Угостить автора", url: `${SITE_URL}/pricing` },
    { "@type": "SiteNavigationElement", name: "О проекте", url: `${SITE_URL}/about` },
    { "@type": "SiteNavigationElement", name: "Контакты", url: `${SITE_URL}/contact` },
  ],
};

export function SEOHead({
  title,
  description = DEFAULT_DESC,
  image = DEFAULT_IMAGE,
  url,
  type = "website",
  publishedTime,
  dateModified,
  author,
  authorUrl,
  noindex,
  breadcrumbs,
  person,
  hideSiteName,
  preloadImage,
  preloadImageType = "image/webp",
  hasRssFeed,
  jsonLd,
}: SEOHeadProps) {
  const extraJsonLd = jsonLd
    ? Array.isArray(jsonLd)
      ? jsonLd
      : [jsonLd]
    : [];
  const showRss =
    hasRssFeed ?? (url ? /^\/(blog|news|community)($|\/)/.test(url) : false);

  // Убираем дублирование бренда: если title уже содержит | BookStrata, не добавляем повторно.
  const cleanTitle = title?.replace(new RegExp(`\\s*\\|\\s*${SITE_NAME}\\s*$`), "");
  // <title> без бренда при hideSiteName (место в выдаче), иначе — с брендом.
  const pageTitle = cleanTitle
    ? hideSiteName
      ? cleanTitle
      : `${cleanTitle} | ${SITE_NAME}`
    : `${SITE_NAME} — твоё книжное пространство | Рейтинги книг и тир-листы`;
  // Соцсети всегда получают бренд: узнаваемость при шаринге не зависит от сниппета.
  const socialTitle = cleanTitle ? `${cleanTitle} | ${SITE_NAME}` : pageTitle;
  // Обрезка под лимиты соцсетей (og:title ≤60, twitter:title ≤70, description ≤200).
  const socialTitleOg = truncateKeepingBrand(socialTitle, 60);
  const socialTitleTwitter = truncateKeepingBrand(socialTitle, 70);
  const socialDesc = description.length > 200 ? `${description.slice(0, 197)}…` : description;
  const pageUrl = url ? `${SITE_URL}${url}` : SITE_URL;
  const imageUrl = image.startsWith("http") ? image : new URL(image, SITE_URL).href;

  // Fallback: react-helmet-async v3 + React 19 не всегда корректно hoist'ит
  // динамические <title>/<meta> в head. Напрямую обновляем DOM.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const head = document.head || document.querySelector("head");
    if (!head) return;

    document.title = pageTitle;

    const setMeta = (selector: string, attr: string, value: string) => {
      let el = head.querySelector(selector) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement("meta");
        const match = selector.match(/\[(name|property)="(.+?)"\]/);
        if (match) {
          el.setAttribute(match[1]!, match[2]!);
        }
        head.appendChild(el);
      }
      el.setAttribute(attr, value);
    };

    const setLink = (selector: string, attr: string, value: string) => {
      let el = head.querySelector(selector) as HTMLLinkElement | null;
      if (!el) {
        el = document.createElement("link");
        const match = selector.match(/\[rel="(.+?)"\]/);
        if (match) el.setAttribute("rel", match[1]!);
        head.appendChild(el);
      }
      el.setAttribute(attr, value);
    };

    setMeta('meta[name="description"]', "content", description);
    setMeta('meta[property="og:title"]', "content", socialTitleOg);
    setMeta('meta[property="og:description"]', "content", socialDesc);
    setMeta('meta[property="og:image"]', "content", imageUrl);
    setMeta('meta[property="og:image:width"]', "content", "1200");
    setMeta('meta[property="og:image:height"]', "content", "630");
    setMeta('meta[property="og:url"]', "content", pageUrl);
    setMeta('meta[property="og:type"]', "content", type);
    setMeta('meta[name="twitter:title"]', "content", socialTitleTwitter);
    setMeta('meta[name="twitter:description"]', "content", socialDesc);
    setMeta('meta[name="twitter:image"]', "content", imageUrl);
    setMeta('meta[name="twitter:image:alt"]', "content", description);

    setMeta('meta[name="robots"]', "content", noindex ? ROBOTS_NOINDEX : ROBOTS_INDEX);

    setLink('link[rel="canonical"]', "href", pageUrl);
  }, [pageTitle, socialTitleOg, socialTitleTwitter, socialDesc, description, imageUrl, pageUrl, type, noindex, title]);

  const breadcrumbJsonLd = breadcrumbs?.length
    ? {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "@id": `${pageUrl}#breadcrumb`,
        itemListElement: breadcrumbs.map((crumb, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: crumb.name,
          item: crumb.url.startsWith("http") ? crumb.url : `${SITE_URL}${crumb.url}`,
        })),
      }
    : null;

  const articleJsonLd =
    type === "article" && publishedTime
      ? {
          "@context": "https://schema.org",
          "@type": "Article",
          headline: title,
          description,
          image: imageUrl,
          author: author
            ? {
                "@type": "Person",
                name: author,
                ...(authorUrl
                  ? {
                      url: authorUrl.startsWith("http")
                        ? authorUrl
                        : `${SITE_URL}${authorUrl}`,
                    }
                  : {}),
              }
            : undefined,
          datePublished: publishedTime,
          ...(dateModified ? { dateModified } : {}),
          publisher: { "@type": "Organization", name: SITE_NAME },
        }
      : null;

  // Person JSON-LD — для страниц людей (профили пользователей, знаменитости)
  const personJsonLd = person
    ? {
        "@context": "https://schema.org",
        "@type": "Person",
        name: person.name,
        ...(url ? entityLink(pageUrl, "person") : { url: pageUrl }),
        image: person.image || imageUrl,
        description: person.description || description,
        ...(person.knowsAbout ? { knowsAbout: person.knowsAbout } : {}),
        ...(person.jobTitle ? { jobTitle: person.jobTitle } : {}),
      }
    : null;

  // WebPage JSON-LD — базовая разметка для всех страниц
  const webpageJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    ...(url ? { "@id": pageUrl } : {}),
    name: pageTitle,
    description,
    url: pageUrl,
    primaryImageOfPage: {
      "@type": "ImageObject",
      url: imageUrl,
    },
    publisher: { "@id": `${SITE_URL}#organization` },
    ...(breadcrumbs
      ? { breadcrumb: { "@id": `${pageUrl}#breadcrumb` } }
      : {}),
  };

  return (
    <Helmet>
      {title && <title>{pageTitle}</title>}
      <meta name="description" content={description} />

      <meta property="og:type" content={type} />
      <meta property="og:title" content={socialTitleOg} />
      <meta property="og:description" content={socialDesc} />
      <meta property="og:image" content={imageUrl} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:url" content={pageUrl} />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:locale" content="ru_RU" />

      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={socialTitleTwitter} />
      <meta name="twitter:description" content={socialDesc} />
      <meta name="twitter:image" content={imageUrl} />
      <meta name="twitter:image:alt" content={description} />

      <link rel="canonical" href={pageUrl} />
      {showRss && (
        <link
          rel="alternate"
          type="application/rss+xml"
          title={`${SITE_NAME} — Новости книжного рейтинга`}
          href={`${SITE_URL}/rss.xml`}
        />
      )}
      {preloadImage && (
        <link
          rel="preload"
          as="image"
          href={preloadImage}
          type={preloadImageType}
          fetchPriority="high"
        />
      )}

      {publishedTime && (
        <meta property="article:published_time" content={publishedTime} />
      )}
      {dateModified && (
        <meta property="article:modified_time" content={dateModified} />
      )}
      {author && <meta name="author" content={author} />}
      <meta name="robots" content={noindex ? ROBOTS_NOINDEX : ROBOTS_INDEX} />

      <script type="application/ld+json">
        {JSON.stringify(organizationJsonLd)}
      </script>
      <script type="application/ld+json">
        {JSON.stringify(websiteJsonLd)}
      </script>
      <script type="application/ld+json">
        {JSON.stringify(siteNavigationJsonLd)}
      </script>
      {breadcrumbJsonLd && (
        <script type="application/ld+json">
          {JSON.stringify(breadcrumbJsonLd)}
        </script>
      )}
      {articleJsonLd && (
        <script type="application/ld+json">
          {JSON.stringify(articleJsonLd)}
        </script>
      )}
      {personJsonLd && (
        <script type="application/ld+json">
          {JSON.stringify(personJsonLd)}
        </script>
      )}
      {extraJsonLd.map((item, i) => (
        <script key={`extra-ld-${i}`} type="application/ld+json">
          {JSON.stringify(item)}
        </script>
      ))}
      <script type="application/ld+json">
        {JSON.stringify(webpageJsonLd)}
      </script>
    </Helmet>
  );
}

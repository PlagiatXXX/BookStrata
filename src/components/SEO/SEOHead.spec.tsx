/// <reference types="vitest/globals" />

import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { SEOHead } from "./SEOHead";

type JsonLdObject = Record<string, unknown> & { "@type"?: string };

function getJsonLdScripts(): JsonLdObject[] {
  return Array.from(
    document.querySelectorAll('script[type="application/ld+json"]'),
  ).map((el) => JSON.parse(el.textContent || "{}") as JsonLdObject);
}

function getPersonJsonLd(): JsonLdObject | undefined {
  return getJsonLdScripts().find((s) => s["@type"] === "Person");
}

function getArticleJsonLd(): JsonLdObject | undefined {
  return getJsonLdScripts().find((s) => s["@type"] === "Article");
}

describe("SEOHead", () => {
  it("Organization ссылается на сообщества, а не на личный профиль", () => {
    render(<SEOHead title="Тест" url="/test" />);
    const org = getJsonLdScripts().find((s) => s["@type"] === "Organization");
    expect(org?.sameAs).toEqual(expect.arrayContaining([
      "https://t.me/bookstrata", "https://vk.ru/club237287277",
    ]));
    expect(org?.sameAs).not.toContain("https://t.me/PasFedor");
  });

  it("SiteNavigationElement содержит раздел «Все авторы» (/authors) и «Циклы книг» (/series)", () => {
    render(<SEOHead title="Тест" url="/test" />);
    const nav = getJsonLdScripts().find(
      (s) => s["@type"] === "SiteNavigationElement",
    );
    expect(nav).toBeDefined();
    const parts = (nav!.hasPart ?? []) as JsonLdObject[];
    expect(
      parts.some((p) => p.url === "https://bookstrata.ru/authors"),
    ).toBe(true);
    expect(
      parts.some((p) => p.url === "https://bookstrata.ru/series"),
    ).toBe(true);
  });

  it("WebSite JSON-LD без SearchAction: поиск закрыт от индексации, searchbox не обещаем", () => {
    render(<SEOHead title="Тест" url="/test" />);
    const website = getJsonLdScripts().find((s) => s["@type"] === "WebSite");
    expect(website).toBeDefined();
    expect(website!.potentialAction).toBeUndefined();
  });

  it("не рендерит Person JSON-LD без пропа person", () => {
    render(<SEOHead title="Тест" url="/test" />);
    expect(getPersonJsonLd()).toBeUndefined();
  });

  it("различает страницу автора и самого автора, на которого ссылаются книги", () => {
    render(<SEOHead title="Данте" url="/authors/dante" person={{ name: "Данте" }} />);
    expect(getPersonJsonLd()?.["@id"]).toBe("https://bookstrata.ru/authors/dante#person");
    const page = getJsonLdScripts().find((ld) => ld["@type"] === "WebPage");
    expect(page?.["@id"]).toBe("https://bookstrata.ru/authors/dante");
  });

  it("рендерит Person JSON-LD при передаче person", () => {
    render(
      <SEOHead
        title="Иван Иванов"
        url="/users/42"
        person={{
          name: "Иван Иванов",
          image: "https://example.com/avatar.jpg",
          description: "Описание профиля",
          knowsAbout: "Писатель",
        }}
      />,
    );

    const person = getPersonJsonLd();
    expect(person).toBeDefined();
    expect(person!.name).toBe("Иван Иванов");
    expect(person!.url).toBe("https://bookstrata.ru/users/42");
    expect(person!.image).toBe("https://example.com/avatar.jpg");
    expect(person!.description).toBe("Описание профиля");
    expect(person!.knowsAbout).toBe("Писатель");
  });

  it("рендерит jobTitle в Person JSON-LD при передаче", () => {
    render(
      <SEOHead
        title="Лев Толстой"
        url="/authors/lev-tolstoy"
        person={{
          name: "Лев Толстой",
          description: "Русский писатель и мыслитель",
          jobTitle: "Писатель",
        }}
      />,
    );

    const person = getPersonJsonLd();
    expect(person).toBeDefined();
    expect(person!.name).toBe("Лев Толстой");
    expect(person!.jobTitle).toBe("Писатель");
  });

  it("использует description из пропа description, если person.description не задан", () => {
    render(
      <SEOHead
        title="Иван Иванов"
        description="Профиль пользователя на BookStrata"
        url="/users/42"
        person={{ name: "Иван Иванов" }}
      />,
    );

    const person = getPersonJsonLd();
    expect(person).toBeDefined();
    expect(person!.description).toBe("Профиль пользователя на BookStrata");
  });

  it("не добавляет knowsAbout, если он не передан", () => {
    render(
      <SEOHead
        title="Иван Иванов"
        url="/users/42"
        person={{ name: "Иван Иванов" }}
      />,
    );

    const person = getPersonJsonLd();
    expect(person).toBeDefined();
    expect(person!.knowsAbout).toBeUndefined();
  });

  it("рендерит Article JSON-LD с датами и автором", () => {
    render(
      <SEOHead
        title="Тир-лист «Фантастика»"
        url="/tier-lists/fantastika"
        type="article"
        publishedTime="2024-01-01T10:00:00Z"
        dateModified="2024-05-01T10:00:00Z"
        author="reader"
      />,
    );

    const article = getArticleJsonLd();
    expect(article).toBeDefined();
    expect(article!.datePublished).toBe("2024-01-01T10:00:00Z");
    expect(article!.dateModified).toBe("2024-05-01T10:00:00Z");
    expect(article!.author).toEqual({ "@type": "Person", name: "reader" });
  });

  it("не добавляет dateModified в Article JSON-LD, если он не передан", () => {
    render(
      <SEOHead title="Статья" url="/blog/statya" type="article" publishedTime="2024-01-01T10:00:00Z" />,
    );

    const article = getArticleJsonLd();
    expect(article).toBeDefined();
    expect(article!.datePublished).toBe("2024-01-01T10:00:00Z");
    expect(article!.dateModified).toBeUndefined();
  });

  it("рендерит meta article:modified_time и meta author при передаче пропсов", () => {
    render(
      <SEOHead
        title="Тир-лист «Фантастика»"
        url="/tier-lists/fantastika"
        type="article"
        publishedTime="2024-01-01T10:00:00Z"
        dateModified="2024-05-01T10:00:00Z"
        author="reader"
      />,
    );

    expect(document.querySelector('meta[property="article:published_time"]')?.getAttribute("content")).toBe(
      "2024-01-01T10:00:00Z",
    );
    expect(document.querySelector('meta[property="article:modified_time"]')?.getAttribute("content")).toBe(
      "2024-05-01T10:00:00Z",
    );
    expect(document.querySelector('meta[name="author"]')?.getAttribute("content")).toBe("reader");
  });

  it("не рендерит meta article:modified_time без пропа dateModified", () => {
    render(
      <SEOHead title="Статья" url="/blog/statya" type="article" publishedTime="2024-01-01T10:00:00Z" />,
    );

    expect(document.querySelector('meta[property="article:modified_time"]')).toBeNull();
  });

  it("при hideSiteName: title и document.title без бренда, og:title и twitter:title с брендом", () => {
    render(
      <SEOHead
        title="Анна Каренина — Лев Толстой: описание и рейтинг"
        url="/books/anna-karenina"
        hideSiteName
      />,
    );

    expect(document.title).toBe("Анна Каренина — Лев Толстой: описание и рейтинг");
    expect(
      document.querySelector('meta[property="og:title"]')?.getAttribute("content"),
    ).toBe("Анна Каренина — Лев Толстой: описание и рейтинг | BookStrata");
    expect(
      document.querySelector('meta[name="twitter:title"]')?.getAttribute("content"),
    ).toBe("Анна Каренина — Лев Толстой: описание и рейтинг | BookStrata");
  });

  it("без hideSiteName бренд добавляется и в title, и в og:title (текущее поведение)", () => {
    render(<SEOHead title="Тир-листы книг" url="/tier-lists" />);

    expect(document.title).toBe("Тир-листы книг | BookStrata");
    expect(
      document.querySelector('meta[property="og:title"]')?.getAttribute("content"),
    ).toBe("Тир-листы книг | BookStrata");
  });

  it("длинный og:title обрезается по тексту, сохраняя бренд целиком", () => {
    render(
      <SEOHead
        title="Тир-листы книг онлайн — создавай рейтинги и делись"
        url="/"
      />,
    );

    const og =
      document.querySelector('meta[property="og:title"]')?.getAttribute("content") ?? "";
    const twitter =
      document.querySelector('meta[name="twitter:title"]')?.getAttribute("content") ?? "";

    expect(og.length).toBeLessThanOrEqual(60);
    expect(og.endsWith(" | BookStrata")).toBe(true);
    expect(og).not.toContain("Book…");
    expect(og.startsWith("Тир-листы книг онлайн")).toBe(true);

    expect(twitter.length).toBeLessThanOrEqual(70);
    expect(twitter.endsWith(" | BookStrata")).toBe(true);
  });

  it("рендерит link rel='preload' для LCP изображения при передаче preloadImage", () => {
    render(
      <SEOHead
        title="Тест"
        url="/test"
        preloadImage="/images/rankings/hero-book3.webp"
        preloadImageType="image/webp"
      />,
    );

    const preloadLink = document.querySelector('link[rel="preload"][as="image"]');
    expect(preloadLink).toBeInTheDocument();
    expect(preloadLink?.getAttribute("href")).toBe("/images/rankings/hero-book3.webp");
    expect(preloadLink?.getAttribute("type")).toBe("image/webp");
  });

  it("не рендерит RSS-ссылку для страниц шаблонов, каталога и книг", () => {
    render(<SEOHead title="Шаблоны тир-листов" url="/templates" />);
    const rssLink = document.querySelector('link[type="application/rss+xml"]');
    expect(rssLink).toBeNull();
  });

  it("рендерит RSS-ссылку для контентных страниц (блог, новости, сообщество)", () => {
    render(<SEOHead title="Статья блога" url="/blog/why-not-goodreads" />);
    const rssLink = document.querySelector('link[type="application/rss+xml"]');
    expect(rssLink).not.toBeNull();
    expect(rssLink?.getAttribute("href")).toBe("https://bookstrata.ru/rss.xml");
  });

  it("учитывает явный флаг hasRssFeed", () => {
    render(<SEOHead title="Тест" url="/custom" hasRssFeed={true} />);
    const rssLink = document.querySelector('link[type="application/rss+xml"]');
    expect(rssLink).not.toBeNull();
  });

  it("добавляет primaryImageOfPage в WebPage JSON-LD", () => {
    render(
      <SEOHead
        title="Хранитель — Тана Френч"
        url="/books/hranitel-tana-french"
        image="https://bookstrata.ru/img/og-hranitel.webp"
      />,
    );

    const webpage = getJsonLdScripts().find((s) => s["@type"] === "WebPage");
    expect(webpage).toBeDefined();
    expect(webpage!.primaryImageOfPage).toEqual({
      "@type": "ImageObject",
      url: "https://bookstrata.ru/img/og-hranitel.webp",
    });
  });

  it("выставляет meta robots с max-image-preview:large для индексируемых страниц и noindex при флаге", () => {
    const { rerender } = render(<SEOHead title="Книга" url="/books/test" />);
    expect(
      document.head.querySelector('meta[name="robots"]')?.getAttribute("content"),
    ).toBe("index, follow, max-image-preview:large");

    rerender(<SEOHead title="Скрытая" url="/auth" noindex />);
    expect(
      document.head.querySelector('meta[name="robots"]')?.getAttribute("content"),
    ).toBe("noindex, nofollow");

    rerender(<SEOHead title="Книга" url="/books/test" />);
    expect(
      document.head.querySelector('meta[name="robots"]')?.getAttribute("content"),
    ).toBe("index, follow, max-image-preview:large");
  });
});

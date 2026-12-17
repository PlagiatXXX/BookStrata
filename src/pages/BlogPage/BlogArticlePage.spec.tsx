import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import BlogArticlePage from "./BlogArticlePage";

vi.mock("@/ui/Footer", () => ({ Footer: () => <div data-testid="mock-footer" /> }));

function renderPage(slug = "non-existent-article") {
  return render(
    <MemoryRouter initialEntries={[`/blog/${slug}`]}>
      <HelmetProvider>
        <Routes>
          <Route path="/blog/:slug" element={<BlogArticlePage />} />
        </Routes>
      </HelmetProvider>
    </MemoryRouter>,
  );
}

describe("BlogArticlePage — обработка 404", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("отображает статью и переходы к другим материалам", async () => {
    renderPage("why-not-goodreads");

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Почему мы не стали копировать Goodreads",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Goodreads — крупнейший книжный каталог/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Как мы сделали SSR для React SPA без Next.js/ }),
    ).toHaveAttribute("href", "/blog/ssr-without-nextjs");
  });

  it("показывает byline автора и отдаёт автора в Article JSON-LD", async () => {
    renderPage("why-not-goodreads");

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Почему мы не стали копировать Goodreads",
      }),
    ).toBeInTheDocument();
    const authorLink = screen.getByRole("link", {
      name: "Фёдор · создатель BookStrata",
    });
    expect(authorLink).toHaveAttribute("href", "/about#author");

    const articleLd = Array.from(
      document.querySelectorAll('script[type="application/ld+json"]'),
    )
      .map((el) => JSON.parse(el.textContent || "{}"))
      .find((data) => data["@type"] === "Article");
    expect(articleLd.author).toEqual({
      "@type": "Person",
      name: "Фёдор",
      url: "https://bookstrata.ru/about#author",
    });
    expect(articleLd.dateModified).toBeUndefined();
  });

  it("несуществующий slug статьи → рендерит NotFoundPage (вместо Soft-404)", async () => {
    renderPage("non-existent-article");

    expect(await screen.findByRole("heading", { name: "Страница не найдена" })).toBeInTheDocument();
  });
});

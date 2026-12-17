import { Link, useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, ArrowRight, Calendar, Clock } from "lucide-react"
import { SEOHead } from "@/components/SEO/SEOHead"
import { Footer } from "@/ui/Footer"
import { Logo } from "@/ui/Logo"
import { articlesMeta } from "@/content/articles"
import { mdToHtml } from "@/utils/mdToHtml"
import { normalizeArticleHtml } from "./normalizeArticleHtml"
import NotFoundPage from "@/pages/NotFoundPage/NotFoundPage"
import "./BlogPage.css"

const rawModules = import.meta.glob<string>(
  "@/content/articles/*.md",
  { query: "?raw", import: "default", eager: true },
)

function pathToSlug(path: string): string {
  return path.replace(/^.*\//, "").replace(/\.md$/, "")
}

function formatArticleDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number)
  return new Date(year, month - 1, day).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  })
}

export default function BlogArticlePage() {
  const navigate = useNavigate()
  const { slug } = useParams<{ slug: string }>()
  const meta = articlesMeta.find((article) => article.slug === slug)
  const entry = Object.entries(rawModules).find(
    ([path]) => pathToSlug(path) === slug,
  )
  const raw = entry?.[1]
  const html = raw ? mdToHtml(raw) : null

  if (!meta || !html) {
    return <NotFoundPage />
  }

  const relatedArticles = articlesMeta
    .filter((article) => article.slug !== meta.slug)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3)

  return (
    <div className="blog-page blog-article-page">
      <SEOHead
        title={meta.title}
        description={meta.description}
        image={meta.image}
        url={`/blog/${meta.slug}`}
        type="article"
        publishedTime={meta.date}
        dateModified={meta.updated}
        author={meta.author}
        authorUrl={meta.authorUrl ?? "/about#author"}
        breadcrumbs={[
          { name: "Главная", url: "/" },
          { name: "Блог", url: "/blog" },
          { name: meta.title, url: `/blog/${meta.slug}` },
        ]}
      />

      <nav className="blog-nav" aria-label="Навигация блога">
        <div className="blog-shell blog-nav__inner">
          <Logo onClick={() => navigate("/")} />
          <Link className="blog-nav__back" to="/blog">
            <ArrowLeft size={15} aria-hidden="true" />
            Все статьи
          </Link>
        </div>
      </nav>

      <main className="blog-shell blog-article">
        <header className="blog-article__header">
          <Link className="blog-article__breadcrumb" to="/blog">
            <ArrowLeft size={14} aria-hidden="true" />
            Блог BookStrata
          </Link>
          <h1>{meta.title}</h1>
          <p className="blog-article__lede">{meta.description}</p>
          <div className="blog-meta">
            <Link to={meta.authorUrl ?? "/about#author"}>
              {`${meta.author}${meta.authorRole ? ` · ${meta.authorRole}` : ""}`}
            </Link>
            <span>
              <Calendar size={14} aria-hidden="true" />
              {formatArticleDate(meta.date)}
            </span>
            <span>
              <Clock size={14} aria-hidden="true" />
              {meta.readingTime}
            </span>
          </div>
          {meta.image && (
            <figure className="blog-article__cover">
              <img src={meta.image} alt={`Иллюстрация к статье «${meta.title}»`} />
            </figure>
          )}
        </header>

        <article
          className="blog-prose"
          dangerouslySetInnerHTML={{ __html: normalizeArticleHtml(html) }}
        />

        <section className="blog-related" aria-labelledby="blog-related-title">
          <div className="blog-section__heading">
            <div>
              <p className="blog-kicker">Продолжить чтение</p>
              <h2 id="blog-related-title">Ещё из блога</h2>
            </div>
            <Link className="blog-text-link" to="/blog">
              Все статьи <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <div className="blog-related__list">
            {relatedArticles.map((article) => (
              <Link
                key={article.slug}
                className="blog-related__link"
                to={`/blog/${article.slug}`}
              >
                <span>{article.title}</span>
                <span className="blog-related__meta">{article.readingTime}</span>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      </main>

      <Footer variant="landing" />
    </div>
  )
}

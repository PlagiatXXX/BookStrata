import { useEffect, useRef } from "react"
import { Link, useNavigate } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { ArrowLeft, ArrowRight, Calendar, Clock, Heart, Layers } from "lucide-react"
import { SEOHead } from "@/components/SEO/SEOHead"
import { Footer } from "@/ui/Footer"
import { Logo } from "@/ui/Logo"
import { articlesMeta, type ArticleMeta } from "@/content/articles"
import { getFeaturedCollections } from "@/lib/collectionsApi"
import { getPublicTierLists, type TierListShort } from "@/lib/tierListApi"
import { booksCountText } from "@/lib/plural"
import { proxyImageUrl } from "@/utils/imageProxy"
import "./BlogPage.css"

const FEATURED_ARTICLE_SLUG = "why-not-goodreads"

function formatArticleDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number)
  return new Date(year, month - 1, day).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

function ArticleArtwork({ article }: { article: ArticleMeta }) {
  if (article.image) {
    return (
      <img
        className="blog-card__image"
        src={article.image}
        alt=""
        loading="lazy"
      />
    )
  }

  return (
    <div className="blog-card__poster" aria-hidden="true">
      <span>BookStrata · журнал</span>
      <strong>{article.title}</strong>
    </div>
  )
}

function FeaturedArticleCard({
  article,
  index,
}: {
  article: ArticleMeta
  index: number
}) {
  return (
    <Link
      className="blog-featured__card"
      to={`/blog/${article.slug}`}
      aria-label={`Читать: ${article.title}`}
      data-featured-slide
    >
      <div className="blog-featured__artwork">
        {article.image ? (
          <img
            src={article.image}
            alt=""
            loading={index === 0 ? "eager" : "lazy"}
            fetchPriority={index === 0 ? "high" : "auto"}
          />
        ) : (
          <div className="blog-featured__poster" aria-hidden="true">
            <span>BookStrata · журнал</span>
          </div>
        )}
      </div>
      <div className="blog-featured__content">
        <p className="blog-kicker">Статья · {article.readingTime}</p>
        <h3>{article.title}</h3>
        <p>{article.description}</p>
        <span className="blog-text-link">
          Читать статью <ArrowRight size={16} aria-hidden="true" />
        </span>
      </div>
    </Link>
  )
}

function FeaturedCollectionCard({
  collection,
}: {
  collection: Awaited<ReturnType<typeof getFeaturedCollections>>[number]
}) {
  return (
    <Link
      to={`/collections/${collection.slug}`}
      className="blog-discovery-card"
      aria-label={`Открыть подборку: ${collection.title}`}
    >
      <div className="blog-discovery-card__artwork">
        {collection.coverImageUrl ? (
          <img src={collection.coverImageUrl} alt="" loading="lazy" />
        ) : (
          <div className="blog-discovery-card__poster" aria-hidden="true">
            <span>{collection.title.slice(0, 1)}</span>
          </div>
        )}
      </div>
      <div className="blog-discovery-card__copy">
        <h3>{collection.title}</h3>
        {collection.excerpt && <p>{collection.excerpt}</p>}
      </div>
    </Link>
  )
}

function CommunityTierListCard({ tierList }: { tierList: TierListShort }) {
  const author = tierList.user?.username || tierList.authorName

  return (
    <Link
      to={`/tier-lists/${tierList.slug || tierList.id}`}
      className="blog-discovery-card"
      aria-label={`Открыть тир-лист: ${tierList.title}`}
    >
      <div className="blog-discovery-card__artwork">
        {tierList.coverImageUrl ? (
          <img
            src={proxyImageUrl(tierList.coverImageUrl, 480)}
            alt=""
            loading="lazy"
          />
        ) : (
          <div className="blog-discovery-card__poster" aria-hidden="true">
            <Layers size={30} />
            {tierList.booksCount != null && tierList.booksCount > 0 && (
              <span>{booksCountText(tierList.booksCount)}</span>
            )}
          </div>
        )}
      </div>
      <div className="blog-discovery-card__copy">
        <h3>{tierList.title}</h3>
        <div className="blog-discovery-card__meta">
          {author && <span>{author}</span>}
          {tierList.likesCount != null && tierList.likesCount > 0 && (
            <span className="blog-likes">
              <Heart size={13} aria-hidden="true" />
              {tierList.likesCount}
            </span>
          )}
        </div>
      </div>
    </Link>
  )
}

export default function BlogPage() {
  const navigate = useNavigate()
  const featuredTrackRef = useRef<HTMLDivElement>(null)
  const orderedArticles = [...articlesMeta].sort((a, b) =>
    b.date.localeCompare(a.date),
  )
  const leadArticle =
    orderedArticles.find((article) => article.slug === FEATURED_ARTICLE_SLUG) ??
    orderedArticles[0]
  const featuredArticles = leadArticle
    ? [
        leadArticle,
        ...orderedArticles.filter((article) => article.slug !== leadArticle.slug),
      ]
    : orderedArticles

  const collectionsQuery = useQuery({
    queryKey: ["collections", "featured"],
    queryFn: getFeaturedCollections,
    staleTime: 5 * 60 * 1000,
  })
  const tierListsQuery = useQuery({
    queryKey: ["dashboard", "communityTierLists"],
    queryFn: () => getPublicTierLists(1, 4, "likes"),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  })

  useEffect(() => {
    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !("IntersectionObserver" in window)
    ) {
      return
    }

    const revealTargets = document.querySelectorAll<HTMLElement>(
      ".blog-page [data-blog-reveal]",
    )
    revealTargets.forEach((target) => target.classList.add("blog-reveal-pending"))

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return
          entry.target.classList.add("is-visible")
          observer.unobserve(entry.target)
        })
      },
      { threshold: 0.12 },
    )

    revealTargets.forEach((target) => observer.observe(target))
    return () => observer.disconnect()
  }, [])

  const scrollFeatured = (direction: "left" | "right") => {
    const track = featuredTrackRef.current
    const firstSlide = track?.querySelector<HTMLElement>("[data-featured-slide]")
    if (!track || !firstSlide) return

    const distance = firstSlide.getBoundingClientRect().width + 20
    track.scrollBy({
      left: direction === "left" ? -distance : distance,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    })
  }

  const collections = collectionsQuery.data ?? []
  const tierLists = tierListsQuery.data?.data ?? []
  const showCollections =
    collectionsQuery.isPending || collectionsQuery.isError || collections.length > 0
  const showTierLists =
    tierListsQuery.isPending || tierListsQuery.isError || tierLists.length > 0

  return (
    <div className="blog-page">
      <SEOHead
        title="Блог BookStrata — книги, читательский вкус и технологии"
        description="Истории о книжном вкусе, читательском ДНК и инструментах, которые помогают выбирать книги."
        url="/blog"
        breadcrumbs={[
          { name: "Главная", url: "/" },
          { name: "Блог", url: "/blog" },
        ]}
      />

      <nav className="blog-nav" aria-label="Навигация блога">
        <div className="blog-shell blog-nav__inner">
          <Logo onClick={() => navigate("/")} />
          <Link className="blog-nav__back" to="/">
            На сайт <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </nav>

      <main>
        <section className="blog-shell blog-hero" aria-labelledby="blog-title">
          <div className="blog-hero__copy" data-blog-reveal>
            <p className="blog-kicker">Журнал BookStrata</p>
            <h1 id="blog-title">Книжный вкус — больше, чем оценка</h1>
            <p className="blog-hero__lede">
              Разговоры о книгах, читательском ДНК и способах находить истории,
              которые подходят именно вам.
            </p>
            <a className="blog-text-link blog-hero__cta" href="#blog-stories">
              Открыть статьи <ArrowRight size={17} aria-hidden="true" />
            </a>
          </div>
          <p className="blog-hero__aside">
            Книги · люди · инструменты
            <span>Заметки для тех, кто читает со вкусом.</span>
          </p>
        </section>

        <section
          className="blog-shell blog-section blog-featured"
          aria-labelledby="blog-featured-title"
          data-blog-reveal
        >
          <div className="blog-section__heading">
            <div>
              <p className="blog-kicker">Редакционный выбор</p>
              <h2 id="blog-featured-title">С чего начать</h2>
            </div>
            <div className="blog-carousel-controls">
              <button
                type="button"
                aria-label="Предыдущая статья"
                onClick={() => scrollFeatured("left")}
                disabled={featuredArticles.length < 2}
              >
                <ArrowLeft size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Следующая статья"
                onClick={() => scrollFeatured("right")}
                disabled={featuredArticles.length < 2}
              >
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
          <div
            className="blog-featured__track"
            ref={featuredTrackRef}
            role="region"
            aria-roledescription="карусель"
            aria-label="Избранные статьи"
            tabIndex={0}
          >
            {featuredArticles.map((article, index) => (
              <FeaturedArticleCard
                key={article.slug}
                article={article}
                index={index}
              />
            ))}
          </div>
        </section>

        <section
          className="blog-shell blog-section blog-stories"
          id="blog-stories"
          aria-labelledby="blog-stories-title"
          data-blog-reveal
        >
          <div className="blog-section__heading">
            <div>
              <p className="blog-kicker">Все материалы</p>
              <h2 id="blog-stories-title">Читайте дальше</h2>
            </div>
            <span className="blog-section__count">
              {articlesMeta.length} {articlesMeta.length === 1 ? "статья" : "статьи"}
            </span>
          </div>
          <div className="blog-stories__grid">
            {orderedArticles.map((article) => (
              <Link
                key={article.slug}
                className="blog-story-card"
                to={`/blog/${article.slug}`}
              >
                <div className="blog-story-card__artwork">
                  <ArticleArtwork article={article} />
                </div>
                <div className="blog-story-card__copy">
                  <h3>{article.title}</h3>
                  <p>{article.description}</p>
                  <div className="blog-meta">
                    <span>
                      <Calendar size={14} aria-hidden="true" />
                      {formatArticleDate(article.date)}
                    </span>
                    <span>
                      <Clock size={14} aria-hidden="true" />
                      {article.readingTime}
                    </span>
                  </div>
                  <span className="blog-text-link">
                    Читать <ArrowRight size={15} aria-hidden="true" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {showCollections && (
          <section
            className="blog-shell blog-section"
            aria-labelledby="blog-collections-title"
            data-blog-reveal
            aria-busy={collectionsQuery.isPending}
          >
            <div className="blog-section__heading">
              <div>
                <p className="blog-kicker">Кураторский выбор</p>
                <h2 id="blog-collections-title">Избранные подборки</h2>
              </div>
              <Link className="blog-text-link" to="/collections">
                Все подборки <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            {collectionsQuery.isPending ? (
              <p className="blog-status" role="status">Загружаем подборки…</p>
            ) : collectionsQuery.isError ? (
              <p className="blog-status" role="alert">
                Не удалось загрузить подборки.{" "}
                <button
                  type="button"
                  onClick={() => void collectionsQuery.refetch()}
                  disabled={collectionsQuery.isFetching}
                >
                  {collectionsQuery.isFetching ? "Загружаем…" : "Повторить"}
                </button>
              </p>
            ) : (
              <div className="blog-discovery-track">
                {collections.map((collection) => (
                  <FeaturedCollectionCard
                    key={collection.id}
                    collection={collection}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {showTierLists && (
          <section
            className="blog-shell blog-section"
            aria-labelledby="blog-tierlists-title"
            data-blog-reveal
            aria-busy={tierListsQuery.isPending}
          >
            <div className="blog-section__heading">
              <div>
                <p className="blog-kicker">Из сообщества</p>
                <h2 id="blog-tierlists-title">Тир-листы читателей</h2>
              </div>
              <Link className="blog-text-link" to="/templates?section=public">
                Все тир-листы <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            {tierListsQuery.isPending ? (
              <p className="blog-status" role="status">Загружаем тир-листы…</p>
            ) : tierListsQuery.isError ? (
              <p className="blog-status" role="alert">
                Не удалось загрузить тир-листы.{" "}
                <button
                  type="button"
                  onClick={() => void tierListsQuery.refetch()}
                  disabled={tierListsQuery.isFetching}
                >
                  {tierListsQuery.isFetching ? "Загружаем…" : "Повторить"}
                </button>
              </p>
            ) : (
              <div className="blog-discovery-track">
                {tierLists.map((tierList) => (
                  <CommunityTierListCard key={tierList.id} tierList={tierList} />
                ))}
              </div>
            )}
          </section>
        )}

        <section className="blog-shell blog-reading-dna" data-blog-reveal>
          <div>
            <p className="blog-kicker">Начните с себя</p>
            <h2>Какой вы читатель?</h2>
          </div>
          <Link className="blog-text-link" to="/reading-dna">
            Пройти тест ДНК <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </section>
      </main>

      <Footer variant="landing" />
    </div>
  )
}

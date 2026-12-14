import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { BookOpen, Sparkles, Calendar, Quote, Tag } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { sileo } from "sileo";
import { DashboardLayout } from "@/layouts/DashboardLayout/DashboardLayout";
import { SEOHead } from "@/components/SEO/SEOHead";
import { Breadcrumbs } from "@/components/SEO/Breadcrumbs";
import { StaticTierView } from "@/components/StaticTierView";
import { BookViewModal } from "@/components/BookViewModal/BookViewModal";
import { AiLibrarianModal } from "@/components/AiLibrarian/AiLibrarianModal";
import { Spinner } from "@/components/Spinner";
import { useBookshelf } from "@/hooks/useBookshelf";
import { collectionShelf } from "@/lib/shelfIdentity";
import { useAuth } from "@/hooks/useAuthContext";
import { getCelebrityBySlug, CELEBRITY_CATEGORIES } from "@/lib/celebritiesApi";
import { TAG_TO_CATEGORY } from "@/data/tag-to-category";
import type { Book } from "@/types";
import { proxyImageUrl } from "@/utils/imageProxy";
import NotFoundPage from "@/pages/NotFoundPage/NotFoundPage";
import "./CelebrityPage.css";

export default function CelebrityPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [viewedBook, setViewedBook] = useState<Book | null>(null);
  const [isAiOpen, setAiOpen] = useState(false);
  const [bioExpanded, setBioExpanded] = useState(false);
  const handleAiOpen = useCallback(() => setAiOpen(true), []);
  const handleAiClose = useCallback(() => setAiOpen(false), []);

  const { data: celebrity, isLoading, isError, refetch } = useQuery({
    queryKey: ["celebrity", slug],
    queryFn: () => getCelebrityBySlug(slug || ""),
    enabled: !!slug,
  });

  const { user: authUser } = useAuth();
  const { shelf: allStatuses, slugShelf } = useBookshelf();
  const shelf = useMemo(() => collectionShelf(celebrity?.books as Record<string, Book>, allStatuses, slugShelf),
    [celebrity?.books, allStatuses, slugShelf]);

  // «Прочитал» — только статус read из полки (совместимость со старым кодом)
  const statuses = useMemo(() => {
    const result: Record<string, "read"> = {};
    for (const [bookId, status] of Object.entries(shelf)) {
      if (status === "read") result[bookId] = "read";
    }
    return result;
  }, [shelf]);

  const markedCount = Object.keys(statuses).length;

  // Тост-фидбек при отметке прочитанного (как в коллекциях)
  const prevStatusesRef = useRef(statuses);
  useEffect(() => {
    const prev = prevStatusesRef.current;
    for (const bookId of Object.keys(statuses)) {
      if (!(bookId in prev)) {
        sileo.success({ title: "✓ Добавлено в прочитанные", duration: 2000 });
      }
    }
    prevStatusesRef.current = statuses;
  }, [statuses]);

  const handleViewBook = useCallback((book: Book) => {
    setViewedBook(book);
  }, []);

  // Собрать свой рейтинг из отмеченных книг знаменитости
  const handleForkCelebrity = useCallback(() => {
    if (!authUser) {
      sileo.action({
        title: 'Сохраните свою версию',
        description: 'Зарегистрируйтесь, чтобы создать свой рейтинг и сохранить его в личной библиотеке.',
        duration: 10000,
        button: {
          title: 'Создать аккаунт',
          onClick: () => navigate(`/auth?mode=register&redirect=${encodeURIComponent(`/celebrities/${slug}`)}`),
        },
      });
      return;
    }
    const readIds = Object.keys(statuses);
    const params = new URLSearchParams();
    params.set('celebrityFork', slug || '');
    if (readIds.length > 0) {
      params.set('readIds', readIds.join(','));
    }
    window.location.href = `/tier-lists/new?${params.toString()}`;
  }, [authUser, navigate, slug, statuses]);

  // Статистика
  const books = celebrity?.books;
  const stats = useMemo(() => {
    if (!books) return { totalBooks: 0 };
    const bookList = Object.values(books) as Book[];
    return { totalBooks: bookList.length };
  }, [books]);

  const categoryLabel = celebrity ? (CELEBRITY_CATEGORIES[celebrity.category] || celebrity.category) : "";

  if (isLoading) {
    return (
      <DashboardLayout showSearch={false}>
        <div className="max-w-4xl mx-auto px-6 py-12">
          <div className="flex items-center justify-center py-12">
            <Spinner size="md" className="mr-2" />
            Загрузка...
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (isError) {
    return (
      <DashboardLayout showSearch={false}>
        <div className="max-w-4xl mx-auto px-6 py-16 text-center">
          <h1 className="text-2xl font-bold mb-4 text-white">Не удалось загрузить данные</h1>
          <p className="text-gray-400 mb-6">Произошла ошибка при загрузке информации о знаменитости.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 cursor-pointer"
          >
            Попробовать снова
          </button>
        </div>
      </DashboardLayout>
    );
  }

  if (!celebrity) {
    return <NotFoundPage />;
  }

  return (
    <>
      <SEOHead
        title={`${celebrity.name} — что читает, любимые книги | BookStrata`}
        description={
          celebrity.biography
            ? `Узнайте, какие книги читает ${celebrity.name}. ${celebrity.biography.slice(0, 200)}`
            : `Любимые книги ${celebrity.name} — подборка книг, которые упоминала знаменитость в интервью.`
        }
        image={proxyImageUrl(celebrity.photoUrl) || undefined}
        url={`/celebrities/${slug}`}
        person={{
          name: celebrity.name,
          image: celebrity.photoUrl ? proxyImageUrl(celebrity.photoUrl) : undefined,
          description: celebrity.biography || undefined,
          knowsAbout: categoryLabel || undefined,
        }}
        breadcrumbs={[{ name: "Знаменитости", url: "/celebrities" }, { name: celebrity.name, url: `/celebrities/${slug}` }]}
      />

      <DashboardLayout showSearch={false}>
        <div className="px-4 sm:px-6 pt-6 pb-4 space-y-1">
          <Breadcrumbs
            items={[
              { label: "Знаменитости", href: "/celebrities" },
              { label: celebrity.name },
            ]}
          />
          <button
            onClick={() => navigate("/celebrities")}
            className="text-xs text-(--ink-2) hover:text-(--accent-main) transition-colors cursor-pointer"
          >
            ← Все знаменитости
          </button>
        </div>

        <article className="max-w-6xl mx-auto px-4 sm:px-6 pb-12">
          {/* Hero секция с фото */}
          <div className="celebrity-hero">
            <div className="celebrity-hero-photo">
              {celebrity.photoUrl ? (
                <img
                  src={proxyImageUrl(celebrity.photoUrl)}
                  alt={celebrity.name}
                  className="celebrity-hero-img"
                  style={{
                    objectPosition: `${celebrity.focalX ?? 50}% ${celebrity.focalY ?? 50}%`,
                  }}
                />
              ) : (
                <div className="celebrity-hero-placeholder">
                  {celebrity.name.charAt(0).toUpperCase()}
                </div>
              )}
            </div>

            <div className="celebrity-hero-info">
              <div className="celebrity-hero-tags">
                {categoryLabel && (
                  <span className="celebrity-hero-category">{categoryLabel}</span>
                )}
              </div>

              <h1 className="celebrity-hero-name">{celebrity.name}</h1>

              {stats.totalBooks > 0 && (
                <div className="celebrity-hero-stats">
                  <BookOpen size={16} />
                  <span>{stats.totalBooks} книг в подборке</span>
                </div>
              )}

              <div className="celebrity-hero-actions">
                <button
                  type="button"
                  onClick={handleAiOpen}
                  className="celebrity-hero-ai-btn"
                >
                  <Sparkles size={16} />
                  Спросить у Букстража
                </button>
              </div>

              {/* Биография — внутри hero-блока */}
              {celebrity.biography && (
                <div className="celebrity-hero-bio">
                  <div className="celebrity-hero-bio-header">
                    <Quote size={14} />
                    <span>Краткая информация</span>
                  </div>
                  <div className="celebrity-hero-bio-wrapper">
                    <p
                      className={`celebrity-hero-bio-text ${bioExpanded ? "expanded" : ""}`}
                    >
                      {celebrity.biography}
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        // Сохраняем позицию скролла, чтобы экран не прыгал
                        const btn = e.currentTarget as HTMLElement;
                        const rect = btn.getBoundingClientRect();
                        const scrollY = window.scrollY;
                        const offsetFromTop = rect.top + scrollY;

                        setBioExpanded((v) => !v);

                        // Восстанавливаем позицию после перерисовки
                        requestAnimationFrame(() => {
                          const newRect = btn.getBoundingClientRect();
                          const newOffsetFromTop = newRect.top + window.scrollY;
                          window.scrollTo({
                            top: scrollY + (newOffsetFromTop - offsetFromTop),
                            behavior: "instant",
                          });
                        });
                      }}
                      className="celebrity-hero-bio-toggle"
                    >
                      {bioExpanded ? "Свернуть" : "Раскрыть"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Тир-лист */}
          {celebrity.tiers && celebrity.tierOrder && celebrity.books && (
            <div className="mb-8">
              <h2 className="celebrity-section-title">
                Любимые книги {celebrity.name}
              </h2>
              <StaticTierView
                tiers={celebrity.tiers as Record<string, import("@/types").Tier>}
                tierOrder={celebrity.tierOrder}
                books={celebrity.books as Record<string, import("@/types").Book>}
                onViewBook={handleViewBook}
                statuses={shelf}
                unrankedBookIds={celebrity.unrankedBookIds}
                linkToBook
              />
            </div>
          )}

          {/* Empty state — если нет книг */}
          {(!celebrity.tiers || !celebrity.books || Object.keys(celebrity.books).length === 0) && (
            <div className="celebrity-empty-books">
              <p className="text-(--ink-2) text-center py-12">
                Подборка книг скоро появится.
              </p>
            </div>
          )}

          {/* CTA — когда есть отметки, под тир-листом */}
          <div className="overflow-hidden transition-all duration-500 ease-in-out" style={{ maxHeight: markedCount > 0 ? '500px' : '0px' }}>
            <div
              className="overflow-hidden transition-all duration-500 ease-in-out"
              style={{ maxHeight: markedCount > 0 ? '500px' : '0px', opacity: markedCount > 0 ? 1 : 0 }}
            >
              <div className="brutal-card brutal-border p-6 mb-8 text-center">
                <p className="text-lg font-bold mb-2">
                  Не согласны с выбором {celebrity.name}?
                </p>
                <p className="text-sm text-(--ink-2) mb-4">
                  Вы читали {markedCount} из {stats.totalBooks} книг этой подборки —{' '}
                  у вас уже есть своё мнение. Расставьте их по своим уровням.
                </p>
                <button
                  onClick={handleForkCelebrity}
                  className="inline-flex items-center gap-1.5 px-6 py-3 text-sm font-bold uppercase tracking-wider bg-white text-black border-2 border-black shadow-[4px_4px_0_0_var(--accent-main)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all duration-100 cursor-pointer"
                >
                  Составить свой рейтинг
                </button>
              </div>
            </div>
          </div>

          {/* Дата обновления */}
          <div className="flex items-center gap-2 mt-8 text-sm text-(--ink-2)">
            <Calendar size={14} />
            <span>Обновлено: {new Date(celebrity.updatedAt).toLocaleDateString("ru-RU", {
              day: "numeric", month: "long", year: "numeric",
            })}</span>
          </div>

          {/* Теги — перелинковка на категории сообщества */}
          {celebrity.tags.length > 0 && (
            <footer className="mt-8 pt-6 border-t border-(--line-soft)">
              <div className="flex items-center gap-2 flex-wrap">
                <Tag size={16} className="text-(--ink-1)" />
                <span className="text-sm text-(--ink-1)">Теги:</span>
                {celebrity.tags.map((tag) => {
                  const categoryId = TAG_TO_CATEGORY[tag];
                  if (categoryId) {
                    return (
                      <Link
                        key={tag}
                        to={`/community?category=${categoryId}#collections`}
                        className="text-sm text-(--accent-main) hover:text-(--accent-hover) transition-colors"
                      >
                        #{tag}
                      </Link>
                    );
                  }
                  return (
                    <Link
                      key={tag}
                      to={`/search?q=${encodeURIComponent(tag)}`}
                      className="text-sm text-(--accent-main) hover:text-(--accent-hover) transition-colors"
                    >
                      #{tag}
                    </Link>
                  );
                })}
              </div>
            </footer>
          )}
        </article>

        {/* Модалки */}
        <BookViewModal
          book={viewedBook}
          isOpen={!!viewedBook}
          onClose={() => setViewedBook(null)}
          isReadOnly
          hideThoughts
        />

        <AiLibrarianModal
          isOpen={isAiOpen}
          onClose={handleAiClose}
          context={{ pageType: 'celebrity', slug: slug || '' }}
        />
      </DashboardLayout>
    </>
  );
}

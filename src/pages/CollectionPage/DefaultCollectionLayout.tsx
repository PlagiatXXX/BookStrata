import { useState, useMemo, useCallback, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Tag, Calendar, BookOpen, Home, ArrowLeft, Star, Dices } from "lucide-react";
import DOMPurify from "dompurify";
import { Helmet } from "react-helmet-async";

import { StaticTierView } from "@/components/StaticTierView";
import { BookViewModal } from "@/components/BookViewModal/BookViewModal";
import { AiLibrarianModal } from "@/components/AiLibrarian/AiLibrarianModal";
import { NotesBlock } from "./NotesBlock";
import { InteractiveShelfBlock } from "./InteractiveShelfBlock";
import { MoodShelf } from "./components/MoodShelf";
import { AdventCalendar } from "./components/AdventCalendar";
import {
  CHRISTMAS_COLLECTION_SLUG,
  matchesMood,
  type ChristmasMoodFilter,
  type StrazhChip,
} from "./christmasMoods";
import { CollectionBooksGuide } from "./components/CollectionBooksGuide";
import { BookSpreadInspector, type SpreadTier } from "./components/BookSpreadInspector";
import { ShelfProgressBar } from "./components/ShelfProgressBar";
import { CollectionCard } from "@/components/CommunityComponents/CollectionCard";
import { useAuth } from "@/hooks/useAuthContext";
import { useBookshelf } from "@/hooks/useBookshelf";
import { collectionShelf, shelfBookKey } from "@/lib/shelfIdentity";
import { sileo } from "sileo";
import { getCollections } from "@/lib/collectionsApi";
import type { CollectionItem } from "@/types/collection";
import type { Book } from "@/types";
import type { ShelfStatus } from "@/lib/shelfApi";
import { proxyImageUrl } from "@/utils/imageProxy";
import { CATEGORIES } from "@/data/categories";
import { TAG_TO_CATEGORY } from "@/data/tag-to-category";
import { pickRelatedCollections } from "./related";

interface DefaultCollectionLayoutProps {
  collection: CollectionItem;
}

/** Данные книги для find-or-create на полке (единый формат для всех кнопок) */
function shelfBookDataFor(book: Book) {
  return {
    title: book.title,
    author: book.author ?? undefined,
    coverImageUrl: book.coverImageUrl || undefined,
    genre: book.genre ?? undefined,
    description: book.description ?? undefined,
    slug: book.slug ?? undefined,
  };
}

/** Ярус (название + цвет) книги по данным коллекции; null — книга вне ярусов */
function findBookTier(
  tiers: CollectionItem["tiers"],
  tierOrder: string[] | undefined,
  bookId: string,
): SpreadTier | null {
  if (!tiers || !tierOrder) return null;
  const tiersMap = tiers as Record<string, import("@/types").Tier>;
  for (const tierId of tierOrder) {
    const tier = tiersMap[tierId];
    if (tier?.bookIds?.includes(bookId)) {
      return { title: tier.title, color: tier.color || "#f59e0b" };
    }
  }
  return null;
}

export function DefaultCollectionLayout({ collection }: DefaultCollectionLayoutProps) {
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  const { shelf: allStatuses, slugShelf, toggleStatus, isLoading: shelfLoading } = useBookshelf();
  const shelf = useMemo(() => collectionShelf(collection.books as Record<string, Book>, allStatuses, slugShelf),
    [collection.books, allStatuses, slugShelf]);
  const isHalloween = collection.theme === "halloween";
  const [viewedBook, setViewedBook] = useState<Book | null>(null);
  const [isAiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState<string | undefined>(undefined);
  const [shelfFilter, setShelfFilter] = useState<"all" | "planned">("all");
  const [mood, setMood] = useState<ChristmasMoodFilter>("all");
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const inspectorRef = useRef<HTMLDivElement | null>(null);

  const currentUserId = authUser?.userId ?? null;

  const handleAiOpen = useCallback(() => {
    setAiPrompt(undefined);
    setAiOpen(true);
  }, []);
  const handleAiClose = useCallback(() => {
    setAiOpen(false);
    setAiPrompt(undefined);
  }, []);
  const handleAskStrazh = useCallback((chip: StrazhChip) => {
    setAiPrompt(chip.prompt);
    setAiOpen(true);
  }, []);

  const handleToggleShelf = useCallback(
    (book: Book, targetStatus: ShelfStatus) => {
      if (shelf[book.id]) {
        setViewedBook(book);
        return;
      }
      toggleStatus(shelfBookKey(book), targetStatus, shelfBookDataFor(book), {
        pulse: true,
        source: "collection",
      });
      if (targetStatus === "want_to_read") {
        sileo.success({
          title: "«Хочу прочитать»",
          description: `«${book.title}» добавлена на вашу полку`,
          duration: 3000,
        });
      } else if (targetStatus === "read") {
        sileo.success({
          title: "«Прочитано»",
          description: `«${book.title}» отмечена как прочитанная`,
          duration: 3000,
        });
      }
    },
    [toggleStatus, shelf],
  );

  const statuses = useMemo(() => {
    const result: Record<string, string> = {};
    for (const [bookId, status] of Object.entries(shelf)) {
      if (status === "read") result[bookId] = "read";
    }
    return result;
  }, [shelf]);

  const markedCount = Object.keys(shelf).length;

  // Рождественская подборка: полка с фильтрами по настроению (только она)
  const isChristmasCollection = collection.slug === CHRISTMAS_COLLECTION_SLUG;

  const orderedBooks = useMemo<Book[]>(() => {
    if (!collection.tiers || !collection.tierOrder || !collection.books) return [];
    const books = collection.books as Record<string, Book>;
    const tiers = collection.tiers as Record<string, import("@/types").Tier>;
    return collection.tierOrder.flatMap((tierId) =>
      (tiers[tierId]?.bookIds ?? [])
        .map((id) => books[id])
        .filter((b): b is Book => Boolean(b)),
    );
  }, [collection.tiers, collection.tierOrder, collection.books]);

  const savedSlugs = useMemo(() => new Set(Object.keys(slugShelf)), [slugShelf]);

  // Разворот-инспектор: новый вид для обычных curated-коллекций (кроме рождественской)
  const showSpread = Boolean(
    collection.type === "curated" &&
      !isChristmasCollection &&
      collection.tiers &&
      collection.tierOrder &&
      orderedBooks.length > 0,
  );

  const selectedBook = useMemo<Book | null>(() => {
    if (!showSpread || !collection.books) return null;
    const booksMap = collection.books as Record<string, Book>;
    const fallbackId = orderedBooks[0]?.id;
    const id = selectedBookId && booksMap[selectedBookId] ? selectedBookId : fallbackId;
    return (id && booksMap[id]) || null;
  }, [showSpread, collection.books, orderedBooks, selectedBookId]);

  const selectedTier: SpreadTier | null = selectedBook
    ? findBookTier(collection.tiers, collection.tierOrder, selectedBook.id)
    : null;

  const selectedStatus = selectedBook ? shelf[selectedBook.id] : undefined;
  const plannedCount = useMemo(
    () => Object.values(shelf).filter((status) => status === "want_to_read").length,
    [shelf],
  );

  const scrollToInspectorOnMobile = useCallback(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    if (window.matchMedia("(min-width: 1024px)").matches) return;
    inspectorRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, []);

  const handleSelectBook = useCallback(
    (book: Book) => {
      setSelectedBookId(book.id);
      scrollToInspectorOnMobile();
    },
    [scrollToInspectorOnMobile],
  );

  const handleRandomBook = useCallback(() => {
    if (orderedBooks.length === 0) return;
    const candidates = orderedBooks.filter((b) => b.id !== selectedBook?.id);
    const pool = candidates.length > 0 ? candidates : orderedBooks;
    const next = pool[Math.floor(Math.random() * pool.length)];
    if (!next) return;
    setSelectedBookId(next.id);
    scrollToInspectorOnMobile();
  }, [orderedBooks, selectedBook, scrollToInspectorOnMobile]);

  const handleSpreadToggleShelf = useCallback(
    (book: Book) => {
      const status = shelf[book.id];
      if (!status) {
        handleToggleShelf(book, "want_to_read");
        return;
      }
      // Повторный клик по активному статусу снимает отметку (контракт useBookshelf);
      // source: "collection" — чтобы снятие попало в аналитику с тем же источником
      toggleStatus(shelfBookKey(book), status, shelfBookDataFor(book), {
        source: "collection",
      });
    },
    [shelf, handleToggleShelf, toggleStatus],
  );

  const dimmedBookIds = useMemo<ReadonlySet<string> | undefined>(() => {
    if (!isChristmasCollection || mood === "all") return undefined;
    return new Set(
      orderedBooks.filter((book) => !matchesMood(book.slug, mood)).map((book) => book.id),
    );
  }, [isChristmasCollection, mood, orderedBooks]);

  const stats = useMemo(() => {
    if (!collection.books) return { totalBooks: 0 };
    const bookList = Object.values(collection.books) as Book[];
    return { totalBooks: bookList.length };
  }, [collection.books]);

  // Фильтрация книг по статусу полки для tier view
  const filteredBooks = useMemo(() => {
    if (!collection.books || shelfFilter === "all") return collection.books;
    const result: Record<string, Book> = {};
    for (const [key, book] of Object.entries(collection.books)) {
      const b = book as Book;
      if (shelf[b.id] === "want_to_read") {
        result[key] = b;
      }
    }
    return result;
  }, [collection.books, shelfFilter, shelf]);

  const { data: allCollections = [] } = useQuery({
    queryKey: ["all-collections"],
    queryFn: getCollections,
    staleTime: 60 * 1000,
    retry: 2,
  });

  const relatedCollections = useMemo(
    () => pickRelatedCollections(collection, allCollections, 6),
    [collection, allCollections],
  );

  const handleViewBook = useCallback((book: Book) => {
    setViewedBook(book);
  }, []);

  const handleFork = useCallback(() => {
    if (!currentUserId) {
      sileo.action({
        title: "Сохраните свою версию",
        description: "Зарегистрируйтесь, чтобы создать свой рейтинг и сохранить его в личной библиотеке.",
        duration: 10000,
        button: {
          title: "Создать аккаунт",
          onClick: () => navigate(`/auth?mode=register&redirect=${encodeURIComponent(`/collections/${collection.slug}`)}`),
        },
      });
      return;
    }
    const readIds = Object.keys(statuses);
    const params = new URLSearchParams();
    params.set("fork", collection.slug || "");
    if (readIds.length > 0) {
      params.set("readIds", readIds.join(","));
    }
    window.location.href = `/tier-lists/new?${params.toString()}`;
  }, [currentUserId, navigate, collection.slug, statuses]);

  const sanitizedContent = useMemo(() => {
    if (!collection.content) return "";
    return DOMPurify.sanitize(collection.content);
  }, [collection.content]);

  const genreCategory =
    collection.categoryId && collection.categoryId !== "all"
      ? CATEGORIES.find((c) => c.id === collection.categoryId)
      : undefined;

  const heroActionButtons = (
    <>
      {showSpread && (
        <button
          type="button"
          onClick={handleRandomBook}
          className="collection-random-btn"
        >
          <Dices size={18} aria-hidden="true" />
          <span>Случайная книга</span>
        </button>
      )}
      <button
        type="button"
        onClick={handleAiOpen}
        className={`relative group overflow-hidden inline-flex items-center gap-2 px-4 sm:px-6 py-2.5 sm:py-3 rounded-full text-sm font-semibold transition-all duration-300 active:scale-95 cursor-pointer${isHalloween ? " collection-ai-cta--halloween" : ""}`}
        style={isHalloween ? undefined : {
          background: "linear-gradient(90deg, #f59e0b, #d97722, #ff9837)",
          color: "#0b0f19",
          fontFamily: "'Plus Jakarta Sans', sans-serif",
          boxShadow: "0 0 28px rgba(245, 158, 11, 0.45)",
        }}
      >
        {isHalloween && (
          <img
            aria-hidden="true"
            alt=""
            className="collection-ai-cta-pumpkin"
            src="/halloween-pumpkin.webp"
          />
        )}
        <span>Спросить у Букстража</span>
        <span
          className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px]${isHalloween ? " collection-ai-cta-badge" : ""}`}
          style={isHalloween ? undefined : { background: "rgba(10, 14, 24, 0.3)", color: "#0b0f19" }}
        >
          AI
        </span>
      </button>
    </>
  );

  return (
    <>
      <Helmet>
        {collection.books && Object.keys(collection.books).length > 0 && (
          <script type="application/ld+json">
            {JSON.stringify({
              "@context": "https://schema.org",
              "@type": "ItemList",
              name: collection.title,
              description: collection.excerpt || "",
              url: `${import.meta.env.VITE_SITE_URL || "https://bookstrata.ru"}/collections/${collection.slug}`,
              numberOfItems: Object.keys(collection.books).length,
              itemListElement: Object.values(collection.books).map((book, index) => {
                const image = proxyImageUrl(book.coverImageUrl);
                return {
                  "@type": "ListItem",
                  position: index + 1,
                  item: {
                    "@type": "Book",
                    name: book.title,
                    author: book.author
                      ? { "@type": "Person", name: book.author }
                      : undefined,
                    // data-URI обложки в JSON-LD не кладём (как в tier-list):
                    // краулеру не нужна, а HTML пухнет на мегабайты
                    ...(image && !image.startsWith("data:") ? { image } : {}),
                    ...(book.description ? { description: book.description } : {}),
                    ...(book.genre ? { genre: book.genre } : {}),
                  },
                };
              }),
            })}
          </script>
        )}
      </Helmet>

      {/* Main container with padding (except tier list) */}
      <div className="max-w-container-max mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumbs + Назад */}
        <div
          className="pt-4 sm:pt-6 pb-3 sm:pb-4 flex flex-wrap items-center justify-between gap-2 sm:gap-3"
          style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '0.8125rem' }}
        >
          <nav className="flex items-center flex-wrap gap-1.5 sm:gap-2" style={{ color: '#d8c3ad' }}>
            <a href="/" className="hover:text-[#f59e0b] transition-colors flex items-center gap-1">
              <Home size={14} className="sm:w-4 sm:h-4" />
              <span className="hidden sm:inline">Главная</span>
            </a>
            <span style={{ color: '#534434' }}>/</span>
            <a href="/rankings" className="hover:text-[#f59e0b] transition-colors">Рейтинги</a>
            <span style={{ color: '#534434' }}>/</span>
            {genreCategory && (
              <>
                <a href={`/topics/${genreCategory.id}`} className="hover:text-[#f59e0b] transition-colors">{genreCategory.label}</a>
                <span style={{ color: '#534434' }}>/</span>
              </>
            )}
            <span className="truncate max-w-[150px] sm:max-w-[340px]" style={{ color: '#dfe2f1' }}>{collection.title}</span>
          </nav>

          <Link
            to="/collections"
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full transition-all duration-300 shadow-sm backdrop-blur-md group"
            style={{
              background: 'rgba(23, 27, 38, 0.7)',
              color: '#d8c3ad'
            }}
          >
            <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
            <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '0.8125rem' }}>Назад к подборкам</span>
          </Link>
        </div>

        {/* Header */}
        <header className="mt-4 sm:mt-space-md mb-6 sm:mb-space-2xl">
          <div className={showSpread ? "collection-hero-grid" : "flex flex-col lg:flex-row lg:items-end justify-between gap-4 sm:gap-space-xl"}>
            <div className="collection-hero-grid__intro max-w-3xl flex flex-col">
              {collection.type === "curated" && (
                <div className="flex items-center gap-2 mb-2">
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.5625rem] font-bold tracking-widest uppercase"
                    style={{
                      background: 'rgba(245, 158, 11, 0.1)',
                      color: '#f59e0b',
                      fontFamily: "'Plus Jakarta Sans', sans-serif"
                    }}
                  >
                    <Star size={14} />
                    КУРАТОРСКИЙ ВЫБОР 2026
                  </span>
                </div>
              )}
              {isChristmasCollection ? (
                <>
                  <h1
                    className="text-[1.75rem] sm:text-4xl md:text-5xl leading-[1.08] tracking-tight"
                    style={{ fontFamily: "'Newsreader', serif", color: '#dfe2f1', fontWeight: 400 }}
                  >
                    15 книг для{' '}
                    <span
                      className="italic font-normal"
                      style={{
                        background: 'linear-gradient(90deg, #ffc174, #f59e0b, #ffb783)',
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent',
                        fontFamily: "'Newsreader', serif"
                      }}
                    >
                      рождественских
                    </span>{' '}
                    вечеров
                  </h1>
                  <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-white/55">
                    От Диккенса до уютных романов про книжный магазин: что почитать на Новый год
                    под плед и какао.
                  </p>
                </>
              ) : (
                <h1
                  className="text-[1.75rem] sm:text-4xl md:text-5xl leading-[1.08] tracking-tight"
                  style={{ fontFamily: "'Newsreader', serif", color: '#dfe2f1', fontWeight: 400 }}
                >
                  {collection.title}{' '}
                  <span
                    className="italic font-normal"
                    style={{
                      background: 'linear-gradient(90deg, #ffc174, #f59e0b, #ffb783)',
                      WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                      fontFamily: "'Newsreader', serif"
                    }}
                  >
                    — рейтинг книг 2026
                  </span>
                </h1>
              )}
              {showSpread && (
                <div className="flex flex-wrap items-center gap-3 mt-5">
                  {heroActionButtons}
                </div>
              )}
              {showSpread && (
                <div className="collection-hero-notes">
                  <NotesBlock
                    excerpt={collection.excerpt}
                    editorialNote={collection.editorialNote}
                  />
                </div>
              )}
            </div>

            {showSpread ? (
              /* Разворот выбранной книги — в шапке-герое (как в референсе) */
              <div className="collection-hero-grid__spread" ref={inspectorRef}>
                {selectedBook && (
                  <BookSpreadInspector
                    book={selectedBook}
                    tier={selectedTier}
                    isOnShelf={Boolean(selectedStatus)}
                    onToggleShelf={handleSpreadToggleShelf}
                    onViewBook={handleViewBook}
                    onRandomBook={handleRandomBook}
                  />
                )}
              </div>
            ) : (
              /* AI Assistant CTA */
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 self-start lg:self-end mt-4 lg:mt-0">
                {heroActionButtons}
              </div>
            )}
          </div>
        </header>

        {/* Stats bar */}
        {collection.type === "curated" && (
          <div className="collection-stats-bar mb-6">
            <span className="flex items-center gap-1">
              <BookOpen size={14} />
              {stats.totalBooks} книг в подборке
            </span>
            <span className="flex items-center gap-1">
              <Calendar size={14} />
              {new Date(collection.createdAt).toLocaleDateString("ru-RU", {
                month: "long",
                year: "numeric",
              })}
            </span>
          </div>
        )}

        {/* Byline автора для литературных коллекций */}
        {collection.type === "literary" && (
          <div className="collection-stats-bar mb-6">
            <span>Автор: Фёдор</span>
            <span className="flex items-center gap-1">
              <Calendar size={14} />
              Обновлено{" "}
              {new Date(collection.updatedAt).toLocaleDateString("ru-RU", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </span>
          </div>
        )}

        {/* Теги — строкой под шапкой */}
        {collection.tags.length > 0 && (
          <div className="mb-6 flex items-center gap-2 flex-wrap">
            <Tag size={16} className="text-(--ink-1)" />
            <span className="text-sm text-(--ink-1)">Теги:</span>
            {collection.tags.map((tag) => {
              const categoryId = TAG_TO_CATEGORY[tag];
              if (categoryId) {
                return (
                  <Link
                    key={tag}
                    to={`/topics/${categoryId}`}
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
        )}

        {/* Полка с настроениями (рождественская подборка) */}
        {isChristmasCollection && orderedBooks.length > 0 && (
          <MoodShelf
            books={orderedBooks}
            mood={mood}
            onMoodChange={setMood}
            savedSlugs={savedSlugs}
            onSelectBook={handleViewBook}
            onAskStrazh={handleAskStrazh}
          />
        )}

        {/* Bento Grid: Notes + Interactive Shelf (для рождественской и fallback) */}
        {!showSpread && (
          <div className="collection-bento-grid">
            <NotesBlock
              excerpt={collection.excerpt}
              editorialNote={collection.editorialNote}
            />

            {collection.type === "curated" &&
              (isChristmasCollection && orderedBooks.length > 0 ? (
                <AdventCalendar
                  books={orderedBooks}
                  savedSlugs={savedSlugs}
                  onSelectBook={handleViewBook}
                />
              ) : (
                <InteractiveShelfBlock
                  books={collection.books as Record<string, import("@/types").Book>}
                  shelfFilter={shelfFilter}
                  onShelfFilterChange={setShelfFilter}
                />
              ))}
          </div>
        )}

        {/* Value callout */}
        {collection.type === "curated" && markedCount === 0 && (
          <div className="brutal-card brutal-border p-5 mb-8 border-l-4" style={{ borderLeftColor: "var(--accent-main)" }}>
            <p className="text-sm text-(--ink-1) leading-relaxed">
              <span className="font-bold">Сохраняйте понравившиеся книги на полку</span> —{' '}
              нажмите на книгу и добавьте её кнопкой «На полку».{' '}
              Подборка всегда будет под рукой, а из сохранённых книг соберётся ваш личный список чтения.
            </p>
          </div>
        )}

        {/* Рабочее пространство: прогресс полки + тир-лист */}
        {showSpread ? (
          <section className="collection-workspace" aria-label="Тир-лист коллекции">
            <ShelfProgressBar
              markedCount={markedCount}
              plannedCount={plannedCount}
              totalBooks={stats.totalBooks}
              shelfFilter={shelfFilter}
              onShelfFilterChange={setShelfFilter}
            />
            <StaticTierView
              tiers={collection.tiers as Record<string, import("@/types").Tier>}
              tierOrder={collection.tierOrder ?? []}
              books={filteredBooks as Record<string, import("@/types").Book>}
              onSelectBook={handleSelectBook}
              selectedBookId={selectedBook?.id}
              statuses={shelf}
              unrankedBookIds={collection.unrankedBookIds}
            />
          </section>
        ) : (
          collection.type === "curated" && collection.tiers && collection.tierOrder && collection.books && (
            <div className="mb-8">
              <StaticTierView
                tiers={collection.tiers as Record<string, import("@/types").Tier>}
                tierOrder={collection.tierOrder}
                books={filteredBooks as Record<string, import("@/types").Book>}
                onViewBook={handleViewBook}
                statuses={shelf}
                unrankedBookIds={collection.unrankedBookIds}
                linkToBook
              />
            </div>
          )
        )}

        {/* Гид по книгам рейтинга (для читателей и Googlebot / Search Console) */}
        {collection.type === "curated" && collection.tiers && collection.tierOrder && collection.books && (
          <CollectionBooksGuide
            tiers={collection.tiers as Record<string, import("@/types").Tier>}
            tierOrder={collection.tierOrder}
            books={collection.books as Record<string, import("@/types").Book>}
            shelfStatuses={shelf}
            onToggleShelf={shelfLoading ? undefined : handleToggleShelf}
            unrankedBookIds={collection.unrankedBookIds}
            dimmedBookIds={dimmedBookIds}
          />
        )}

        {/* CTA */}
        <div className="overflow-hidden transition-all duration-500 ease-in-out" style={{ maxHeight: collection.type === "curated" && markedCount > 0 ? "500px" : "0px" }}>
          <div
            className="overflow-hidden transition-all duration-500 ease-in-out"
            style={{ maxHeight: collection.type === "curated" && markedCount > 0 ? "500px" : "0px", opacity: collection.type === "curated" && markedCount > 0 ? 1 : 0 }}
          >
            <div className="brutal-card brutal-border p-6 mb-8 text-center">
              {markedCount >= 4 ? (
                <>
                  <p className="text-lg font-bold mb-2">
                    Не согласны с этим рейтингом?
                  </p>
                  <p className="text-sm text-(--ink-2) mb-4">
                    На вашей полке {markedCount} из {stats.totalBooks} книг этой подборки. Соберите свой рейтинг.
                  </p>
                  <button
                    onClick={handleFork}
                    className="inline-flex items-center gap-1.5 px-6 py-3 text-sm font-bold uppercase tracking-wider bg-white text-black border-2 border-black shadow-[4px_4px_0_0_var(--accent-main)] hover:translate-x-[4px] hover:translate-y-[4px] hover:shadow-none transition-all duration-100 cursor-pointer"
                  >
                    Составить свой рейтинг
                  </button>
                </>
              ) : (
                <>
                  <p className="text-lg font-bold mb-2">
                    Не согласны с этим рейтингом?
                  </p>
                  <p className="text-sm text-(--ink-2) mb-4">
                    Отмечено {markedCount} из {stats.totalBooks} книг. Отмечайте дальше или{' '}
                    сразу соберите свой рейтинг.
                  </p>
                  <button
                    onClick={handleFork}
                    className="inline-flex items-center gap-1.5 px-6 py-2 text-sm font-medium uppercase tracking-wider bg-white text-black border-2 border-black shadow-[4px_4px_0_0_var(--accent-main)] hover:translate-x-[4px] hover:translate-y-[4px] hover:shadow-none transition-all duration-100 cursor-pointer"
                  >
                    Составить свой рейтинг
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Last updated */}
        <div className="flex items-center gap-2 mb-8 text-sm text-(--ink-2)">
          <Calendar size={14} />
          <span>Обновлено: {new Date(collection.updatedAt).toLocaleDateString("ru-RU", {
            day: "numeric", month: "long", year: "numeric",
          })}</span>
        </div>

        {/* Content — only for literary collections */}
        {collection.type === "literary" && sanitizedContent && (
          <div className="prose prose-invert max-w-none">
            <div
              className="collection-content text-(--ink-1) text-base leading-relaxed"
              dangerouslySetInnerHTML={{ __html: sanitizedContent }}
            />
          </div>
        )}

        {/* Book View Modal */}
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
          initialPrompt={aiPrompt}
          context={{ pageType: "collection", slug: collection.slug }}
        />

        {/* Похожие подборки */}
        {relatedCollections.length > 0 && (
          <section className="mt-12">
            <div className="flex items-center justify-between gap-4 flex-wrap mb-6">
              <div>
                <h2 className="community-heading text-xl font-black leading-tight sm:text-2xl">
                  Похожие подборки
                </h2>
                <p className="text-(--ink-1) mt-1 text-sm">
                  Ещё подборки книг, которые могут вам понравиться
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
              {relatedCollections.map((related) => (
                <CollectionCard key={related.id} collection={related} />
              ))}
            </div>
          </section>
        )}

      </div>
    </>
  );
}

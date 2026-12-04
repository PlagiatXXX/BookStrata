// src/pages/BookPage/BookPage.tsx
// Оркестратор страницы книги /books/:slug:
// единая загрузка данных, SEO/JSON-LD, A/B-тест (Nocturne Editorial vs Pulp-Comic)
// и симметричный замер активного времени пребывания (Active Dwell Time).
import { useEffect, useRef, useState } from "react";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import { SEOHead } from "@/components/SEO/SEOHead";
import { Spinner } from "@/components/Spinner";
import NotFoundPage from "@/pages/NotFoundPage/NotFoundPage";
import { sileo } from "sileo";
import { useAuth } from "@/hooks/useAuthContext";
import { BookIntentSurvey } from "@/components/BookIntentSurvey/BookIntentSurvey";
import { useAddBookToTierList, useBook, useMyTierLists } from "@/hooks/useBook";
import { useBookshelf } from "@/hooks/useBookshelf";
import { createTierList } from "@/lib/tierListApi";
import { getSessionContext } from "@/lib/analyticsIdentity";
import {
  classifyIntentSurveySource,
  isIntentSurveyEligible,
} from "@/lib/bookIntentSurvey";
import { pushDataLayerEvent } from "@/lib/gtm";
import { GENRE_CATEGORIES, parseBookGenre } from "@/data/genre-taxonomy";
import { buildBookJsonLd, buildDescriptionSnippet } from "./seo";
import { useBookPageVariant } from "./ab/useBookPageVariant";
import { useBookPageDwellTime } from "./ab/useBookPageDwellTime";
import { BookPageClassic } from "./BookPageClassic";
import { BookPageComic } from "./comic/BookPageComic";
import type { BookPageViewProps } from "./BookPageTypes";

const SITE_URL = import.meta.env.VITE_SITE_URL || "https://bookstrata.ru";

export default function BookPage() {
  const { slug } = useParams<{ slug: string }>();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [surveySession] = useState(getSessionContext);
  const { data, isLoading, isError, refetch } = useBook(slug);
  const addToTierList = useAddBookToTierList(slug);
  const { shelf, toggleStatus } = useBookshelf();

  const { variant, isOverride } = useBookPageVariant();
  const surveySource = surveySession.internalNavigation
    ? "excluded"
    : classifyIntentSurveySource(surveySession.referrer);
  const canShowIntentSurvey =
    typeof window !== "undefined" &&
    !window.__PRERENDER__ &&
    isIntentSurveyEligible({
      pathname,
      landingPath: surveySession.landingPath,
      sourceGroup: surveySource,
      isAuthenticated: Boolean(user),
      isLoading: isAuthLoading,
      userAgent: typeof navigator === "undefined" ? "" : navigator.userAgent,
      webdriver:
        typeof navigator !== "undefined" && Boolean(navigator.webdriver),
    });

  useBookPageDwellTime({
    slug: data?.book.slug || slug,
    variant,
    isOverride,
    enabled: Boolean(data && !isLoading && !isError),
  });

  const [tierDropdownOpen, setTierDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();

  // Создание нового тир-листа прямо из выпадашки «В тир-лист»
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newListTitle, setNewListTitle] = useState("");
  const [creatingList, setCreatingList] = useState(false);
  const [createListError, setCreateListError] = useState<string | null>(null);

  // Список листов пользователя для кнопки «В тир-лист» (грузится при открытии)
  const myTierListsQuery = useMyTierLists(tierDropdownOpen && Boolean(user));
  const myTierLists = myTierListsQuery.data ?? null;

  // Закрытие выпадашки по клику вне
  useEffect(() => {
    if (!tierDropdownOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (!dropdownRef.current?.contains(e.target as Node)) {
        setTierDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [tierDropdownOpen]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#101418]">
        <Spinner size="lg" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[#101418] text-white">
        <p className="text-white/70">Не удалось загрузить страницу книги</p>
        <button
          type="button"
          onClick={() => refetch()}
          className="bg-(--bp-primary) text-(--bp-on-primary) px-5 py-2.5 rounded-lg"
        >
          Попробовать снова
        </button>
      </div>
    );
  }

  // draft / не существует → 404
  if (!data) {
    return <NotFoundPage />;
  }

  const {
    book,
    series,
    tierLists,
    similarBooks,
    comments,
    characters = [],
  } = data;

  // Переход с тир-листа (?from=) — в крошках показываем «Тир-лист → Книга»
  const fromTierListId = searchParams.get("from");
  const fromTierList = fromTierListId
    ? tierLists.find(
        (t) => t.id === fromTierListId || t.slug === fromTierListId,
      )
    : undefined;

  const [firstGenreId] = parseBookGenre(book.genre);
  const genreCategory = firstGenreId
    ? GENRE_CATEGORIES.find((c) => c.id === firstGenreId)
    : undefined;
  const genreHref = genreCategory
    ? `/topics/${genreCategory.id}`
    : book.genre
      ? "/rankings"
      : null;

  const canonicalSlug = book.slug || slug || "";

  const breadcrumbs = fromTierList
    ? [
        { name: "Главная", url: "/" },
        { name: fromTierList.title, url: `/tier-lists/${fromTierList.id}` },
        { name: book.title, url: `/books/${canonicalSlug}` },
      ]
    : [
        { name: "Главная", url: "/" },
        { name: "Рейтинги", url: "/rankings" },
        ...(genreCategory
          ? [{ name: genreCategory.label, url: `/topics/${genreCategory.id}` }]
          : book.genre
            ? [{ name: book.genre, url: "/rankings" }]
            : []),
        { name: book.title, url: `/books/${canonicalSlug}` },
      ];

  const bookJsonLd = buildBookJsonLd({
    ...book,
    url: `${SITE_URL}/books/${canonicalSlug}`,
    comments: comments.items,
    characters,
    series,
    seriesOrder: book.seriesOrder,
  });

  const isWantToRead = Boolean(book && shelf[book.id] === "want_to_read");
  const isRead = Boolean(book && shelf[book.id] === "read");

  const handleMarkRead = () => {
    const isAlreadyRead = shelf[book.id] === "read";
    toggleStatus(String(book.id), "read", {
      title: book.title,
      author: book.author ?? undefined,
      coverImageUrl: book.coverImageUrl || undefined,
      genre: book.genre ?? undefined,
      description: book.description ?? undefined,
      slug: book.slug ?? undefined,
    });
    if (!isAlreadyRead) {
      const toastId = sileo.action({
        title: "Отмечено: «Прочитал»",
        description: `«${book.title}» добавлена на полку.`,
        duration: 8000,
        button: {
          title: "Открыть полку",
          onClick: () => {
            sileo.dismiss(toastId);
            pushDataLayerEvent("open_shelf_from_toast");
            navigate("/shelf");
          },
        },
      });
    } else {
      sileo.success({
        title: "Отметка снята",
        description: `«${book.title}» убрана из прочитанного`,
        duration: 3000,
      });
    }
  };

  const handleWantToRead = () => {
    const isAlreadyWantToRead = shelf[book.id] === "want_to_read";
    toggleStatus(String(book.id), "want_to_read", {
      title: book.title,
      author: book.author ?? undefined,
      coverImageUrl: book.coverImageUrl || undefined,
      genre: book.genre ?? undefined,
      description: book.description ?? undefined,
      slug: book.slug ?? undefined,
    });
    if (!isAlreadyWantToRead) {
      const toastId = sileo.action({
        title: "«Хочу прочитать»",
        description: `«${book.title}» добавлена на полку.`,
        duration: 8000,
        button: {
          title: "Открыть полку",
          onClick: () => {
            sileo.dismiss(toastId);
            pushDataLayerEvent("open_shelf_from_toast");
            navigate("/shelf");
          },
        },
      });
    } else {
      sileo.success({
        title: "Книга убрана с полки",
        description: `«${book.title}» больше не в планах`,
        duration: 3000,
      });
    }
  };

  const handleOpenTierListDropdown = () => {
    if (!user) {
      navigate(
        `/auth?mode=register&redirect=${encodeURIComponent(`/books/${slug}`)}`,
      );
      return;
    }
    setTierDropdownOpen((v) => !v);
  };

  const handleAddToTierList = (tierListId: string) => {
    setTierDropdownOpen(false);
    addToTierList.mutate(tierListId);
  };

  const handleCreateAndAdd = async () => {
    const title = newListTitle.trim();
    if (!title || creatingList) return;
    setCreatingList(true);
    setCreateListError(null);
    try {
      const created = await createTierList(title);
      setTierDropdownOpen(false);
      setShowCreateForm(false);
      setNewListTitle("");
      void queryClient.invalidateQueries({ queryKey: ["myTierLists"] });
      addToTierList.mutate(created.id);
    } catch (error) {
      setCreateListError(
        error instanceof Error ? error.message : "Не удалось создать тир-лист",
      );
    } finally {
      setCreatingList(false);
    }
  };

  const viewProps: BookPageViewProps = {
    slug: slug || canonicalSlug,
    canonicalSlug,
    data,
    breadcrumbs,
    genreHref,
    isWantToRead,
    isRead,
    isAuthenticated: Boolean(user),
    onBack: () => (window.history.length > 1 ? navigate(-1) : navigate("/")),
    onWantToRead: handleWantToRead,
    onMarkRead: handleMarkRead,
    onOpenTierListDropdown: handleOpenTierListDropdown,
    tierDropdownOpen,
    dropdownRef,
    myTierLists,
    myTierListsLoading: myTierListsQuery.isLoading,
    onAddToTierList: handleAddToTierList,
    showCreateForm,
    setShowCreateForm,
    newListTitle,
    setNewListTitle,
    creatingList,
    createListError,
    setCreateListError,
    onCreateAndAdd: handleCreateAndAdd,
  };

  return (
    <>
      <SEOHead
        title={`${book.title}${book.author ? ` — ${book.author}` : ""}`}
        description={buildDescriptionSnippet({
          title: book.title,
          author: book.author,
          description: book.description,
          shortHook: book.readingGuide?.short_hook,
          rating: book.rating,
          hasReadingGuide: Boolean(book.readingGuide),
          hasSimilarBooks: similarBooks.length > 0,
          tierListsCount: tierLists.length,
          commentsCount: comments.total,
        })}
        image={
          book.ogImageUrl ||
          (book.coverImageUrl &&
          !book.coverImageUrl.includes("encrypted-tbn0.gstatic.com")
            ? book.coverImageUrl
            : undefined)
        }
        preloadImage={
          book.coverImageUrl &&
          !book.coverImageUrl.includes("encrypted-tbn0.gstatic.com")
            ? book.coverImageUrl
            : undefined
        }
        url={`/books/${canonicalSlug}`}
        type="article"
        hideSiteName
        breadcrumbs={breadcrumbs.map((b) => ({ name: b.name, url: b.url }))}
      />
      <Helmet>
        <script type="application/ld+json">{JSON.stringify(bookJsonLd)}</script>
      </Helmet>

      {canShowIntentSurvey && surveySource !== "excluded" && (
        <BookIntentSurvey
          bookTitle={book.title}
          sourceGroup={surveySource}
          onCreateTierList={handleOpenTierListDropdown}
        />
      )}

      {variant === "B" ? (
        <BookPageComic {...viewProps} />
      ) : (
        <BookPageClassic {...viewProps} />
      )}
    </>
  );
}

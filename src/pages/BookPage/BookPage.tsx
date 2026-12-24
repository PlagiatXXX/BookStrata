// src/pages/BookPage/BookPage.tsx
// Оркестратор страницы книги /books/:slug:
// единая загрузка данных, SEO/JSON-LD, A/B-тест (Nocturne Editorial vs Pulp-Comic)
// и симметричный замер активного времени пребывания (Active Dwell Time).
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import { SEOHead } from "@/components/SEO/SEOHead";
import { Spinner } from "@/components/Spinner";
import NotFoundPage from "@/pages/NotFoundPage/NotFoundPage";
import { sileo } from "sileo";
import { useAuth } from "@/hooks/useAuthContext";
import { IntentSurveyCard } from "@/components/BookIntentSurvey/IntentSurveyCard";
import { PromptInlineSlot } from "@/prompts/PromptInlineSlot";
import { useAddBookToTierList, useBook } from "@/hooks/useBook";
import type { ShelfStatus } from "@/lib/shelfApi";
import { createTierList } from "@/lib/tierListApi";
import { GENRE_CATEGORIES, parseBookGenre } from "@/data/genre-taxonomy";
import { CATEGORY_IDS } from "@/data/categories";
import { buildBookJsonLd, buildDescriptionSnippet } from "./seo";
import { useBookPageVariant } from "./ab/useBookPageVariant";
import { useBookPageDwellTime } from "./ab/useBookPageDwellTime";
import { BookPageClassic } from "./BookPageClassic";
import { BookPageComic } from "./comic/BookPageComic";
import type { BookPageViewProps } from "./BookPageTypes";

const SITE_URL = import.meta.env.VITE_SITE_URL || "https://bookstrata.ru";

export default function BookPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useBook(slug);
  const addToTierList = useAddBookToTierList(slug);

  const { variant, isOverride } = useBookPageVariant();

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
      <div
        className="min-h-screen flex items-center justify-center bg-[#101418]"
        data-loading
      >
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

  // Свои тир-листы приходят вместе со страницей книги (GET /api/books/:slug):
  // отдельный запрос «мои тир-листы» больше не нужен, а меню сразу знает,
  // где книга уже лежит и в каком ряду (§3.1).
  const myTierListMemberships = data.myTierListMemberships ?? [];
  const myTierLists = myTierListMemberships.map((membership) => ({
    id: membership.tierListId,
    title: membership.title,
  }));

  // Переход с тир-листа (?from=) — в крошках показываем «Тир-лист → Книга»
  const fromTierListId = searchParams.get("from");
  const fromTierList = fromTierListId
    ? tierLists.find(
        (t) => t.id === fromTierListId || t.slug === fromTierListId,
      )
    : undefined;

  const [firstGenreId] = parseBookGenre(book.genre);
  // Хаб /topics/:id существует только для категорий из category-ids.json.
  // Жанры таксономии вне списка (romantasy, psychology, philosophy, …)
  // не линковать на /topics/* — там честный 404; ведём на /rankings.
  const genreCategory =
    firstGenreId && CATEGORY_IDS.includes(firstGenreId)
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

  const shelfBookData = {
    title: book.title,
    author: book.author ?? undefined,
    coverImageUrl: book.coverImageUrl || undefined,
    genre: book.genre ?? undefined,
    description: book.description ?? undefined,
    slug: book.slug ?? undefined,
    pageCount: book.pageCount ?? undefined,
  };

  const handleShelfStatusChange = (status: ShelfStatus | null) => {
    // Добавление подсвечивает кнопку «Полка» в шапке — без тоста.
    // Снятие отметки по-прежнему подтверждаем тостом:
    if (!status) {
      sileo.success({
        title: "Отметка снята",
        description: `«${book.title}» убрана с полки`,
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
      void queryClient.invalidateQueries({ queryKey: ["userTierLists"] });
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
    isAuthenticated: Boolean(user),
    onBack: () => (window.history.length > 1 ? navigate(-1) : navigate("/")),
    shelfBookId: String(book.id),
    shelfBookData,
    onShelfStatusChange: handleShelfStatusChange,
    onOpenTierListDropdown: handleOpenTierListDropdown,
    tierDropdownOpen,
    dropdownRef,
    myTierLists,
    myTierListMemberships,
    myTierListsLoading: false,
    onAddToTierList: handleAddToTierList,
    onOpenTierList: (tierListId: string) =>
      navigate(`/tier-lists/${tierListId}`),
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

      <PromptInlineSlot id="intent_survey">
        <IntentSurveyCard
          key={book.id}
          bookId={String(book.id)}
          bookData={shelfBookData}
          onCreateTierList={handleOpenTierListDropdown}
        />
      </PromptInlineSlot>

      {variant === "B" ? (
        <BookPageComic {...viewProps} />
      ) : (
        <BookPageClassic {...viewProps} />
      )}
    </>
  );
}

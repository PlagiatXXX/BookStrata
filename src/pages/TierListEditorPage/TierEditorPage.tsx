import "./ExportThemes.css";
import { useRef, useEffect, useState, useCallback, useMemo } from "react";
import { useLocation, useParams, useSearchParams, useNavigate } from "react-router-dom";

import { sileo } from "sileo";
import type { DragEndEvent } from "@dnd-kit/core";
import { useTierList } from "@/hooks/useTierList";
import type { Action } from "@/hooks/useTierList";
import { useAuth } from "@/hooks/useAuthContext";
import { reachYmGoal } from '@/lib/ym';
import { YM_GOALS } from '@/lib/ym-goals';
import { createLogger } from "@/lib/logger";
import { resolveDisplayTheme } from "@/lib/tierListApi";
import { EditorModals } from "./components/EditorModals";
import { SaveConflictDialog } from './components/SaveConflictDialog';
import { EditorLayout } from "./components/EditorLayout";
import { EditorMainContent } from "./components/EditorMainContent";
import { AdminBookCovers } from "./components/AdminBookCovers";
import { EditorScreens } from "./components/EditorScreens";
import { StreamModeExitButton } from "./components/StreamModeExitButton";
import { TierListTextBreakdown } from "./components/TierListTextBreakdown";
import { useTierEditorActions } from "./hooks/useTierEditorActions";
import { useTierEditorState } from "./hooks/useTierEditorState";
import { buildTierListJsonLd } from "./buildTierListJsonLd";
import { processBookFiles as processBookFilesUtil } from "./processBookFiles";
import { yieldToBrowser } from "@/utils/yieldToBrowser";
import { useUndoDeleteBook } from "./hooks/useUndoDeleteBook";
import { useTierEditorQueries } from "./hooks/useTierEditorQueries";
import { useTierEditorDrag } from "./hooks/useTierEditorDrag";
import { LandedBookContext } from "@/components/SortableBookCover/LandedBookContext";
import { destroyBookSlam } from "@/utils/bookSlam";
import { useTierEditorBlocker } from "./hooks/useTierEditorBlocker";
import { useTierEditorSave } from "./hooks/useTierEditorSave";
import { getDemoInitialData, getYearReviewData, resolveDemoInitialData } from "./_initialData";
import { GuestStartModal, type GuestStart } from './components/GuestStartModal';
import {
  buildTierListSeoDescription,
  buildTierListSeoTitle,
  isMeaningfulBookForSeo,
  sanitizePublicAuthorName,
  shouldNoindexTierList,
} from "./seo";
import { getBookViewAction } from "./bookClick";
import { pushDataLayerEvent } from "@/lib/gtm";
import { useBookshelf } from "@/hooks/useBookshelf";
import { fetchShelfBooks } from "@/lib/shelfApi";
import { linkSiteBooksToTierList } from "@/lib/bookSearchApi";
import { TasteMatchBanner } from "@/components/TasteMatchBanner/TasteMatchBanner";
import { SimilarTierListsCarousel } from "@/components/SimilarTierLists/SimilarTierListsCarousel";
import { AiLibrarianModal } from "@/components/AiLibrarian/AiLibrarianModal";
import { AiLibrarianWidget } from "@/components/AiLibrarian/AiLibrarianWidget";
import { AiRecommendationPrompt } from "@/components/AiLibrarian/AiRecommendationPrompt";
import { Helmet } from "react-helmet-async";
import { SEOHead } from "@/components/SEO/SEOHead";

import { useDemoStorage, DEMO_DEFAULT_THEME } from "./hooks/useDemoStorage";
import { useDemoOnboarding } from "./hooks/useDemoOnboarding";
import { AuthOnSaveModal } from "./components/AuthOnSaveModal";
import type { BookAuthAction } from '@/components/BookSearchModal/BookSearchModal';
import { ShareSuccessModal } from "./components/ShareSuccessModal";
import { TierListRoastModal } from "./components/TierListRoastModal";
import { findBookElement, triggerDustDisintegrate } from "@/components/DustDelete";
import { DemoOnboarding } from "./components/DemoOnboarding";
import { apiTrackEvent } from "@/lib/analyticsApi";
import { UNRANKED_AREA_ID } from "@/constants/dnd";
import { getBookMoveAnalyticsEvent } from "@/utils/dragDrop";
import "./TierEditorPage.css";
import type { Book, Tier, TierListData } from "@/types";

const isUuid = (value: string) =>
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(
    value,
  );

// Логгер для страницы редактора
const logger = createLogger("TierEditorPage", { color: "green" });

// Внутренний компонент с ключом для автоматического сброса состояния
const TierListEditorContent = ({ yearReview }: { yearReview: boolean }) => {
  const { id: tierListId = "" } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { state } = useLocation();
  const fromBattle = searchParams.get("context") === "battle";
  const forkSlug = searchParams.get("fork");
  const templateId = searchParams.get("template");
  const celebrityForkSlug = searchParams.get("celebrityFork");
  const forkReadIds = useMemo(() => {
    const raw = searchParams.get("readIds");
    return raw ? raw.split(",").filter(Boolean) : null;
  }, [searchParams]);
  // Гость пришёл из полки: /tier-lists/new?from=shelf&section=want&title=...
  const fromShelf = searchParams.get("from") === "shelf";
  const shelfSection = searchParams.get("section");
  const shelfTitle = searchParams.get("title");
  const navigate = useNavigate();

  // Получаем все состояния из хука
  const {
    // Состояния для отслеживания несохраненных изменений
    hasUnsavedChanges,
    setHasUnsavedChanges,
    deletedTierIds,
    setDeletedTierIds,

    // Состояния модальных окон
    showUnsavedModal,
    setShowUnsavedModal,
    showDeleteRatingModal,
    setShowDeleteRatingModal,
    ignoreUnsavedBlocker,
    setIgnoreUnsavedBlocker,
    isSearchModalOpen,
    setIsSearchModalOpen,

    isSavingBeforeLeave,
    setIsSavingBeforeLeave,
    isExportModalOpen,
    setIsExportModalOpen,

    // D&D состояния
    activeItem,
    setActiveItem,
    tierToDelete,
    setTierToDelete,
    bookToDelete,
    setBookToDelete,
    activeTierId,
    setActiveTierId,
    isClearAllModalOpen,
    setIsClearAllModalOpen,
    bookToEdit,
    setBookToEdit,
    bookToView,
    setBookToView,

    // Режим стрим
    isStreamMode,
    setIsStreamMode,
  } = useTierEditorState(tierListId);

  // Ревизия пользовательских правок: успешный ответ старого save-запроса
  // не должен сбрасывать dirty-флаг более новых изменений.
  const unsavedChangeRevisionRef = useRef(0);
  const setTrackedHasUnsavedChanges = useCallback((value: boolean) => {
    if (value) unsavedChangeRevisionRef.current += 1;
    setHasUnsavedChanges(value);
  }, [setHasUnsavedChanges]);
  const getUnsavedChangeRevision = useCallback(
    () => unsavedChangeRevisionRef.current,
    [],
  );

  // Получаем данные и настройки пользователя
  const { user: authUser, isAuthenticated, isLoading: isAuthLoading } = useAuth();

  // Реальный ID тир-листа после его создания на сервере (когда tierListId="new").
  // Нужен, чтобы React Query мог загрузить apiData после первого сохранения.
  const [createdTierListId, setCreatedTierListId] = useState<string | null>(
    null,
  );
  const effectiveTierListId = createdTierListId || tierListId;

  // Получаем данные через React Query
  const {
    isLoading,
    isError,
    error,
    apiData,
    likesData,
    isPublic,
    initialDataForHook,
  } = useTierEditorQueries(
    tierListId,
    forkSlug,
    forkReadIds,
    templateId,
    celebrityForkSlug,
    createdTierListId,
    { isAuthLoading, isAuthenticated },
  );

  // ========== ДЕМО-РЕЖИМ (часть 1: инициализация) ==========
  const isDemo = tierListId === "new" && !isAuthenticated;
  const { loadDemo, saveDemo, clearDemo, getDemoTheme, saveDemoTheme } = useDemoStorage(yearReview);

  // Переопределения от пользователя (null = не менял, берём из apiData)
  const [userCoverOverride, setUserCoverOverride] = useState<string | null>(
    null,
  );
  const [userThemeOverride, setUserThemeOverride] = useState<string | null>(() => {
    // В демо-режиме (или при создании нового списка без авторизации):
    // восстанавливаем тему из localStorage или используем "autumn-rain" по умолчанию
    if (yearReview || (tierListId === "new" && !isAuthenticated)) {
      return getDemoTheme();
    }
    return null;
  });
  const [tierListDescription, setTierListDescription] = useState<string>("");

  const handleThemeChanged = useCallback((newTheme: string) => {
    setUserThemeOverride(newTheme);
    if (isDemo || tierListId === "new") {
      saveDemoTheme(newTheme);
    }
  }, [isDemo, tierListId, saveDemoTheme]);

  // Синхронизация описания с apiData
  useEffect(() => {
    if (apiData?.description !== undefined) {
      setTierListDescription(apiData.description || "");
    }
  }, [apiData?.description]);

  const displayCoverImageUrl =
    userCoverOverride !== null
      ? userCoverOverride
      : (apiData?.coverImageUrl ?? null);
  const displayTheme =
    userThemeOverride !== null
      ? userThemeOverride
      : (apiData?.theme ?? (isDemo ? DEMO_DEFAULT_THEME : "default"));

  // Старые темы из БД (midnight, frost и т.д.) приводятся к "default";
  // все сезонные темы (включая autumn-leaves и winter-newyear) открыты всем.
  const normalizedDisplayTheme =
    displayTheme !== null ? resolveDisplayTheme(displayTheme) : "default";

  const [isAiLibrarianOpen, setAiLibrarianOpen] = useState(false);

  const handleAiLibrarianOpen = useCallback(() => setAiLibrarianOpen(true), []);
  const handleAiLibrarianClose = useCallback(
    () => setAiLibrarianOpen(false),
    [],
  );

  // Заменяем UUID на slug в URL после загрузки данных
  useEffect(() => {
    if (apiData?.slug && isUuid(tierListId)) {
      window.history.replaceState(null, "", `/tier-lists/${apiData.slug}`);
    }
  }, [apiData?.slug, tierListId]);

  // Извлекаем ID владельца и текущего пользователя
  const ownerUserId = apiData?.user?.id;
  const currentUserId = authUser?.userId;
  const isOwner = currentUserId === ownerUserId;

  // Режим просмотра (если не владелец). Чужой приватный список видит
  // только staff (admin/moderator) — для него тоже read-only.
  // У локального черновика ещё нет владельца в API, даже после регистрации.
  const isReadOnly = effectiveTierListId !== "new" && !isOwner && (isPublic || !!apiData);
  const adminCoverList = isReadOnly && !isStreamMode && authUser?.role === 'admin' && apiData?.user
    ? apiData : undefined;

  // ========== ДЕМО-РЕЖИМ (часть 1: книги гостевой полки) ==========

  // Книги гостевой полки — для предзаполнения при ?from=shelf.
  // Гостевая полка живёт в localStorage (shelf + guestBookMeta).
  const { shelf: guestShelf, guestBookMeta, totalCount: shelfTotalCount } = useBookshelf();
  const shelfBooks = useMemo<Book[]>(() => {
    if (!fromShelf || !isDemo) return [];
    const books: Book[] = [];
    for (const [bookKey, status] of Object.entries(guestShelf)) {
      if (shelfSection === "read" && status !== "read") continue;
      if (shelfSection === "want" && status !== "want_to_read") continue;
      if (shelfSection === "reading" && status !== "reading") continue;
      const meta = guestBookMeta[bookKey];
      if (!meta?.title) continue; // без данных книги карточку не собрать
      books.push({
        id: bookKey,
        title: meta.title,
        author: meta.author ?? "",
        coverImageUrl: meta.coverImageUrl ?? "",
        genre: meta.genre ?? "",
        description: meta.description ?? "",
        slug: meta.slug ?? null,
        pageCount: meta.pageCount ?? null,
      });
    }
    return books;
  }, [fromShelf, isDemo, shelfSection, guestShelf, guestBookMeta]);

  // Если есть сохранённый черновик в localStorage — используем его (для демо и после регистрации).
  // При открытии по ссылке с шаблоном (?template=N) черновик игнорируем — показываем шаблон.
  const [demoInitialData] = useState<TierListData | null>(() => {
    if (tierListId === "new" && !templateId && !forkSlug)
      return loadDemo() ?? null;
    return null;
  });

  const [guestStart, setGuestStart] = useState<GuestStart | null>(null);
  const needsStart = isDemo && !yearReview && !guestStart && !demoInitialData && !fromShelf &&
    !templateId && !forkSlug && !celebrityForkSlug && !fromBattle;
  const [initialSearchTab, setInitialSearchTab] = useState<'search' | 'livelib'>('search');
  const [yearData] = useState(() => yearReview ? demoInitialData ?? getYearReviewData() : null);
  const effectiveInitialData = yearData ?? resolveDemoInitialData({
    tierListId,
    isAuthenticated,
    templateId,
    forkSlug,
    fromShelf,
    shelfTitle,
    demoDraft: demoInitialData,
    shelfBooks,
    fallback: initialDataForHook,
  });

  // Аналитика воронки: вход в редактор из полки (один раз на монтирование)
  const shelfEntryTrackedRef = useRef(false);
  useEffect(() => {
    if (shelfEntryTrackedRef.current) return;
    if (fromShelf && isDemo && shelfBooks.length > 0) {
      shelfEntryTrackedRef.current = true;
      pushDataLayerEvent("editor_opened_from_shelf", {
        books_count: shelfBooks.length,
        section: shelfSection,
      });
    }
  }, [fromShelf, isDemo, shelfBooks, shelfSection]);

  // Состояние для модалки регистрации (используется в части 2)
  const [authRequest, setAuthRequest] = useState<
    | { intent: 'save' } | { intent: 'share' }
    | BookAuthAction
    | null
  >(null);
  const [resumeAction, setResumeAction] = useState<BookAuthAction>();
  const [continuedDraft, setContinuedDraft] = useState(false);
  const isLocalDraft = continuedDraft && effectiveTierListId === 'new';
  const [demoTitle, setDemoTitle] = useState(
    effectiveInitialData.title || "Новый тир-лист",
  );

  // ========== ОНБОРДИНГ ДЕМО-РЕЖИМА ==========
  // Показывается один раз на браузер (флаг в localStorage), а не при каждом заходе в демо-режим
  const {
    step: onboardingStep,
    next: handleOnboardingNext,
    skip: handleOnboardingSkip,
  } = useDemoOnboarding(isDemo && guestStart === 'example');
  // ========== КОНЕЦ ОНБОРДИНГА ==========

  // ========== КОНЕЦ ДЕМО-РЕЖИМ (часть 1) ==========

  // Получаем функции из хука useTierList
  const {
    listData: editorData,
    dispatch,
    handleDragEnd,
    deleteBook,
    restoreBook,
    addRow,
    updateTierSettings,
    renameTier,
    clearRows,
    removeTier,
    updateBook,
    moveBookToContainer,
  } = useTierList(effectiveInitialData, !hasUnsavedChanges);
  // Редактор инициализирует черновик один раз. Администратору нужны актуальные данные после замены или конфликта.
  const listData = adminCoverList ? initialDataForHook : editorData;

  const chooseStart = (choice: GuestStart) => {
    setGuestStart(choice);
    if (choice === 'example') {
      dispatch({ type: 'SET_STATE', payload: getDemoInitialData('new', 'Новый тир-лист') });
    } else if (choice === 'search' || choice === 'livelib') {
      setInitialSearchTab(choice);
      setIsSearchModalOpen(true);
    }
  };
  const personalBookCount = Object.keys(listData.books).filter(id => !id.startsWith('demo-')).length;

  const guestProgress = useRef<number | null>(null);
  useEffect(() => {
    if (!isDemo || isAuthLoading) return;
    const count = Object.keys(listData.books).filter(id => id.startsWith('local-catalog-')).length;
    const previous = guestProgress.current;
    if (previous === null) reachYmGoal(YM_GOALS.GUEST_EDITOR);
    else {
      if (previous < 1 && count >= 1) reachYmGoal(YM_GOALS.GUEST_FIRST_BOOK);
      if (previous < 5 && count >= 5) reachYmGoal(YM_GOALS.GUEST_FIVE_BOOKS);
    }
    guestProgress.current = Math.max(previous ?? 0, count);
  }, [isDemo, isAuthLoading, listData.books]);

  // ========== ДЕМО-РЕЖИМ (часть 2: автосохранение и сохранение на сервер) ==========
  const saveDemoRef = useRef(saveDemo);
  useEffect(() => {
    saveDemoRef.current = saveDemo;
  });

  // Тост о восстановлении черновика после регистрации
  useEffect(() => {
    if (tierListId === "new" && isAuthenticated && demoInitialData) {
      sileo.success({
        title: "Черновик восстановлен",
        description: "Вы можете продолжить редактирование и сохранить тир-лист",
        duration: 5000,
      });
    }
  }, [tierListId, isAuthenticated, demoInitialData]);

  // Автосохранение демо-черновика в localStorage (с debounce)
  useEffect(() => {
    if (needsStart || isAuthLoading || (!isDemo && !isLocalDraft)) return;
    const timer = setTimeout(() => {
      saveDemoRef.current(listData);
    }, 800);
    return () => clearTimeout(timer);
  }, [isDemo, isLocalDraft, listData, needsStart, isAuthLoading]);

  // ========== КОНЕЦ ДЕМО-РЕЖИМ (часть 2) ==========

  // Обложка первой книги для красивого превью при шеринге и Open Graph
  const firstBookCoverUrl = useMemo(() => {
    for (const tierId of listData.tierOrder) {
      const bookIds = listData.tiers[tierId]?.bookIds || [];
      for (const bookId of bookIds) {
        const book = listData.books[bookId];
        if (book?.coverImageUrl) return book.coverImageUrl;
      }
    }
    const unranked = listData.unrankedBookIds || [];
    for (const bookId of unranked) {
      const book = listData.books[bookId];
      if (book?.coverImageUrl) return book.coverImageUrl;
    }
    return null;
  }, [listData]);

  // ========== ОПТИМИЗИРОВАННОЕ АВТОСОХРАНЕНИЕ ==========
  const [showShareSuccessModal, setShowShareSuccessModal] = useState(false);
  const [firstCreatedSharePath, setFirstCreatedSharePath] = useState<string | null>(null);
  const [isRoastModalOpen, setIsRoastModalOpen] = useState(false);
  const [isImportingFromShelf, setIsImportingFromShelf] = useState(false);

  const orderedTiers = useMemo(() => {
    return (listData.tierOrder || []).map((id) => listData.tiers[id]).filter(Boolean);
  }, [listData.tierOrder, listData.tiers]);

  const totalPlacedBooks = useMemo(() => {
    return Object.values(listData.tiers || {}).reduce(
      (acc: number, tier: Tier) => acc + (tier.bookIds?.length || 0),
      0,
    );
  }, [listData.tiers]);

  const handleRoastClick = useCallback(() => {
    if (isReadOnly) return;
    if (totalPlacedBooks < 4) {
      sileo.info({
        title: "Нужно больше книг",
        description: "Разложите хотя бы 4 книги по рядам, чтобы ИИ мог оценить расстановку",
      });
      return;
    }
    setIsRoastModalOpen(true);
  }, [isReadOnly, totalPlacedBooks]);

  const handleFirstSaveSuccess = useCallback((urlPath: string) => {
    setFirstCreatedSharePath(urlPath);
    setShowShareSuccessModal(true);
  }, []);

  const hasNonLayoutChangesRef = useRef(false);

  useEffect(() => {
    hasNonLayoutChangesRef.current = false;
  }, [listData.id]);

  const pendingGuestSave = useRef<'login' | 'register' | null>(null);
  const handleSaveSuccess = useCallback(() => {
    hasNonLayoutChangesRef.current = false;
    const mode = pendingGuestSave.current;
    if (!mode) return;
    pendingGuestSave.current = null;
    reachYmGoal(YM_GOALS.GUEST_SAVED);
    if (mode === 'register') reachYmGoal(YM_GOALS.GUEST_REGISTERED_SAVED);
  }, []);

  const handleNonLayoutChange = useCallback(() => {
    hasNonLayoutChangesRef.current = true;
  }, []);

  const { saveStatus, lastSaved, handleSave, hasChangesToSave, conflict, resolveConflict, autoSavePaused } = useTierEditorSave({
    tierListId,
    listData,
    dispatch: dispatch as React.Dispatch<Action>,
    isLoading,
    isReadOnly,
    setHasUnsavedChanges: setTrackedHasUnsavedChanges,
    getChangeRevision: getUnsavedChangeRevision,
    logger,
    theme: normalizedDisplayTheme,
    description: tierListDescription,
    onTierListCreated: setCreatedTierListId,
    onFirstSaveSuccess: handleFirstSaveSuccess,
    onSaveSuccess: handleSaveSuccess,
  });

  // Если все структурные изменения отменены (например, книгу перетянули и вернули назад)
  // и не было не-структурных правок (редактирование книги), сбрасываем hasUnsavedChanges.
  useEffect(() => {
    if (
      hasUnsavedChanges &&
      saveStatus !== "saving" &&
      !hasNonLayoutChangesRef.current &&
      !hasChangesToSave()
    ) {
      setHasUnsavedChanges(false);
    }
  }, [hasUnsavedChanges, saveStatus, hasChangesToSave, setHasUnsavedChanges]);

  // Ref на handleSave для использования после обновления состояния (регистрация)
  const handleSaveRef = useRef(handleSave);
  useEffect(() => {
    handleSaveRef.current = handleSave;
  }, [handleSave]);



  // При успешной регистрации:
  // 1. Применяем название, которое пользователь ввёл в модалке
  // 2. Закрываем модалку
  // 3. Автоматически сохраняем тир-лист на сервер
  const handleDemoAuthSuccess = async (mode: 'login' | 'register') => {
    if (!authRequest) return;
    pendingGuestSave.current = mode;
    if (mode === 'register') reachYmGoal(YM_GOALS.GUEST_REGISTER);
    setAuthRequest(null);
    if (authRequest.intent !== 'save' && authRequest.intent !== 'share') {
      // После регистрации/логина из демо-режима черновик сразу сохраняем на сервер,
      // чтобы он не остался только в localStorage (иначе теряется при смене браузера
      // или очистке данных). В годовом обзоре черновик на сервер не отправляем.
      let saved = false;
      if (!yearReview) {
        dispatch({ type: "SET_TITLE", payload: demoTitle });
        saved = await handleSaveRef.current(demoTitle);
      }
      if (saved) {
        clearDemo();
      } else {
        setContinuedDraft(true);
      }
      setResumeAction(authRequest);
      return;
    }
    // Шаг 1: применяем название к данным редактора
    dispatch({ type: "SET_TITLE", payload: demoTitle });

    // Сохраняем на сервер, передавая название напрямую (без setTimeout),
    // чтобы не зависеть от того, успел ли React обновить listData.title.
    const saved = await handleSaveRef.current(demoTitle);
    if (saved) clearDemo();
  };

  const openDemoAuthModal = useCallback((intent: 'save' | 'share') => {
    setDemoTitle(listData.title === "Новый тир-лист" ? "" : listData.title);
    setAuthRequest({ intent });
  }, [listData.title]);

  // Автосохранение по таймеру (каждые 30 сек) — не в демо-режиме
  useEffect(() => {
    if (isReadOnly || !tierListId || isDemo || isLocalDraft || autoSavePaused) return;

    const interval = setInterval(() => {
      if (hasUnsavedChanges && saveStatus !== "saving") {
        handleSave();
      }
    }, 30_000);

    return () => clearInterval(interval);
  }, [
    handleSave,
    autoSavePaused,
    isLocalDraft,
    isReadOnly,
    hasUnsavedChanges,
    saveStatus,
    tierListId,
    isDemo,
  ]);
  // ========== КОНЕЦ АВТОСОХРАНЕНИЯ ==========

  // Перехват сохранения: в демо-режиме открываем регистрацию, иначе стандартный save
  const handleSaveOrRegister = useCallback(async () => {
    if (isDemo) {
      reachYmGoal(YM_GOALS.GUEST_SAVE);
      openDemoAuthModal('save');
    } else {
      // При сохранении с "new" на сервер — чистим localStorage от демо-данных
      const saved = await handleSave();
      if (saved && tierListId === "new") {
        clearDemo();
      }
    }
  }, [isDemo, handleSave, tierListId, clearDemo, openDemoAuthModal]);

  // Keyboard shortcut for saving (Ctrl+S / Cmd+S)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();

        if (!isReadOnly && hasUnsavedChanges && saveStatus !== "saving") {
          handleSaveOrRegister();
        } else if (isReadOnly) {
          logger.info("Ctrl+S pressed in read-only mode, prevented default");
        } else if (saveStatus === "saving") {
          logger.info("Ctrl+S pressed while saving, prevented default");
        } else if (!hasUnsavedChanges) {
          logger.info(
            "Ctrl+S pressed with no unsaved changes, prevented default",
          );
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleSaveOrRegister, isReadOnly, hasUnsavedChanges, saveStatus]);

  // Получаем функции из хука действий
  const {
    togglePublic,
    isTogglingPublic,
    isUpdatingBook,
    handleSaveBook,
    handleDeleteBook,
    handleBookAdded,
    deleteRatingFromServer,
  } = useTierEditorActions({
    tierListId,
    dispatch: dispatch as React.Dispatch<Action>,
    updateBook,
    deletedTierIds,
    setHasUnsavedChanges: setTrackedHasUnsavedChanges,
    setDeletedTierIds,
    navigate,
    onRequireAuth: handleSaveOrRegister,
    onNonLayoutChange: handleNonLayoutChange,
  });

  const processBookFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;

      const result = await processBookFilesUtil(files, listData.books);

      if (result.error) {
        sileo.error({
          title: result.error.title,
          description: result.error.description,
        });
        return;
      }

      const { added, skipped } = result;

      if (added.length === 0) {
        if (files.length === 1) {
          sileo.info({
            title: "Книга уже добавлена",
            description: "Эта книга уже есть в тир-листе",
            duration: 2500,
          });
        } else {
          const d = files.length % 10;
          const dd = files.length % 100;
          const w =
            d === 1 && dd !== 11
              ? "книга"
              : d >= 2 && d <= 4 && (dd < 12 || dd > 14)
                ? "книги"
                : "книг";
          sileo.info({
            title: "Книги уже добавлены",
            description: `Все ${files.length} ${w} уже есть в тир-листе`,
            duration: 2500,
          });
        }
        return;
      }

      // Один dispatch на весь пакет — без N лишних ререндеров.
      // Отдаём управление браузеру, чтобы он успел отрисовать тост/спиннер
      // до тяжёлого ререндера списка книг (снижает INP).
      await yieldToBrowser();
      dispatch({
        type: "ADD_BOOKS",
        payload: { newBooks: added },
      });
      setTrackedHasUnsavedChanges(true);

      const n = added.length;
      const lastDigit = n % 10;
      const lastTwoDigits = n % 100;
      const prefix =
        lastDigit === 1 && lastTwoDigits !== 11
          ? "Загружена"
          : lastDigit >= 2 &&
              lastDigit <= 4 &&
              (lastTwoDigits < 12 || lastTwoDigits > 14)
            ? "Загружены"
            : "Загружено";
      const word =
        lastDigit === 1 && lastTwoDigits !== 11
          ? "книга"
          : lastDigit >= 2 &&
              lastDigit <= 4 &&
              (lastTwoDigits < 12 || lastTwoDigits > 14)
            ? "книги"
            : "книг";
      const title =
        skipped > 0
          ? `${prefix} ${n} ${word} (${skipped} ${skipped === 1 ? "уже была" : "уже были"})`
          : `${prefix} ${n} ${word}`;
      sileo.success({
        title,
        duration: 3000,
      });
    },
    [dispatch, setTrackedHasUnsavedChanges, listData.books],
  );

  const { deleteBookWithUnsaved, cancelPendingDeletes } = useUndoDeleteBook({
    listData,
    deleteBook,
    restoreBook,
    setHasUnsavedChanges: setTrackedHasUnsavedChanges,
    handleDeleteBook,
  });

  const handleUploadBooks = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;

      await processBookFiles(files);
    },
    [processBookFiles],
  );

  // Обработчики с установкой hasUnsavedChanges
  const handleDragEndWithUnsaved = async (event: DragEndEvent) => {
    const changed = handleDragEnd(event);
    if (changed) {
      // Сначала даём браузеру отрисовать новый порядок (dispatch уже прошёл
      // синхронно в handleDragEnd), затем — побочные эффекты и аналитика.
      await yieldToBrowser();
      setTrackedHasUnsavedChanges(true);
      // Контейнер назначения — тем же резолвером, что у перемещения:
      // бросок на пустую полку не имеет containerId в over.data
      const moveAnalytics = getBookMoveAnalyticsEvent(event, listData);
      if (moveAnalytics) {
        const activeData = event.active.data.current;
        const book =
          activeData?.book ||
          listData.books[String(event.active.id).replace("book-", "")];
        if (moveAnalytics.event === "book_unranked") {
          apiTrackEvent("book_unranked", {
            bookTitle: book?.title,
            tierListId: listData.id,
          });
        } else {
          const tier = listData.tiers[moveAnalytics.destContainer];
          apiTrackEvent("book_placed", {
            tierTitle: tier?.title,
            bookTitle: book?.title,
            tierListId: listData.id,
          });
        }
      }
    }
  };

  const addRowWithUnsaved = (title?: string) => {
    addRow(title);
    setTrackedHasUnsavedChanges(true);
    apiTrackEvent("tier_create", {
      tierTitle: title || "Новый тир",
      tierListId: listData.id,
    });
  };

  const updateTierSettingsWithUnsaved = (
    tierId: string,
    settings: Partial<Tier>,
  ) => {
    updateTierSettings(tierId, settings);
    setTrackedHasUnsavedChanges(true);
  };

  const renameTierWithUnsaved = (tierId: string, newTitle: string) => {
    renameTier(tierId, newTitle);
    setTrackedHasUnsavedChanges(true);
    apiTrackEvent("tier_rename", {
      tierTitle: newTitle,
      tierListId: listData.id,
    });
  };

  const removeTierWithUnsaved = (tierId: string) => {
    removeTier(tierId);
    setTrackedHasUnsavedChanges(true);
  };

  const handleConfirmClearAll = () => {
    clearRows();
    setTrackedHasUnsavedChanges(true);
    setIsClearAllModalOpen(false);
  };

  const handleConfirmDeleteRating = async () => {
    if (isDemo) {
      clearDemo();
      navigate("/");
      return;
    }
    await deleteRatingFromServer();
    setShowDeleteRatingModal(false);
  };

  const handleImportFromShelf = useCallback(async () => {
    if (isImportingFromShelf) return;
    setIsImportingFromShelf(true);
    try {
      if (isAuthenticated) {
        const entries = await fetchShelfBooks();
        const bookIds = entries.map(({ bookId }) => {
          const id = typeof bookId === "number" ? bookId : Number(bookId);
          if (!Number.isSafeInteger(id) || id <= 0) {
            throw new Error("На полке найден некорректный ID книги");
          }
          return id;
        });
        if (bookIds.length === 0) {
          sileo.info({ title: "На Полке пока нет книг" });
          return;
        }
        if (effectiveTierListId && effectiveTierListId !== "new") {
          const linked = await linkSiteBooksToTierList(effectiveTierListId, bookIds);
          handleBookAdded(linked);
        } else {
          handleBookAdded(
            entries.map((e) => ({
              id: e.bookId,
              title: e.book.title,
              author: e.book.author,
              coverImageUrl: e.book.coverImageUrl,
            })),
          );
        }
        sileo.success({ title: `Загружено с Полки: ${entries.length}` });
      } else {
        const localBooks = Object.keys(guestShelf)
          .map((bookKey) => {
            const meta = guestBookMeta[bookKey];
            if (!meta?.title) return null;
            return {
              id: bookKey,
              title: meta.title,
              author: meta.author ?? null,
              coverImageUrl: meta.coverImageUrl ?? "",
            };
          })
          .filter((b): b is NonNullable<typeof b> => Boolean(b));
        if (localBooks.length === 0) {
          sileo.info({ title: "На Полке пока нет книг" });
          return;
        }
        handleBookAdded(localBooks);
        sileo.success({ title: `Загружено с Полки: ${localBooks.length}` });
      }
    } catch (err) {
      logger.error(err instanceof Error ? err : new Error(String(err)), {
        action: "handleImportFromShelf",
      });
      sileo.error({ title: "Не удалось загрузить книги с Полки" });
    } finally {
      setIsImportingFromShelf(false);
    }
  }, [
    isImportingFromShelf,
    isAuthenticated,
    effectiveTierListId,
    handleBookAdded,
    guestShelf,
    guestBookMeta,
  ]);

  const handleMyRatingsClick = () => {
    navigate(isAuthenticated ? "/dashboard" : "/");
  };

  const handleViewBook = (book: Book) => {
    const target = getBookViewAction(book, effectiveTierListId, isReadOnly);
    if (target.type === "navigate") {
      navigate(target.path);
      return;
    }
    setBookToView(book);
  };

  // Логика блокировщика перехода (в демо-режиме не блокируем)
  const { handleConfirmLeave: handleConfirmLeaveBase, handleSaveBeforeLeave, handleCancelLeave } =
    useTierEditorBlocker({
      isReadOnly: isReadOnly || isDemo,
      ignoreUnsavedBlocker,
      hasUnsavedChanges,
      saveStatus,
      isUpdatingBook,
      setShowUnsavedModal,
      setIgnoreUnsavedBlocker,
      setDeletedTierIds,
      setIsSavingBeforeLeave,
      forceSave: handleSave,
      navigate,
      logger,
      sileo,
    });

  // Обёртка: при «Выйти без сохранения» очищаем pending deletes БЕЗ flush на сервер
  const handleConfirmLeave = useCallback(() => {
    cancelPendingDeletes();
    handleConfirmLeaveBase();
  }, [cancelPendingDeletes, handleConfirmLeaveBase]);

  // Получаем D&D логику из хука
  const {
    tierGridRef,
    landedBook,
    handleDragStart,
    handleDragOver,
    handleDragEndAndClear,
    onDownloadImage,
  } = useTierEditorDrag({
    listData,
    setActiveItem,
    handleDragEndWithUnsaved,
  });

  // При первом перетаскивании — завершаем онбординг (и помечаем просмотренным)
  const wrappedHandleDragStart = useCallback(
    (event: Parameters<typeof handleDragStart>[0]) => {
      handleDragStart(event);
      if (onboardingStep !== null) {
        handleOnboardingSkip();
      }
    },
    [handleDragStart, onboardingStep, handleOnboardingSkip],
  );

  // Canvas пыли bookSlam — синглтон на body; убираем при уходе из редактора
  useEffect(() => () => destroyBookSlam(), []);

  const bookToViewCurrentContainer = useMemo(() => {
    if (!bookToView) return null;
    if (listData.unrankedBookIds.includes(bookToView.id)) {
      return UNRANKED_AREA_ID;
    }
    for (const tierId of listData.tierOrder) {
      if (listData.tiers[tierId]?.bookIds.includes(bookToView.id)) {
        return tierId;
      }
    }
    return null;
  }, [bookToView, listData.unrankedBookIds, listData.tierOrder, listData.tiers]);

  const handleMoveBookToTier = useCallback(
    (bookId: string, destContainer: string) => {
      const changed = moveBookToContainer(bookId, destContainer);
      if (!changed) return;
      setTrackedHasUnsavedChanges(true);
      if (onboardingStep !== null) {
        handleOnboardingSkip();
      }
      const book = listData.books[bookId];
      if (destContainer === UNRANKED_AREA_ID) {
        apiTrackEvent("book_unranked", {
          bookTitle: book?.title,
          tierListId: listData.id,
        });
      } else {
        apiTrackEvent("book_placed", {
          tierTitle: listData.tiers[destContainer]?.title,
          bookTitle: book?.title,
          tierListId: listData.id,
        });
      }
    },
    [
      moveBookToContainer,
      setTrackedHasUnsavedChanges,
      onboardingStep,
      handleOnboardingSkip,
      listData.books,
      listData.id,
      listData.tiers,
    ],
  );

  const handleConfirmDelete = () => {
    if (tierToDelete) removeTierWithUnsaved(tierToDelete);
    setTierToDelete(null);
  };

  const handleConfirmDeleteBook = () => {
    if (bookToDelete) deleteBookWithUnsaved(bookToDelete);
    setBookToDelete(null);
  };

  const handleInstantDeleteBook = (bookId: string) => {
    const bookEl = findBookElement(bookId);
    if (bookEl) {
      triggerDustDisintegrate(bookEl, { id: `book:${bookId}`, stepPx: 2 });
    }
    deleteBookWithUnsaved(bookId);
  };

  // Пропсы для EditorHeader
  const headerProps: import("./components/EditorHeader").EditorHeaderProps = {
    title: listData.title,
    isDemo,
    onBackClick: handleMyRatingsClick,
    isPublic,
    ...(isReadOnly && {
      author: apiData?.user,
      likesCount: likesData?.likesCount || 0,
      initialLiked: likesData?.isLiked || false,
      tierListId,
      ownerUserId,
      currentUserId,
      isReadOnly: true,
      isPublic,
      hideFork: fromBattle,
      coverImageUrl: displayCoverImageUrl,
      booksCount: Object.keys(listData.books).length,
    }),
  };

  const pageUrl = apiData?.slug || effectiveTierListId;
  const shareUrl = `${import.meta.env.VITE_SITE_URL || "https://bookstrata.ru"}/tier-lists/${pageUrl}`;

  /* Модальные окна — рендерятся внутри main[data-theme] через EditorLayout,
     чтобы наследовать токены текущей темы */
  const modals = (
    <>
      {conflict && <SaveConflictDialog conflict={conflict} list={listData} onChoice={resolveConflict} />}
      {needsStart && !isAuthLoading && <GuestStartModal onChoose={chooseStart} />}
      {authRequest && <AuthOnSaveModal
        isOpen
        intent={authRequest.intent}
        onClose={() => setAuthRequest(null)}
        onSuccess={handleDemoAuthSuccess}
        initialTitle={demoTitle}
        onTitleChange={setDemoTitle}
      />}

      {/* Модалка шеринга при первом успешном сохранении тир-листа */}
      <ShareSuccessModal
        isOpen={showShareSuccessModal}
        onClose={() => setShowShareSuccessModal(false)}
        title={listData.title}
        coverImageUrl={displayCoverImageUrl || firstBookCoverUrl}
        booksCount={Object.keys(listData.books).length}
        onRoast={!isReadOnly ? handleRoastClick : undefined}
        shareUrl={
          firstCreatedSharePath
            ? `${import.meta.env.VITE_SITE_URL || "https://bookstrata.ru"}${firstCreatedSharePath}`
            : shareUrl
        }
      />

      {/* Модалка прожарки тир-листа */}
      <TierListRoastModal
        isOpen={isRoastModalOpen}
        onClose={() => setIsRoastModalOpen(false)}
        tierListTitle={listData.title}
        tierListDescription={tierListDescription}
        tiers={orderedTiers}
        books={listData.books}
        tierListId={effectiveTierListId}
      />

      {/* Модальные окна */}
      <EditorModals
        tierToDelete={tierToDelete}
        bookToDelete={bookToDelete}
        isClearAllModalOpen={isClearAllModalOpen}
        showUnsavedModal={showUnsavedModal}
        showDeleteRatingModal={showDeleteRatingModal}
        bookToEdit={bookToEdit}
        bookToView={bookToView}
        isSearchModalOpen={isSearchModalOpen}
        initialSearchTab={initialSearchTab}
        tierListId={effectiveTierListId}
        listData={listData}
        onCloseDeleteTier={() => setTierToDelete(null)}
        onCloseDeleteBook={() => setBookToDelete(null)}
        onCloseClearAll={() => setIsClearAllModalOpen(false)}
        onCloseUnsaved={handleCancelLeave}
        onCloseDeleteRating={() => setShowDeleteRatingModal(false)}
        onCloseEditBook={() => setBookToEdit(null)}
        onCloseViewBook={() => setBookToView(null)}
        onCloseSearch={() => {
          setInitialSearchTab('search');
          setResumeAction(undefined);
          setIsSearchModalOpen(false);
        }}
        onConfirmDeleteTier={handleConfirmDelete}
        onConfirmDeleteBook={handleConfirmDeleteBook}
        onConfirmClearAll={handleConfirmClearAll}
        onConfirmDeleteRating={handleConfirmDeleteRating}
        onConfirmLeave={handleConfirmLeave}
        onSaveAndLeave={handleSaveBeforeLeave}
        onSaveBook={handleSaveBook}
        onUploadBooks={handleUploadBooks}
        onBookAdded={handleBookAdded}
        isSavingBeforeLeave={isSavingBeforeLeave}
        isUpdatingBook={isUpdatingBook}
        isExportModalOpen={isExportModalOpen}
        onCloseExport={() => setIsExportModalOpen(false)}
        onConfirmExport={async (options) => {
          if (hasUnsavedChanges && !isDemo && !isLocalDraft) {
            try {
              await handleSave();
            } catch {
              // Ошибка сохранения — не блокируем экспорт
            }
          }
          await onDownloadImage(authUser?.username, options);
        }}
        username={authUser?.username || "user"}
        isReadOnly={isReadOnly}
        localMode={!createdTierListId && tierListId === "new"}
        isGuest={isDemo}
        tierListTheme={displayTheme}
        onRequireAuth={setAuthRequest}
        resumeAction={resumeAction}
        tiers={orderedTiers}
        bookToViewTierId={bookToViewCurrentContainer}
        onMoveBookToTier={handleMoveBookToTier}
        onEditBookFromView={(book) => setBookToEdit(book)}
        onDeleteBookFromView={handleInstantDeleteBook}
      />

      {/* Онбординг демо-режима — внутри main[data-theme], наследует токены темы */}
      {onboardingStep !== null && (
        <DemoOnboarding
          step={onboardingStep}
          onNext={handleOnboardingNext}
          onSkip={handleOnboardingSkip}
          tierNames={listData.tierOrder
            .map((id) => listData.tiers[id]?.title)
            .filter((t): t is string => !!t)}
        />
      )}
    </>
  );

  const jsonLd = isPublic && apiData ? buildTierListJsonLd(listData, apiData, pageUrl) : null;
  const placedBooksCount = listData.tierOrder.reduce((sum, id) => {
    const bookIds = listData.tiers[id]?.bookIds ?? [];
    const meaningfulCount = bookIds.filter((bookId) => {
      const book = listData.books[bookId];
      return Boolean(book && isMeaningfulBookForSeo(book));
    }).length;
    return sum + meaningfulCount;
  }, 0);
  const hasDescription = Boolean(apiData?.description?.trim());
  const hasThoughts = Object.values(listData.books).some((b) =>
    Boolean(b.thoughts?.trim()),
  );
  const safeAuthorUsername =
    sanitizePublicAuthorName(apiData?.user?.username) ?? undefined;

  return (
    <>
      {/* Не рендерим SEOHead пока грузятся данные — чтобы избежать пустых мета-тегов */}
      {isLoading && !apiData ? null : (
        <SEOHead
          title={buildTierListSeoTitle(
            apiData?.title,
            apiData?.user?.username,
            Object.keys(listData.books).length,
          )}
          description={
            apiData?.description ||
            buildTierListSeoDescription(
              apiData?.title,
              apiData?.user?.username,
              Object.keys(listData.books).length,
              (() => {
                const firstTierId = listData.tierOrder[0];
                const firstTier = firstTierId ? listData.tiers[firstTierId] : undefined;
                const ids =
                  firstTier?.bookIds?.length
                    ? firstTier.bookIds
                    : Object.keys(listData.books);
                return ids
                  .map((id) => listData.books[id])
                  .filter(
                    (b): b is Book =>
                      Boolean(b && isMeaningfulBookForSeo(b)),
                  )
                  .slice(0, 3)
                  .map((b) => b.title);
              })(),
            )
          }
          url={`/tier-lists/${pageUrl}`}
          image={
            (displayCoverImageUrl || firstBookCoverUrl) &&
            !(displayCoverImageUrl || firstBookCoverUrl)!.includes("encrypted-tbn0.gstatic.com")
              ? (displayCoverImageUrl || firstBookCoverUrl)!
              : undefined
          }
          publishedTime={apiData?.createdAt ?? apiData?.updatedAt}
          dateModified={apiData?.updatedAt}
          author={safeAuthorUsername}
          type="article"
          noindex={
            shouldNoindexTierList(
              tierListId,
              isPublic,
              placedBooksCount,
              apiData?.title,
              { hasDescription, hasThoughts },
            )
          }
          breadcrumbs={[
            { name: "Главная", url: "/" },
            { name: "Тир-листы", url: "/templates" },
            {
              name: apiData?.title || "Тир-лист",
              url: `/tier-lists/${pageUrl}`,
            },
          ]}
        />
      )}

      {/* ItemList + Book JSON-LD для публичных тир-листов (SEO) */}
      {jsonLd && (
        <Helmet>
          <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
        </Helmet>
      )}

      <EditorScreens
        isLoading={isLoading}
        isError={isError}
        error={error}
        onMyRatingsClick={handleMyRatingsClick}
      >
        <LandedBookContext.Provider value={landedBook}>
        <EditorLayout
          justCreated={state?.justCreated === true || tierListId === 'new'}
          modals={modals}
          activeItem={activeItem}
          onDragStart={wrappedHandleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEndAndClear}
          onDragCancel={() => setActiveItem(null)}
          headerProps={headerProps}
          onMyRatingsClick={handleMyRatingsClick}
          isReadOnly={isReadOnly}
          isStreamMode={isStreamMode}
          tierListId={effectiveTierListId}
          coverImageUrl={displayCoverImageUrl}
          hideCover={fromBattle}
          theme={normalizedDisplayTheme}
          booksCount={Object.keys(listData.books).length}
          isDemo={isDemo}
          description={tierListDescription}
          onDescriptionChange={setTierListDescription}
          onCoverUpdated={setUserCoverOverride}
          onThemeChanged={handleThemeChanged}
          ownerUserId={ownerUserId}
          currentUserId={currentUserId}
          breadcrumbItems={[
            { label: "Тир-листы", href: "/templates" },
            { label: apiData?.title || "Тир-лист" },
          ]}
        >
          {/* TasteMatchBanner и AI-промпт — скрыты в стрим-режиме */}
          {!isStreamMode && (
            <>
              <TasteMatchBanner
                apiData={apiData}
                isReadOnly={isReadOnly}
                authorUsername={safeAuthorUsername}
              />

              {/* Приветственный промпт AI — один раз при добавлении 3+ книг */}
              {!yearReview && !isReadOnly && personalBookCount >= 3 && (
                <AiRecommendationPrompt
                  totalBooks={personalBookCount}
                  onOpenAiLibrarian={handleAiLibrarianOpen}
                />
              )}
            </>
          )}

          <>
          {isReadOnly && tierListDescription && (
            <div className="mb-4 px-1">
              <p className="text-sm text-(--theme-text-muted) leading-relaxed whitespace-pre-line">
                {tierListDescription}
              </p>
            </div>
          )}
          <AdminBookCovers list={adminCoverList}>
          <EditorMainContent
            onImportFromLiveLib={yearReview ? () => chooseStart('livelib') : undefined}
            listData={listData}
            isReadOnly={isReadOnly}
            isDemo={isDemo}
            isStreamMode={isStreamMode}
            tierGridRef={tierGridRef}
            hideUnranked={fromBattle}
            onDeleteBook={handleInstantDeleteBook}
            onEditBook={(book) => setBookToEdit(book)}
            onViewBook={handleViewBook}
            onQuickMoveBook={!isReadOnly && !isStreamMode ? handleViewBook : undefined}
            activeTierId={activeTierId}
            onAddRow={addRowWithUnsaved}
            onChangeTierColor={(tierId, color) =>
              updateTierSettingsWithUnsaved(tierId, { color })
            }
            onRenameTier={renameTierWithUnsaved}
            onDeleteTier={setTierToDelete}
            onSetActiveTier={(id) =>
              setActiveTierId((current) => (current === id ? null : id))
            }
            onUpdateTier={updateTierSettingsWithUnsaved}
            onClearRows={() => setIsClearAllModalOpen(true)}
            onDownloadImage={() => setIsExportModalOpen(true)}
            onRoast={!isReadOnly ? handleRoastClick : undefined}
            shareUrl={pageUrl === 'new' ? undefined : shareUrl}
            onShareDraft={pageUrl === 'new' ? () => {
              if (isDemo) {
                reachYmGoal(YM_GOALS.GUEST_SHARE);
                openDemoAuthModal('share');
              } else {
                void handleSaveOrRegister();
              }
            } : undefined}
            title={listData.title}
            isPublic={isPublic}
            onTogglePublic={togglePublic}
            isTogglingPublic={isTogglingPublic}
            onFindBook={() => setIsSearchModalOpen(true)}
            shelfBooksCount={shelfTotalCount}
            onImportFromShelf={handleImportFromShelf}
            isImportingFromShelf={isImportingFromShelf}
            saveStatus={saveStatus}
            lastSaved={lastSaved}
            hasUnsavedChanges={hasUnsavedChanges}
            onSave={handleSaveOrRegister}
            onboardingStep={onboardingStep}
            onToggleStreamMode={() =>
              setIsStreamMode(!isStreamMode)
            }
          />

          </AdminBookCovers>

          {!isStreamMode && effectiveTierListId && effectiveTierListId !== "new" && (
            <SimilarTierListsCarousel tierListId={effectiveTierListId} initialSimilar={apiData?.similar} />
          )}

          {isReadOnly && !isStreamMode && (
            <TierListTextBreakdown
              title={apiData?.title || listData.title}
              authorName={apiData?.user?.username}
              listData={listData}
              onViewBook={handleViewBook}
            />
          )}
        </>
        </EditorLayout>
        </LandedBookContext.Provider>

        {/* Режим стрим: кнопка выхода в углу экрана */}
        {isStreamMode && (
          <StreamModeExitButton onExit={() => setIsStreamMode(false)} />
        )}

        {!isReadOnly && (
          <AiLibrarianModal
            isOpen={isAiLibrarianOpen}
            onClose={handleAiLibrarianClose}
            context={{
              pageType: "tier-list",
              ...(effectiveTierListId && effectiveTierListId !== "new"
                ? { tierListId: effectiveTierListId }
                : {}),
            }}
            variant="sidebar"
          />
        )}

          {/* Плавающий виджет Букстража — скрыт в стрим-режиме, поднят над SupportWidget */}
          {!isReadOnly && !isStreamMode && (
          <div className="fixed right-1.5 max-md:right-1 z-50 bottom-36 md:bottom-24">
            <AiLibrarianWidget onClick={handleAiLibrarianOpen} theme={normalizedDisplayTheme} />
          </div>
        )}
      </EditorScreens>
    </>
  );
};

// Главный компонент с key для сброса состояния при смене tierListId
export default function TierListEditorPage() {
  const { id: tierListId = "" } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const yearReview = tierListId === 'new' && params.get('mode') === 'year-2026' &&
    !params.get('template') && !params.get('fork') && !params.get('celebrityFork') &&
    params.get('from') !== 'shelf' && params.get('context') !== 'battle';
  return <TierListEditorContent key={yearReview ? 'new:year-2026' : tierListId} yearReview={yearReview} />;
}

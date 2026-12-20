import { useEffect, useCallback, memo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { DashboardLayout } from "@/layouts/DashboardLayout/DashboardLayout";
import { useAuth } from "@/hooks/useAuthContext";
import {
  apiGetUserStats,
  apiGetMyTierLists,
  apiGetMyBooks,
  apiGetActivityTimeline,
  type MyBook,
} from "@/lib/userApi";
import { DashboardHeader } from "./components/DashboardHeader";
import { UserActivityStats } from "@/components/DashboardHeroSection/components/UserActivityStats";
import { ActivityChart } from "@/components/DashboardHeroSection/components/ActivityChart";
import { LevelCard } from "@/components/DashboardHeroSection/components/LevelCard";
import { AchievementsPanel } from "@/components/DashboardHeroSection/components/AchievementsPanel";
import { PopularCommunityTierLists } from "@/components/DashboardHeroSection/components/PopularCommunityTierLists";
import { TierListGrid } from "./components/TierListGrid";
import { BookCard } from "./components/BookCard";
import { EmptyStates } from "./components/EmptyStates";
import { CreateTierListModal } from "./components/CreateTierListModal";
import { RenameTierListModal } from "./components/RenameTierListModal";
import { DeleteTierListModal } from "./components/DeleteTierListModal";
import { useTierListActions } from "./hooks/useTierListActions";
import { BookViewModal } from "@/components/BookViewModal/BookViewModal";
import { SkeletonGrid, SkeletonCard } from "@/ui/Skeleton";
import { AiLibrarianCard } from "@/components/AiLibrarian/AiLibrarianCard";
import { AiLibrarianModal } from "@/components/AiLibrarian/AiLibrarianModal";
import { FavoritesCard } from "@/components/Favorites/FavoritesCard";

import { SEOHead } from "@/components/SEO/SEOHead";
import "./DashboardPage.css";
import logger from "@/lib/logger";
import type { TierListShort } from "@/lib/tierListApi";

// Мемоизируем компоненты дашборда для предотвращения ререндеров
const MemoizedDashboardHeader = memo(DashboardHeader);
const MemoizedUserActivityStats = memo(UserActivityStats);

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Отслеживаем изменения пользователя (например, обновление аватара)
  useEffect(() => {
    if (user) {
      logger.info("Пользователь в панели", {
        username: user.username,
        hasAvatar: !!user.avatarUrl,
        avatarUrl: user.avatarUrl?.substring(0, 50) + "...",
      });
    }
  }, [user]);

  const [activeStat, setActiveStat] = useState<
    "tierlists" | "published" | "drafts" | "books"
  >("tierlists");
  const [viewingBook, setViewingBook] = useState<MyBook | null>(null);
  const [showBooks, setShowBooks] = useState(true);
  const [isAiLibrarianOpen, setIsAiLibrarianOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createTitle, setCreateTitle] = useState("");
  const [createDescription, setCreateDescription] = useState("");
  const [tierListToRename, setTierListToRename] = useState<TierListShort | null>(null);
  const [tierListToDelete, setTierListToDelete] = useState<TierListShort | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const tierListsSectionRef = useRef<HTMLDivElement>(null);
  const booksSectionRef = useRef<HTMLDivElement>(null);
  const shouldScrollToSectionRef = useRef(false);

  useEffect(() => {
    if (!activeStat || !shouldScrollToSectionRef.current) return;
    shouldScrollToSectionRef.current = false;

    const target =
      activeStat === "books"
        ? booksSectionRef.current
        : tierListsSectionRef.current;

    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [activeStat]);

  // Data fetching - User stats
  const {
    data: stats,
    isError: isStatsError,
    refetch: refetchStats,
  } = useQuery({
    queryKey: ["user", "stats"],
    queryFn: apiGetUserStats,
    staleTime: 5 * 60 * 1000,
    retry: 2,
  });

  // Data fetching - Activity timeline (график)
  const {
    data: timelineData,
    isLoading: isTimelineLoading,
    isError: isTimelineError,
    refetch: refetchTimeline,
  } = useQuery({
    queryKey: ["user", "activityTimeline"],
    queryFn: () => apiGetActivityTimeline(6),
    staleTime: 5 * 60 * 1000,
  });

  // Data fetching - My tier lists
  const showTierLists = activeStat && activeStat !== "books";
  const {
    data: myTierListsData,
    isLoading: isTierListsLoading,
    isError: isTierListsError,
    error: tierListsError,
    refetch: refetchTierLists,
  } = useQuery({
    queryKey: ["user", "myTierLists"],
    queryFn: () => apiGetMyTierLists(1, 100),
    enabled: !!showTierLists,
    staleTime: 60 * 1000,
  });

  // Data fetching - My books
  const {
    data: myBooksData,
    isLoading: isBooksLoading,
    isError: isBooksError,
    refetch: refetchBooks,
  } = useQuery({
    queryKey: ["user", "myBooks"],
    queryFn: apiGetMyBooks,
    enabled: activeStat === "books",
    staleTime: 60 * 1000,
  });

  // Фильтрация тир-листов по активной статистике
  const filteredTierLists: TierListShort[] = showTierLists
    ? (myTierListsData?.data || []).filter((tl) => {
        if (activeStat === "tierlists") return true;
        if (activeStat === "published") return tl.isPublic;
        if (activeStat === "drafts") return !tl.isPublic;
        return true;
      })
    : [];

  // Вычисляем значения для статистики
  const tierListsCount = stats?.tierListsCount || 0;
  const publishedCount = stats?.publishedCount || 0;
  const draftsCount = Math.max(0, tierListsCount - publishedCount);
  const totalBooks = stats?.totalBooks || 0;
  const likesCount = stats?.likesCount || 0;

  // Обработчики кликов по статистике (фильтр + плавный скролл к секции, без скрытия тир-листов)
  const handlePublishedClick = useCallback(() => {
    setActiveStat((prev) => {
      shouldScrollToSectionRef.current = true;
      return prev === "published" ? "tierlists" : "published";
    });
  }, []);
  const handleDraftsClick = useCallback(() => {
    setActiveStat((prev) => {
      shouldScrollToSectionRef.current = true;
      return prev === "drafts" ? "tierlists" : "drafts";
    });
  }, []);
  const handleBooksClick = useCallback(() => {
    setActiveStat((prev) => {
      shouldScrollToSectionRef.current = true;
      return prev === "books" ? "tierlists" : "books";
    });
    setShowBooks(true);
  }, []);
  const handleResetToAllTierLists = useCallback(() => {
    setActiveStat("tierlists");
  }, []);

  // Стабилизируем обработчики
  const handleLogout = useCallback(() => {
    logout();
    navigate("/", { replace: true });
  }, [logout, navigate]);

  const openCreateModal = useCallback(() => {
    setCreateTitle("");
    setCreateDescription("");
    setIsCreateModalOpen(true);
  }, []);

  // После создания — сразу в редактор нового тир-листа (минуя /templates)
  const handleCreateSuccess = useCallback(
    (tierListId?: string) => {
      setIsCreateModalOpen(false);
      setCreateTitle("");
      setCreateDescription("");
      if (tierListId) {
        navigate(`/tier-lists/${tierListId}`, { state: { justCreated: true } });
      }
    },
    [navigate],
  );

  const closeTierListModal = useCallback(() => {
    setTierListToRename(null);
    setTierListToDelete(null);
    setRenameTitle("");
  }, []);

  const { createNewTierList, renameTierList, removeTierList, isCreating, isRenaming, isDeleting } = useTierListActions({
    onSuccess: handleCreateSuccess,
    onRefetch: () => {},
  });

  const handleRename = useCallback(() => {
    if (!tierListToRename || !renameTitle.trim()) return;
    renameTierList(tierListToRename.id, renameTitle.trim());
    closeTierListModal();
  }, [tierListToRename, renameTitle, renameTierList, closeTierListModal]);

  const handleDelete = useCallback(() => {
    if (!tierListToDelete) return;
    removeTierList(tierListToDelete.id);
    closeTierListModal();
  }, [tierListToDelete, removeTierList, closeTierListModal]);

  const handleCommunityClick = useCallback(
    () => navigate("/community"),
    [navigate],
  );

  const handleAiLibrarianOpen = useCallback(() => {
    setIsAiLibrarianOpen(true);
  }, []);

  const handleOpenTierList = useCallback(
    (id: string) => {
      navigate(`/tier-lists/${id}`);
    },
    [navigate],
  );

  const handleViewBook = useCallback((book: MyBook) => {
    setViewingBook(book);
  }, []);

  const handleCloseViewBook = useCallback(() => {
    setViewingBook(null);
  }, []);

  return (
    <>
      <SEOHead
        title="Мой дашборд"
        description="Управляйте своими тир-листами книг, отслеживайте статистику, создавайте новые подборки и находите книги по вкусу с ИИ на BookStrata."
        url="/dashboard"
        noindex
      />
      <DashboardLayout showSearch={false}>
        <section className="dashboard-home">
          <MemoizedDashboardHeader
            username={user?.username || ""}
            onCreateClick={openCreateModal}
            onCommunityClick={handleCommunityClick}
            onLogoutClick={handleLogout}
          />

          <div className="dashboard-home__container">
            {/* Мои тир-листы — сразу на первом экране дашборда */}
                {showTierLists && (
                  <div
                    ref={tierListsSectionRef}
                    className="mt-2 sm:mt-4 mb-8 sm:mb-10"
                  >
                    <div className="mx-auto w-full max-w-7xl px-3 sm:px-6 lg:px-8">
                      <div className="flex items-center justify-between gap-3 mb-4">
                        <h2 className="text-xl sm:text-2xl font-bold text-white">
                          {activeStat === "tierlists" && "Мои тир-листы"}
                          {activeStat === "published" &&
                            "Опубликованные тир-листы"}
                          {activeStat === "drafts" && "Черновики"}
                        </h2>
                        {activeStat !== "tierlists" && (
                          <button
                            type="button"
                            onClick={handleResetToAllTierLists}
                            className="text-xs font-medium text-[#60a5fa] hover:text-[#93bbfd] transition-colors cursor-pointer"
                          >
                            Показать все
                          </button>
                        )}
                      </div>
                      {isTierListsLoading ? (
                        <SkeletonGrid count={6} />
                      ) : isTierListsError ? (
                        <EmptyStates
                          isLoading={false}
                          hasError
                          error={tierListsError}
                          onRetry={() => void refetchTierLists()}
                          hasSearchQuery={false}
                          isEmpty={false}
                          onCreateClick={openCreateModal}
                          onClearSearch={() => {}}
                        />
                      ) : filteredTierLists.length === 0 ? (
                        <EmptyStates
                          isLoading={false}
                          hasError={false}
                          hasSearchQuery={false}
                          isEmpty={true}
                          onRetry={() => {}}
                          onCreateClick={openCreateModal}
                          onClearSearch={() => {}}
                          emptyTitle={
                            activeStat === "tierlists"
                              ? "У вас ещё нет тир-листов"
                              : activeStat === "published"
                                ? "Опубликованных тир-листов пока нет"
                                : "Черновиков пока нет"
                          }
                          emptyDescription={
                            activeStat === "tierlists"
                              ? "Создайте первый рейтинг — добавьте книги и расставьте их по блокам S, A, B, C, D"
                              : activeStat === "published"
                                ? "Создайте тир-лист и опубликуйте его, чтобы поделиться вкусом с читателями"
                                : "Создайте тир-лист — он появится здесь, пока вы его не опубликуете"
                          }
                          emptyActionLabel={
                            activeStat === "tierlists"
                              ? "Создать первый тир-лист"
                              : "Создать тир-лист"
                          }
                        />
                      ) : (
                        <TierListGrid
                          tierLists={filteredTierLists}
                          onOpen={handleOpenTierList}
                          onRename={(tierList) => {
                            setTierListToRename(tierList);
                            setRenameTitle(tierList.title);
                          }}
                          onDelete={setTierListToDelete}
                          isGuest={false}
                          onCreateClick={openCreateModal}
                        />
                      )}
                    </div>
                  </div>
                )}

                {/* Expandable section: books list */}
                {activeStat === "books" && (
                  <div
                    ref={booksSectionRef}
                    className="mt-2 sm:mt-4 mb-8 sm:mb-10"
                  >
                    <div className="mx-auto w-full max-w-7xl px-3 sm:px-6 lg:px-8">
                      <div className="flex items-center justify-between mb-4">
                        <h2 className="text-xl sm:text-2xl font-bold text-white">
                          Все книги в подборках
                          {myBooksData && (
                            <span className="text-sm font-normal text-[#94a3b8] ml-2">
                              ({myBooksData.length})
                            </span>
                          )}
                        </h2>
                        <div className="flex items-center gap-4">
                          <button
                            onClick={handleResetToAllTierLists}
                            className="text-xs text-[#94a3b8] hover:text-white transition-colors cursor-pointer"
                            type="button"
                          >
                            К тир-листам
                          </button>
                          <button
                            onClick={() => setShowBooks((prev) => !prev)}
                            className="text-xs text-[#60a5fa] hover:text-[#93bbfd] transition-colors cursor-pointer"
                            type="button"
                          >
                            {showBooks ? "Скрыть все" : "Развернуть"}
                          </button>
                        </div>
                      </div>
                      {isBooksLoading ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {Array.from({ length: 6 }).map((_, i) => (
                            <SkeletonCard key={i} />
                          ))}
                        </div>
                      ) : isBooksError ? (
                        <div role="alert" className="rounded-xl border border-white/15 bg-white/5 p-5 text-sm text-gray-200">
                          <p className="mb-3">Не удалось загрузить книги из тир-листов.</p>
                          <button type="button" className="text-sky-300 underline" onClick={() => void refetchBooks()}>
                            Попробовать снова
                          </button>
                        </div>
                      ) : myBooksData && myBooksData.length > 0 ? (
                        showBooks && (
                          <div className="dashboard-grid dashboard-grid--books">
                            {myBooksData.map((book) => (
                              <BookCard
                                key={book.id}
                                book={book}
                                onView={handleViewBook}
                              />
                            ))}
                          </div>
                        )
                      ) : (
                        <p className="text-[#94a3b8] text-sm">
                          Книги не найдены
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Моя активность: график + статистика + уровень + достижения */}
                <section className="mb-8 sm:mb-10">
                  <div className="mx-auto w-full max-w-7xl px-3 sm:px-6 lg:px-8">
                    <h2 className="mb-4 text-xl font-bold text-white sm:text-2xl">
                      Моя активность
                    </h2>

                    {isTimelineError ? (
                      <div role="alert" className="activity-chart flex h-32 items-center justify-center gap-3 text-sm">
                        <span>Не удалось загрузить график активности.</span>
                        <button type="button" className="text-sky-300 underline" onClick={() => void refetchTimeline()}>
                          Повторить
                        </button>
                      </div>
                    ) : (
                      <ActivityChart
                        data={timelineData ?? []}
                        isLoading={isTimelineLoading}
                      />
                    )}

                    <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
                      <div className="space-y-4">
                        {isStatsError ? (
                          <div role="alert" className="rounded-xl border border-white/15 bg-white/5 p-5 text-sm text-gray-200">
                            <p className="mb-3">Не удалось загрузить статистику. Значения не будут подменены нулями.</p>
                            <button type="button" className="text-sky-300 underline" onClick={() => void refetchStats()}>
                              Повторить
                            </button>
                          </div>
                        ) : (
                          <MemoizedUserActivityStats
                            tierListsCount={tierListsCount}
                            publishedCount={publishedCount}
                            draftsCount={draftsCount}
                            totalBooks={totalBooks}
                            likesCount={likesCount}
                            totalActiveMinutes={stats?.totalActiveMinutes ?? 0}
                            onPublishedClick={handlePublishedClick}
                            onDraftsClick={handleDraftsClick}
                            onBooksClick={handleBooksClick}
                            activeStat={activeStat}
                          />
                        )}
                        <LevelCard />
                      </div>
                      <AchievementsPanel />
                    </div>
                  </div>
                </section>

                {/* Любимые книги + AI-библиотекарь: на мобильном — в одну колонку полной шириной */}
                <div className="mb-8 grid grid-cols-1 items-start gap-4 sm:mb-10 lg:grid-cols-2">
                  <FavoritesCard
                    isGuest={false}
                    onCreateClick={openCreateModal}
                  />
                  <AiLibrarianCard
                    isGuest={false}
                    onAskClick={handleAiLibrarianOpen}
                  />
                </div>

            {/* Популярные тир-листы сообщества */}
            <PopularCommunityTierLists />
          </div>
        </section>

        <BookViewModal
          book={viewingBook}
          isOpen={!!viewingBook}
          onClose={handleCloseViewBook}
        />

        <AiLibrarianModal
          isOpen={isAiLibrarianOpen}
          onClose={() => setIsAiLibrarianOpen(false)}
        />

        <CreateTierListModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          onCreate={createNewTierList}
          createTitle={createTitle}
          onTitleChange={setCreateTitle}
          createDescription={createDescription}
          onDescriptionChange={setCreateDescription}
          isPending={isCreating}
        />
        <RenameTierListModal
          isOpen={!!tierListToRename}
          onClose={closeTierListModal}
          onRename={handleRename}
          renameTitle={renameTitle}
          onTitleChange={setRenameTitle}
          isPending={isRenaming}
          tierListTitle={tierListToRename?.title}
        />
        <DeleteTierListModal
          isOpen={!!tierListToDelete}
          onClose={closeTierListModal}
          onDelete={handleDelete}
          isPending={isDeleting}
          tierListTitle={tierListToDelete?.title}
        />
      </DashboardLayout>
    </>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Library } from "lucide-react";
import { sileo } from "sileo";
import { ApiRequestError } from "@/lib/api-client";
import { DashboardLayout } from "@/layouts/DashboardLayout/DashboardLayout";
import {
  apiGetPublicUser,
  apiGetTasteMatch,
  apiGetUserTierLists,
  type PublicUserDna,
  type PublicUserStats,
} from "@/lib/userApi";
import { getReadingTicket } from "@/lib/readingDnaApi";
import { useAuth } from "@/hooks/useAuthContext";
import { useUser } from "@/hooks/useUser";
import { useAchievements } from "@/hooks/useAchievements";
import { useUserAchievements } from "@/hooks/useUserAchievements";
import { useMyReadingDna } from "@/hooks/useMyReadingDna";
import { useGenrePreferences } from "@/hooks/useGenrePreferences";
import { Spinner } from "@/components/Spinner";
import { PrivateBadge } from "@/components/PrivateBadge";
import { SEOHead } from "@/components/SEO/SEOHead";
import { Breadcrumbs } from "@/components/SEO/Breadcrumbs";
import { AvatarSelector } from "@/components/Avatar";
import { ProfileHero, type ProfileHeroUser } from "./components/ProfileHero";
import { ProfileStats } from "./components/ProfileStats";
import { ProfileTabs, type ProfileTab } from "./components/ProfileTabs";
import { ProfileOverview } from "./components/ProfileOverview";
import { ProfileTierLists } from "./components/ProfileTierLists";
import { ProfileAchievements } from "./components/ProfileAchievements";
import { ProfileRecentPicks } from "./components/ProfileRecentPicks";
import { useProfileTopPicks } from "./hooks/useProfileTopPicks";
import type { PublicAchievement } from "@/lib/achievementApi";
import { TasteMatchBanner } from "./components/TasteMatchBanner";
import { ProfileSettings } from "./components/ProfileSettings";
import { ProfileModeration } from "./components/ProfileModeration";
import "./UserProfilePage.css";

/**
 * Единая страница профиля `/users/:id` (спека §5, задача 10).
 *
 * Режим владельца определяется на клиенте и подтверждается авторизованными
 * эндпоинтами; публичные данные посетителя приходят из `/api/users/:id`.
 * `?preview=1` переключает владельца в режим «как видят другие».
 */
export default function UserProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user: currentUser } = useAuth();

  const isOwner = !!currentUser && !!id && currentUser.userId === Number(id);
  const isPreview = searchParams.get("preview") === "1";
  const isStaffVisitor =
    !isOwner &&
    (currentUser?.role === "admin" || currentUser?.role === "moderator");

  const [activeTab, setActiveTab] = useState<ProfileTab>("overview");
  const [settingsSection, setSettingsSection] = useState<
    "genres" | "social" | undefined
  >(undefined);
  const [moderationOpen, setModerationOpen] = useState(false);
  const [showAvatarSelector, setShowAvatarSelector] = useState(false);
  const [pendingScrollTab, setPendingScrollTab] = useState<
    "settings" | "achievements" | null
  >(null);
  const settingsAnchorRef = useRef<HTMLDivElement>(null);

  /* ── Данные владельца (только авторизованные эндпоинты) ── */
  const {
    user: ownerUser,
    stats: ownerStats,
    isLoading: ownerLoading,
    uploadAvatar: uploadOwnerAvatar,
    updateProfile: updateOwnerProfile,
    refreshUser,
  } = useUser();
  const {
    achievements: ownerAchievements,
    status: ownerAchievementStatus,
    isLoading: ownerAchievementsLoading,
  } = useAchievements();
  const { dna: ownerDna } = useMyReadingDna();
  const { data: ownerGenres = [] } = useGenrePreferences();

  /* ── Данные посетителя ── */
  const publicUserQuery = useQuery({
    queryKey: ["publicUser", id],
    queryFn: () => apiGetPublicUser(id!),
    // Владелец тоже грузит: нужна карточка полки (открыта/закрыта) в своём профиле
    enabled: !!id,
  });
  const publicAchievementsQuery = useUserAchievements(isOwner ? undefined : id);
  const tierListsQuery = useQuery({
    queryKey: ["userTierLists", id],
    queryFn: () => apiGetUserTierLists(id!, 1, 20),
    enabled: !!id,
  });

  // Полный билет ДНК посетителя (с осями) для миниатюры в профиле.
  const visitorDnaTicket = !isOwner ? publicUserQuery.data?.dna?.ticketNumber : undefined;
  const fullDnaQuery = useQuery({
    queryKey: ["readingDna", "ticket", visitorDnaTicket],
    queryFn: () => getReadingTicket(visitorDnaTicket!),
    enabled: !!visitorDnaTicket,
    staleTime: 5 * 60 * 1000,
  });
  const tasteMatchQuery = useQuery({
    queryKey: ["tasteMatch", id],
    queryFn: () => apiGetTasteMatch(id!),
    // Баннер — только авторизованному не-владельцу вне предпросмотра.
    enabled: !!id && !isOwner && !isPreview && !!currentUser,
    staleTime: 60_000,
  });

  /* ── Производные значения ── */
  // В предпросмотре данные остаются владельческими, а вид — как у посетителя.
  const displayMode: "owner" | "visitor" =
    isOwner && !isPreview ? "owner" : "visitor";

  const isLoading = isOwner ? ownerLoading && !ownerUser : publicUserQuery.isLoading;
  const isPublicProfileNotFound = !isOwner && (
    (publicUserQuery.error instanceof ApiRequestError && publicUserQuery.error.status === 404) ||
    (!publicUserQuery.isLoading && !publicUserQuery.isError && !publicUserQuery.data)
  );
  const hasLoadError = !isOwner && publicUserQuery.isError && !isPublicProfileNotFound;

  const publicStats = publicUserQuery.data?.stats;
  const username = isOwner ? ownerUser?.username : publicUserQuery.data?.username;

  const heroProfile: ProfileHeroUser | null = isOwner
    ? ownerUser
      ? {
          id: ownerUser.id,
          username: ownerUser.username,
          avatarUrl: ownerUser.avatarUrl,
          bio: ownerUser.bio,
          socialLinks: ownerUser.socialLinks,
          isDonor: ownerUser.isDonor,
          xp: ownerAchievementStatus?.xp ?? 0,
          title: ownerAchievementStatus?.title ?? null,
          icon: ownerAchievementStatus?.icon ?? null,
          createdAt: ownerUser.createdAt,
          badges: ownerUser.badges,
          role: ownerUser.role,
        }
      : null
    : (publicUserQuery.data ?? null);

  const genres = isOwner
    ? ownerGenres
    : (publicUserQuery.data?.genrePreferences ?? []);

  const dna: PublicUserDna | null = isOwner
    ? ownerDna
      ? {
          archetypeName: ownerDna.archetypeName,
          archetypeDesc: ownerDna.archetypeDesc ?? null,
          motto: ownerDna.motto ?? null,
          ticketNumber: ownerDna.ticketNumber,
        }
      : null
    : (publicUserQuery.data?.dna ?? null);

  const dnaAxes = isOwner
    ? (ownerDna?.axes ?? null)
    : (fullDnaQuery.data?.axes ?? null);

  const dnaFavoriteBooks = isOwner
    ? (ownerDna?.favoriteBooks ?? [])
    : (fullDnaQuery.data?.favoriteBooks ?? []);

  const dnaKryptoniteBook = isOwner
    ? (ownerDna?.kryptoniteBook ?? null)
    : (fullDnaQuery.data?.kryptoniteBook ?? null);

  const tierLists = tierListsQuery.data?.data ?? [];
  const { picks: topPicks, isLoading: topPicksLoading } = useProfileTopPicks(tierLists);

  const tasteMatch =
    displayMode === "visitor" && !isPreview ? tasteMatchQuery.data : undefined;
  const lastUpdated =
    publicStats?.lastActivity ?? ownerStats?.lastActivity ?? null;
  const tierListsTotal =
    tierListsQuery.data?.meta?.totalItems ?? tierLists.length;
  const earnedAchievementsCount =
    displayMode === "owner"
      ? ownerAchievements.filter((a) => a.isEarned).length
      : isPreview
        ? ownerAchievements.filter((a) => a.isEarned && !a.isSecret).length
        : (publicAchievementsQuery.data?.length ?? 0);
  const achievementsXp =
    displayMode === "owner"
      ? ownerAchievements
          .filter((a) => a.isEarned)
          .reduce((sum, a) => sum + a.xpValue, 0)
      : isPreview
        ? ownerAchievements
            .filter((a) => a.isEarned && !a.isSecret)
            .reduce((sum, a) => sum + a.xpValue, 0)
        : (publicAchievementsQuery.data ?? []).reduce(
            (sum, a) => sum + a.xpValue,
            0,
          );

  /* ── Действия ── */
  const handleExitPreview = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("preview");
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  const handlePreview = useCallback(() => {
    setActiveTab("overview");
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("preview", "1");
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  const handleBack = useCallback(() => {
    if (isPreview) {
      handleExitPreview();
      return;
    }
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/");
    }
  }, [isPreview, handleExitPreview, navigate]);

  const handleTierListClick = useCallback(
    (tierListId: string) => navigate(`/tier-lists/${tierListId}`),
    [navigate],
  );

  const openSettings = useCallback((section?: "genres" | "social") => {
    setSettingsSection(section);
    setActiveTab("settings");
    setPendingScrollTab("settings");
  }, []);

  const openAchievements = useCallback(() => {
    setActiveTab("achievements");
    setPendingScrollTab("achievements");
  }, []);

  // После переключения таба прокручиваем к началу контента, чтобы экран
  // не оставался у футера (особенно при переходе из превью достижений).
  useEffect(() => {
    if (!pendingScrollTab || activeTab !== pendingScrollTab) return;
    const raf = requestAnimationFrame(() => {
      settingsAnchorRef.current?.scrollIntoView?.({
        behavior: "smooth",
        block: "start",
      });
      setPendingScrollTab(null);
    });
    return () => cancelAnimationFrame(raf);
  }, [pendingScrollTab, activeTab]);

  const handleShare = useCallback(() => {
    // Вызывается при открытии меню шаринга в Hero
  }, []);

  const handleAvatarSave = useCallback(
    async (avatarUrl: string) => {
      try {
        await uploadOwnerAvatar(avatarUrl);
        setShowAvatarSelector(false);
        sileo.success({ title: "Аватар обновлен", duration: 3000 });
      } catch {
        sileo.error({
          title: "Ошибка при сохранении аватара",
          description: "Попробуйте загрузить другое изображение",
          duration: 3000,
        });
      }
    },
    [uploadOwnerAvatar],
  );

  const handleSaveBio = useCallback(
    async (newBio: string) => {
      if (!ownerUser) return;
      await updateOwnerProfile({
        username: ownerUser.username,
        bio: newBio.trim() || null,
        socialLinks: ownerUser.socialLinks,
      });
      sileo.success({ title: "Профиль обновлён", duration: 2000 });
      await refreshUser();
    },
    [ownerUser, updateOwnerProfile, refreshUser],
  );

  /* ── Слоты контента ── */
  const visitorAchievements: PublicAchievement[] = isPreview
    ? ownerAchievements
        .filter((a) => !(a.isSecret && !a.isEarned))
        .map((a) => ({
          id: a.id,
          title: a.title,
          description: a.description,
          iconUrl: a.iconUrl ?? null,
          xpValue: a.xpValue,
          earnedAt: a.earnedAt ?? "",
        }))
    : (publicAchievementsQuery.data ?? []);

  const achievementsPreview = displayMode === "owner" ? (
    <ProfileAchievements
      mode="owner"
      achievements={ownerAchievements}
      isLoading={ownerAchievementsLoading}
      limit={3}
      onShowAll={() => setActiveTab("achievements")}
    />
  ) : (
    <ProfileAchievements
      mode="visitor"
      achievements={visitorAchievements}
      isLoading={
        isPreview ? ownerAchievementsLoading : publicAchievementsQuery.isLoading
      }
      limit={3}
      onShowAll={openAchievements}
    />
  );

  const achievementsTab = displayMode === "owner" ? (
    <ProfileAchievements mode="owner" achievements={ownerAchievements} />
  ) : (
    <ProfileAchievements
      mode="visitor"
      achievements={visitorAchievements}
      isLoading={
        isPreview ? ownerAchievementsLoading : publicAchievementsQuery.isLoading
      }
    />
  );

  let statsNode: React.ReactNode = null;
  if (displayMode === "owner" && ownerStats) {
    statsNode = (
      <ProfileStats
        mode="owner"
        stats={ownerStats}
        onOpenTierLists={() => setActiveTab("tier-lists")}
      />
    );
  } else if (displayMode === "visitor" && (publicStats || (isPreview && ownerStats))) {
    const visitorStats = (publicStats ?? ownerStats) as PublicUserStats;
    statsNode = (
      <ProfileStats
        mode="visitor"
        stats={visitorStats}
        onOpenTierLists={() => setActiveTab("tier-lists")}
      />
    );
  }

  /* ── Состояния загрузки / ошибки ── */
  if (isLoading) {
    return (
      <DashboardLayout showSearch={false}>
        <div className="min-h-screen flex items-center justify-center">
          <Spinner size="lg" />
        </div>
      </DashboardLayout>
    );
  }

  if (hasLoadError || isPublicProfileNotFound || !heroProfile) {
    const shouldShowLoadError = hasLoadError || (!heroProfile && !isPublicProfileNotFound);
    return (
      <DashboardLayout showSearch={false}>
        <div className="min-h-screen flex flex-col items-center justify-center text-[var(--p-on-surface)]">
          <h1 className="text-lg mb-4">
            {shouldShowLoadError ? "Не удалось загрузить профиль" : "Пользователь не найден"}
          </h1>
          {shouldShowLoadError && (
            <button
              onClick={() => void publicUserQuery.refetch()}
              className="mb-3 text-xs font-bold uppercase tracking-widest text-[var(--p-primary)] hover:opacity-80 transition-opacity"
            >
              Попробовать снова
            </button>
          )}
          <button
            onClick={handleBack}
            className="text-xs font-bold uppercase tracking-widest text-[var(--p-primary)] hover:opacity-80 transition-opacity"
          >
            ← Назад
          </button>
        </div>
      </DashboardLayout>
    );
  }

  const seoDescription = `Читательский профиль ${username ?? "BookStrata"} на BookStrata: ${publicStats?.tierListsCount ?? ownerStats?.tierListsCount ?? 0} тир-листов, ${publicStats?.totalBooks ?? ownerStats?.totalBooks ?? 0} книг. Заходи сравнить вкусы!`;
  const rawAvatar = publicUserQuery.data?.avatarUrl ?? ownerUser?.avatarUrl;
  const seoImage = rawAvatar
    ? rawAvatar.startsWith("http")
      ? rawAvatar
      : `https://bookstrata.ru${rawAvatar.startsWith("/") ? "" : "/"}${rawAvatar}`
    : "https://bookstrata.ru/og-landing.webp";

  return (
    <>
      <SEOHead
        title={username ? `${username} — читательский профиль` : "Читательский профиль"}
        description={seoDescription}
        image={seoImage}
        url={`/users/${id}`}
        type="profile"
        noindex
        person={{
          name: username ?? "BookStrata",
          image: seoImage,
          description: seoDescription,
        }}
        breadcrumbs={[
          { name: "Главная", url: "/" },
          { name: username ?? "Профиль", url: `/users/${id}` },
        ]}
      />
      <DashboardLayout showSearch={false} contentTopPadding="pt-16">
        <div className="user-profile-page min-h-screen cursor-default">
          <div className="profile-container">
            {/* Навигация: хлебные крошки слева, кнопка «Назад» справа */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                marginBottom: 16,
              }}
            >
              <Breadcrumbs
                className="mb-0"
                items={[
                  { label: "Главная", href: "/" },
                  { label: username ?? "Профиль" },
                ]}
              />
              <button
                type="button"
                onClick={handleBack}
                className="btn"
                style={{
                  padding: "6px 14px",
                  minHeight: 34,
                  fontSize: 12,
                  gap: 6,
                  flexShrink: 0,
                }}
              >
                <ArrowLeft size={14} />
                Назад
              </button>
            </div>

            {/* Hero */}
            <div className="profile-page__hero">
              <ProfileHero
                mode={isOwner && !isPreview ? "owner" : "visitor"}
                profile={heroProfile}
                isStaffVisitor={isStaffVisitor}
                isPreview={isPreview}
                onEditAvatar={isOwner ? () => setShowAvatarSelector(true) : undefined}
                onEditProfile={isOwner ? () => openSettings() : undefined}
                onShare={() => void handleShare()}
                onOpenSettings={() => openSettings("social")}
                onOpenModeration={() => setModerationOpen((prev) => !prev)}
                onPreview={isOwner && !isPreview ? handlePreview : undefined}
                onExitPreview={isPreview ? handleExitPreview : undefined}
                onSaveBio={isOwner && !isPreview ? handleSaveBio : undefined}
              />
            </div>

            {/* Модерация: staff на чужом профиле, раскрывается из hero */}
            {isStaffVisitor && !isPreview && moderationOpen && (
              <div className="profile-page__section">
                <ProfileModeration
                  userId={heroProfile.id}
                  username={heroProfile.username}
                  currentRole={publicUserQuery.data?.role ?? "user"}
                  hideToggle
                />
              </div>
            )}

            {/* Совпадение вкусов + статистика — bento-ряд */}
            {tasteMatch || statsNode ? (
              <div
                className={`profile-bento-row${tasteMatch ? "" : " profile-bento-row--single"}`}
              >
                {tasteMatch && (
                  <div className="profile-bento-row__taste">
                    <TasteMatchBanner tasteMatch={tasteMatch} />
                  </div>
                )}
                {statsNode && (
                  <div className="profile-bento-row__stats">{statsNode}</div>
                )}
              </div>
            ) : null}

            {/* Полка: публичная — ссылка всем; приватная — замок всем, кликабельна
                только staff (аудит-превью) и владельцу (настройки полки) */}
            {publicUserQuery.data?.shelf && (
              <div className="profile-page__section">
                {publicUserQuery.data.shelf.isPublic ? (
                  <Link
                    to={`/users/${publicUserQuery.data.username}/shelf`}
                    className="card profile-shelf-card"
                  >
                    <span className="profile-shelf-card__icon" aria-hidden="true">
                      <Library size={19} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="profile-shelf-card__title">
                        Книжная полка {publicUserQuery.data.username}
                      </div>
                      <div className="profile-shelf-card__meta">
                        {publicUserQuery.data.shelf.total} книг ·{" "}
                        {publicUserQuery.data.shelf.read} прочитано ·{" "}
                        {publicUserQuery.data.shelf.reading} читаю ·{" "}
                        {publicUserQuery.data.shelf.wantToRead} в планах
                      </div>
                    </div>
                    <span className="profile-shelf-card__action">
                      Смотреть полку →
                    </span>
                  </Link>
                ) : displayMode === "owner" ? (
                  <Link to="/shelf" className="card profile-shelf-card">
                    <span className="profile-shelf-card__icon" aria-hidden="true">
                      <Library size={19} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="profile-shelf-card__title">
                        Ваша полка закрыта для просмотра
                      </div>
                      <div className="profile-shelf-card__meta">
                        Откройте её на странице полки, чтобы другие могли
                        заглянуть в гости.
                      </div>
                    </div>
                    <span className="profile-shelf-card__action">
                      Настроить полку →
                    </span>
                  </Link>
                ) : isStaffVisitor ? (
                  <Link
                    to={`/users/${publicUserQuery.data.username}/shelf`}
                    className="card profile-shelf-card"
                  >
                    <span className="profile-shelf-card__icon" aria-hidden="true">
                      <Library size={19} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="profile-shelf-card__title flex flex-wrap items-center gap-2">
                        Книжная полка {publicUserQuery.data.username}
                        <PrivateBadge />
                      </div>
                      <div className="profile-shelf-card__meta">
                        Полка закрыта владельцем — доступно только модерации
                      </div>
                    </div>
                    <span className="profile-shelf-card__action">
                      Смотреть полку →
                    </span>
                  </Link>
                ) : (
                  <div className="card profile-shelf-card profile-shelf-card--locked">
                    <span className="profile-shelf-card__icon" aria-hidden="true">
                      <Library size={19} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="profile-shelf-card__title flex flex-wrap items-center gap-2">
                        Книжная полка {publicUserQuery.data.username}
                        <PrivateBadge />
                      </div>
                      <div className="profile-shelf-card__meta">
                        Полка закрыта владельцем
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Табы */}
            <div className="profile-page__tabs" ref={settingsAnchorRef}>
              <ProfileTabs
                active={activeTab}
                isOwner={displayMode === "owner"}
                onChange={setActiveTab}
                tierListsCount={tierListsTotal}
                achievementsCount={earnedAchievementsCount}
                lastUpdated={lastUpdated}
              />
            </div>

            {/* Контент вкладки */}
            <div className="profile-page__content">
              {activeTab === "overview" && (
                <ProfileOverview
                  mode={displayMode}
                  genres={genres}
                  dna={dna}
                  dnaAxes={dnaAxes}
                  dnaFavoriteBooks={dnaFavoriteBooks}
                  dnaKryptoniteBook={dnaKryptoniteBook}
                  tierLists={tierLists}
                  tierListsLoading={tierListsQuery.isLoading}
                  achievementsSlot={achievementsPreview}
                  achievementsXp={achievementsXp}
                  recentPicksSlot={
                    <ProfileRecentPicks
                      picks={topPicks}
                      isLoading={topPicksLoading}
                      onOpen={handleTierListClick}
                    />
                  }
                  onEditGenres={() => openSettings("genres")}
                  onOpenAchievements={openAchievements}
                  onOpenTierList={handleTierListClick}
                />
              )}
              {activeTab === "tier-lists" && (
                <ProfileTierLists
                  tierLists={tierLists}
                  isLoading={tierListsQuery.isLoading}
                  isOwner={displayMode === "owner"}
                  onOpen={handleTierListClick}
                />
              )}
              {activeTab === "achievements" && achievementsTab}
              {activeTab === "settings" && displayMode === "owner" && ownerUser && (
                <ProfileSettings
                  user={ownerUser}
                  onAvatar={() => setShowAvatarSelector(true)}
                  onRefresh={() => void refreshUser()}
                  initialSection={settingsSection}
                />
              )}
            </div>
          </div>
        </div>
      </DashboardLayout>

      {/* Камера в hero — тот же AvatarSelector, что и в настройках */}
      {showAvatarSelector && ownerUser && (
        <AvatarSelector
          currentAvatar={ownerUser.avatarUrl}
          username={ownerUser.username}
          onSave={handleAvatarSave}
          onClose={() => setShowAvatarSelector(false)}
        />
      )}
    </>
  );
}

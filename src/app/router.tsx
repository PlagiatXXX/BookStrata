import { lazy } from "@/lib/lazy";
import { createBrowserRouter, type RouteObject } from "react-router-dom";
import { installNavigationWave } from "@/ui/navigationWave/routerWave";
import { NAV_WAVE_ENABLED } from "@/ui/navigationWave/wave";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { GuestRoute } from "@/components/GuestRoute";
import { AdminGuard } from "@/components/AdminGuard";
import { RouteErrorBoundary } from "@/components/ErrorBoundary/RouteErrorBoundary";
import AppShell from "./App";

const LandingPage = lazy(() => import("@/pages/LandingPage/LandingPage"));

const DashboardPage = lazy(() => import("@/pages/DashboardPage/DashboardPage"));
const AuthPage = lazy(() => import("@/pages/AuthPage"));
const ForgotPasswordPage = lazy(() => import("@/pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("@/pages/ResetPasswordPage"));
const ProfilePage = lazy(() => import("@/pages/ProfilePage"));
const TemplateLibrary = lazy(
  () => import("@/components/TemplateLibrary/TemplateLibrary"),
);
const CommunityPage = lazy(() => import("@/pages/CommunityPage"));
const ForumPage = lazy(() => import("@/pages/ForumPage"));
const BattleDetailPage = lazy(() => import("@/pages/BattleDetailPage"));
const NewsPage = lazy(() => import("@/pages/NewsPage/NewsPage"));
const AdminNewsPage = lazy(() => import("@/pages/AdminNewsPage/AdminNewsPage"));
const AdminCollectionsPage = lazy(() => import("@/pages/AdminCollectionsPage/AdminCollectionsPage"));
const AdminDashboard = lazy(() => import("@/pages/AdminDashboard/AdminDashboard"));
const AdminDonorsPage = lazy(() => import("@/pages/AdminDonorsPage/AdminDonorsPage"));
const AdminTicketsPage = lazy(() => import("@/pages/AdminTicketsPage/AdminTicketsPage"));
const AdminBattlesPage = lazy(() => import("@/pages/AdminBattlesPage/AdminBattlesPage"));
const AdminFeedbackPage = lazy(() => import("@/pages/AdminFeedbackPage/AdminFeedbackPage"));
const AdminSupportPage = lazy(() => import("@/pages/AdminSupportPage/AdminSupportPage"));
const AdminAnalyticsPage = lazy(() => import("@/pages/AdminAnalyticsPage/AdminAnalyticsPage"));
const AdminUsersPage = lazy(() => import("@/pages/AdminUsersPage/AdminUsersPage"));
const ContactPage = lazy(() => import("@/pages/ContactPage"));
const PricingPage = lazy(() => import("@/pages/PricingPage/PricingPage"));
const PrivacyPage = lazy(() => import("@/pages/PrivacyPage"));
const TermsPage = lazy(() => import("@/pages/TermsPage"));
const CopyrightPage = lazy(() => import("@/pages/CopyrightPage"));
const AboutPage = lazy(() => import("@/pages/AboutPage"));
const FaqPage = lazy(() => import("@/pages/FaqPage/FaqPage"));
const HistoryPage = lazy(() => import("@/pages/HistoryPage"));
const OAuthCallbackPage = lazy(() => import("@/pages/OAuthCallbackPage"));
const UserProfilePage = lazy(() => import("@/pages/UserProfilePage/UserProfilePage"));
const PublicShelfPage = lazy(() => import("@/pages/PublicShelfPage/PublicShelfPage"));
const NotFoundPage = lazy(() => import("@/pages/NotFoundPage/NotFoundPage"));
const CollectionPage = lazy(() => import("@/pages/CollectionPage/CollectionPage"));
const CollectionsPage = lazy(() => import("@/pages/CollectionsPage/CollectionsPage"));
const BookPage = lazy(() => import("@/pages/BookPage/BookPage"));
const SeriesHubPage = lazy(() => import("@/pages/SeriesHubPage"));
const SeriesPage = lazy(() => import("@/pages/SeriesPage"));
const AuthorPage = lazy(() => import("@/pages/AuthorPage"));
const AuthorsPage = lazy(() => import("@/pages/AuthorsPage"));
const RankingsPage = lazy(() => import("@/pages/RankingsPage/RankingsPage"));
const SearchPage = lazy(() => import("@/pages/SearchPage"));
const WhatToReadPage = lazy(() => import("@/pages/WhatToReadPage/WhatToReadPage"));
const TopicPage = lazy(() => import("@/pages/TopicPage"));
const TopicTropePage = lazy(() => import("@/pages/TopicPage/TopicTropePage"));
const BlogPage = lazy(() => import("@/pages/BlogPage/BlogPage"));
const BlogArticlePage = lazy(() => import("@/pages/BlogPage/BlogArticlePage"));
const CelebritiesPage = lazy(() => import("@/pages/CelebritiesPage/CelebritiesPage"));
const CelebrityPage = lazy(() => import("@/pages/CelebrityPage/CelebrityPage"));
const AdminCelebritiesPage = lazy(() => import("@/pages/AdminCelebritiesPage/AdminCelebritiesPage"));
const AdminBooksPage = lazy(() => import("@/pages/AdminBooksPage/AdminBooksPage"));
const AdminRegistryPage = lazy(() => import("@/pages/AdminRegistryPage/AdminRegistryPage"));
const AdminSeriesPage = lazy(() => import("@/pages/AdminSeriesPage"));
const AdminAuthorsPage = lazy(() => import("@/pages/AdminAuthorsPage/AdminAuthorsPage"));
const AdminSubscriptionsPage = lazy(() => import("@/pages/AdminSubscriptionsPage"));
const ReadingDnaPage = lazy(() => import("@/pages/ReadingDnaPage"));

// Lazy loading for the DnD-heavy editor page
const TierListEditorPage = lazy(() => import("@/pages/TierListEditorPage/TierEditorPage"));
const ShelfPage = lazy(() => import("@/pages/ShelfPage/ShelfPage"));
const appRoutes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { path: "/", element: <LandingPage /> },
      {
        element: <GuestRoute />,
        children: [
          { path: "/auth", element: <AuthPage /> },
          { path: "/forgot-password", element: <ForgotPasswordPage /> },
          { path: "/reset-password", element: <ResetPasswordPage /> },
        ],
      },
      { path: "/privacy", element: <PrivacyPage /> },
      { path: "/terms", element: <TermsPage /> },
      { path: "/copyright", element: <CopyrightPage /> },
      { path: "/about", element: <AboutPage /> },
      { path: "/faq", element: <FaqPage /> },
      { path: "/history", element: <HistoryPage /> },
      { path: "/oauth/callback", element: <OAuthCallbackPage /> },
      { path: "/contact", element: <ContactPage /> },
      { path: "/pricing", element: <PricingPage /> },
      { path: "/rankings", element: <RankingsPage /> },
      { path: "/search", element: <SearchPage /> },
      { path: "/what-to-read", element: <WhatToReadPage /> },
      { path: "/blog", element: <BlogPage /> },
      { path: "/blog/:slug", element: <BlogArticlePage /> },
      { path: "/topics/:slug", element: <TopicPage /> },
      { path: "/topics/:slug/:trope", element: <TopicTropePage /> },
      { path: "/collections", element: <CollectionsPage /> },
      { path: "/collections/:slug", element: <CollectionPage /> },
      { path: "/books/:slug", element: <BookPage /> },
      { path: "/series", element: <SeriesHubPage /> },
      { path: "/series/:slug", element: <SeriesPage /> },
      { path: "/authors", element: <AuthorsPage /> },
      { path: "/authors/:slug", element: <AuthorPage /> },
      { path: "/tier-lists/:id", element: <TierListEditorPage /> },
      { path: "/templates", element: <TemplateLibrary /> },
      { path: "/shelf", element: <ShelfPage /> },
      { path: "/community", element: <CommunityPage /> },
      { path: "/celebrities", element: <CelebritiesPage /> },
      { path: "/celebrities/:slug", element: <CelebrityPage /> },
      { path: "/forum", element: <ForumPage /> },
      { path: "/forum/battles/:id", element: <BattleDetailPage /> },
      { path: "/news/:id", element: <NewsPage /> },
      // Публичный профиль пользователя — доступен всем, в т.ч. неавторизованным
      { path: "/users/:id", element: <UserProfilePage /> },
      { path: "/users/:username/shelf", element: <PublicShelfPage /> },
      {
        element: <ProtectedRoute />,
        children: [
          { path: "/dashboard", element: <DashboardPage /> },
          { path: "/profile", element: <ProfilePage /> },
        ],
      },
      {
        path: "/admin",
        element: (
          <AdminGuard>
            <AdminDashboard />
          </AdminGuard>
        ),
      },
      {
        path: "/reading-dna",
        element: <ReadingDnaPage />,
      },
      {
        path: "/reading-dna/duel",
        element: <ReadingDnaPage />,
      },
      {
        path: "/admin/news",
        element: (
          <AdminGuard>
            <AdminNewsPage />
          </AdminGuard>
        ),
      },
      {
        path: "/admin/collections",
        element: (
          <AdminGuard>
            <AdminCollectionsPage />
          </AdminGuard>
        ),
      },
      {
        path: "/admin/books",
        element: (
          <AdminGuard>
            <AdminBooksPage />
          </AdminGuard>
        ),
      },
      {
        path: "/admin/minjust",
        element: (
          <AdminGuard>
            <AdminRegistryPage />
          </AdminGuard>
        ),
      },
      {
        path: "/admin/series",
        element: (
          <AdminGuard>
            <AdminSeriesPage />
          </AdminGuard>
        ),
      },
      {
        path: "/admin/celebrities",
        element: (
          <AdminGuard>
            <AdminCelebritiesPage />
          </AdminGuard>
        ),
      },
      {
        path: "/admin/authors",
        element: (
          <AdminGuard>
            <AdminAuthorsPage />
          </AdminGuard>
        ),
      },
      {
        path: "/admin/subscriptions",
        element: (
          <AdminGuard>
            <AdminSubscriptionsPage />
          </AdminGuard>
        ),
      },
      {
        path: "/admin/users",
        element: (
          <AdminGuard>
            <AdminUsersPage />
          </AdminGuard>
        ),
      },
      {
        path: "/admin/donors",
        element: (
          <AdminGuard>
            <AdminDonorsPage />
          </AdminGuard>
        ),
      },
      {
        path: "/admin/tickets",
        element: (
          <AdminGuard>
            <AdminTicketsPage />
          </AdminGuard>
        ),
      },
      {
        path: "/admin/battles",
        element: (
          <AdminGuard>
            <AdminBattlesPage />
          </AdminGuard>
        ),
      },
      {
        path: "/admin/feedback",
        element: (
          <AdminGuard>
            <AdminFeedbackPage />
          </AdminGuard>
        ),
      },
      {
        path: "/admin/support",
        element: (
          <AdminGuard>
            <AdminSupportPage />
          </AdminGuard>
        ),
      },
      {
        path: "/admin/analytics",
        element: (
          <AdminGuard>
            <AdminAnalyticsPage />
          </AdminGuard>
        ),
      },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
];

// errorElement на корне: ошибки рендера любого маршрута (включая AppShell)
// попадают в RouteErrorBoundary — Sentry + понятная страница вместо сырого стека.
export const router = createBrowserRouter([
  { errorElement: <RouteErrorBoundary />, children: appRoutes },
]);

if (NAV_WAVE_ENABLED) {
  const dispose = installNavigationWave(router);
  import.meta.hot?.dispose(dispose);
}

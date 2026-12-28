import { Suspense, lazy, use, useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { Outlet, ScrollRestoration, useLocation } from "react-router-dom";
import { Toaster } from "sileo";
import { RouteLoadingFallback } from "./RouteLoadingFallback";
import { AchievementNotification } from "@/components/AchievementNotification/AchievementNotification";
import { useAchievementNotifications } from "@/hooks/useAchievementNotifications";
import { useAnalyticsTracker } from "@/hooks/useAnalyticsTracker";
import { usePresence } from "@/hooks/usePresence";
import { SessionExpiredOverlay } from "@/components/SessionExpiredOverlay";
import { DustOverlay } from "@/components/DustDelete";
const SupportWidget = lazy(() => import("@/components/SupportWidget").then((m) => ({ default: m.SupportWidget })));
import { useAuth } from "@/hooks/useAuthContext";
import { PromptSurface } from "@/prompts/PromptSurface";
import { usePromptOrchestrator } from "@/prompts/PromptProvider";
import { restoreBookReturnScroll } from "@/utils/bookNavigation";
import { AppProviders } from "./AppProviders";
import { NAV_WAVE_ENABLED, getWaveLoadingHold, subscribeToWaveLoading, wavePageReady } from "@/ui/navigationWave/wave";
import "../styles/sileo-custom.css";

function WaveCommit({ pathname, loading = false }: { pathname: string; loading?: boolean }) {
  const hold = useSyncExternalStore(subscribeToWaveLoading, getWaveLoadingHold);
  useLayoutEffect(() => wavePageReady(pathname, loading), [pathname, loading]);
  // Если волна уже открыла индикатор, Suspense сохраняет его до конца эффекта.
  if (!loading && hold?.path === pathname) use(hold.until);
  return null;
}

/** Внутренний контент, рендерится внутри AppProviders — хуки зависящие от AuthProvider безопасны */
function AppShellInner() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const { pathname } = useLocation();
  // Без ближайшего Suspense React оставит готовый HTML в #root до первого
  // commit. При восстановлении сессии не задерживаем запуск AuthProvider.
  const [hasLandingSnapshot] = useState(() =>
    pathname === "/" && !isAuthLoading && !!document.querySelector("#root > main > .lp-root")
  );
  const { newAchievement, clearNotification } = useAchievementNotifications();
  const { openNow } = usePromptOrchestrator();
  useAnalyticsTracker();
  usePresence({ pathname, userId: user?.userId, isAuthLoading });

  const page = <main><Outlet />{NAV_WAVE_ENABLED && <WaveCommit pathname={pathname} />}</main>;
  const loading = <><RouteLoadingFallback />{NAV_WAVE_ENABLED && <WaveCommit pathname={pathname} loading />}</>;
  return (
    <>
      {hasLandingSnapshot && pathname === "/" ? page : (
        <Suspense fallback={loading}>{page}</Suspense>
      )}
      <ScrollRestoration />
      <Toaster position="top-center" theme="system" />
      <DustOverlay />
      <SessionExpiredOverlay />
      <AchievementNotification
        achievement={newAchievement}
        onClose={clearNotification}
      />
      <PromptSurface />
      <Suspense fallback={null}>
        <SupportWidget onOpenFeedbackSurvey={() => openNow("site_feedback")} />
      </Suspense>
    </>
  );
}

function AppShell() {
  const { pathname } = useLocation();

  useEffect(() => {
    const path = `${pathname}${window.location.search}`;
    // setTimeout(0) ensures this runs AFTER React Router's ScrollRestoration
    // which processes popstate synchronously. Without it, our restore fires
    // first and RR overwrites it with its own (wrong) position.
    let cleanupRestore: (() => void) | null = null;
    let frameId = 0;
    const timer = setTimeout(() => {
      frameId = requestAnimationFrame(() => {
        cleanupRestore = restoreBookReturnScroll(path);
      });
    }, 0);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frameId);
      cleanupRestore?.();
    };
  }, [pathname]);

  return (
    <AppProviders>
      <AppShellInner />
    </AppProviders>
  );
}
export default AppShell;

import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuthContext";
import { getSessionContext } from "@/lib/analyticsIdentity";
import {
  classifyIntentSurveySource,
  isKnownBotUserAgent,
} from "@/lib/bookIntentSurvey";
import { hasUserCompletedDna } from "./dnaStatus";
import { readSessionPromptState } from "./storage";
import type { PromptContext } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

export function computeScrollPercent(): number {
  if (typeof window === "undefined") return 0;
  const doc = document.documentElement;
  const max = doc.scrollHeight - window.innerHeight;
  if (max <= 0) return 100;
  return Math.min(100, Math.max(0, (window.scrollY / max) * 100));
}

export function usePromptContext(): PromptContext {
  const { pathname } = useLocation();
  const { user, isLoading } = useAuth();
  const [sessionContext] = useState(getSessionContext);
  const [, setTick] = useState(0);
  const activeSecondsRef = useRef(0);
  const scrollPercentRef = useRef(0);
  const visitedPagesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    visitedPagesRef.current.add(pathname);
    scrollPercentRef.current = computeScrollPercent();
    setTick((tick) => tick + 1);
  }, [pathname]);

  useEffect(() => {
    const handleScroll = () => {
      scrollPercentRef.current = computeScrollPercent();
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });

    const interval = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      activeSecondsRef.current += 1;
      scrollPercentRef.current = computeScrollPercent();
      setTick((tick) => tick + 1);
    }, 1000);

    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.clearInterval(interval);
    };
  }, []);

  // eslint-disable-next-line react-hooks/purity -- контексту промптов нужен актуальный timestamp для кулдаунов
  const now = Date.now();
  const sourceGroup = sessionContext.internalNavigation
    ? "excluded"
    : classifyIntentSurveySource(sessionContext.referrer);
  const userAgent =
    typeof navigator === "undefined" ? "" : navigator.userAgent;

  return {
    now,
    pathname,
    landingPath: sessionContext.landingPath,
    sourceGroup,
    internalNavigation: sessionContext.internalNavigation,
    isAuthenticated: Boolean(user),
    isAuthLoading: isLoading,
    isTabVisible:
      typeof document === "undefined"
        ? true
        : document.visibilityState !== "hidden",
    hasOpenDialog:
      typeof document === "undefined"
        ? false
        : Boolean(
            document.querySelector('[role="dialog"][aria-modal="true"]'),
          ),
    isBot: isKnownBotUserAgent(userAgent),
    isPrerender:
      typeof window !== "undefined" && Boolean(window.__PRERENDER__),
    sessionUsed: readSessionPromptState() !== null,
    visitedPages: visitedPagesRef.current.size,
    accountAgeDays: user?.createdAt
      ? Math.floor((now - new Date(user.createdAt).getTime()) / DAY_MS)
      : null,
    activeSeconds: activeSecondsRef.current,
    scrollPercent: scrollPercentRef.current,
    dnaCompleted: hasUserCompletedDna(user?.userId ?? null),
    feedbackDismissedAtServer: user?.feedbackDismissedAt
      ? new Date(user.feedbackDismissedAt).getTime()
      : null,
    userAgent,
    webdriver:
      typeof navigator !== "undefined" && Boolean(navigator.webdriver),
    isInputFocused:
      typeof document !== "undefined" &&
      ["INPUT", "TEXTAREA"].includes(
        document.activeElement?.tagName ?? "",
      ),
  };
}

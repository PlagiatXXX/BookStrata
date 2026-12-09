import { useCallback, useEffect, useState } from "react";

export type LandingTheme = "paper" | "night" | "newyear";

export const LANDING_THEMES: LandingTheme[] = ["paper", "night", "newyear"];

const STORAGE_KEY = "bs-landing-theme";

/** Фон темы — для body (overscroll) и meta theme-color */
const BG: Record<LandingTheme, string> = {
  paper: "#f3ead8",
  night: "#0d121c",
  newyear: "#0b1a17",
};

function isTheme(value: unknown): value is LandingTheme {
  return typeof value === "string" && (LANDING_THEMES as string[]).includes(value);
}

function readInitialTheme(): LandingTheme {
  if (typeof window === "undefined") return "newyear";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (isTheme(saved)) return saved;
  } catch {
    /* приватный режим — игнорируем */
  }
  return "newyear";
}

/**
 * Тема лендинга: «Бумага», «Ночь», «Новый год».
 * Явный выбор сохраняется в localStorage, по умолчанию — новогодняя тема.
 * Действует только внутри лендинга (data-theme на .lp-root).
 */
export function useLandingTheme() {
  const [theme, setThemeState] = useState<LandingTheme>(readInitialTheme);

  const setTheme = useCallback((next: LandingTheme) => {
    setThemeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const body = document.body;
    const prevBg = body.style.backgroundColor;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const prevMeta = meta?.content;
    body.style.backgroundColor = BG[theme];
    if (meta) meta.content = BG[theme];
    return () => {
      body.style.backgroundColor = prevBg;
      if (meta && prevMeta) meta.content = prevMeta;
    };
  }, [theme]);

  return { theme, setTheme };
}

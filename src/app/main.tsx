import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "react-router-dom";
import "../styles/globals.css";
import { router } from "./router";
import { initYandexMetrika } from "../lib/ym";
import { AppErrorBoundary } from "../components/ErrorBoundary/AppErrorBoundary";
import { removeCacheBustParam } from "../lib/lazy";
import { initWebVitals } from "../lib/webVitals";
import { scheduleSentryInit } from "../lib/sentry";

// Бесшовная очистка служебного параметра ?__bust=... из адресной строки после перезагрузки
if (typeof window !== "undefined" && window.location.search.includes("__bust")) {
  const cleanUrl = removeCacheBustParam(window.location.href);
  if (cleanUrl !== window.location.href) {
    window.history.replaceState(null, "", cleanUrl);
  }
}

// Sentry — инициализируется после первого взаимодействия пользователя
// (или через 15 секунд), чтобы бандл ~440 КБ не конкурировал с LCP.
if (typeof window !== "undefined") {
  scheduleSentryInit();
}

// Яндекс.Метрика — lazy init (внедряет скрипт асинхронно)
initYandexMetrika();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </AppErrorBoundary>
  </React.StrictMode>
);

// RUM: сбор Core Web Vitals (LCP/INP/CLS) у реальных пользователей.
// Регистрируем рано, чтобы не пропустить LCP; сама отправка идёт через
// батч-очередь аналитики (keepalive), не конкурируя с отрисовкой.
if (typeof window !== "undefined" && !window.__PRERENDER__) {
  initWebVitals();
}

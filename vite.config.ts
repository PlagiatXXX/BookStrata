import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
// @ts-expect-error — нет типов, это JS-файл
import sri from "./scripts/sri-plugin.mjs";

/**
 * Куда dev-сервер проксирует /api и /uploads. По умолчанию — локальный бэкенд.
 * Для визуальной проверки страницы с продовыми данными (только чтение!):
 *   VITE_DEV_PROXY_TARGET=https://bookstrata.ru npm run dev
 */
const devProxyTarget = process.env.VITE_DEV_PROXY_TARGET || "http://localhost:8080";
const allowedDevHosts = (process.env.VITE_ALLOWED_HOSTS ?? "")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean);

/** Общие прокси для dev и preview: `vite preview` не читает server.proxy. */
const proxy = {
  "/api": {
    target: devProxyTarget,
    changeOrigin: true,
  },
  "/uploads": {
    target: devProxyTarget,
    changeOrigin: true,
  },
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react({
      babel: {
        plugins: ["babel-plugin-react-compiler"],
      },
    }),
    tailwindcss(),
    // Subresource Integrity — защита от битого кеша.
    // Если файл повреждён, хеш не совпадёт, браузер сам перезапросит его.
    // crossorigin добавляется ТОЛЬКО для кросс-оригинных ресурсов (Google Fonts и т.п.),
    // чтобы не требовать CORS-заголовков от nginx для статики и не ломать prerender.
    sri({ publicPath: "/" }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  server: {
    ...(allowedDevHosts.length > 0 ? { allowedHosts: allowedDevHosts } : {}),
    proxy,
  },
  preview: {
    proxy,
  },
  build: {
    sourcemap: false,
    reportCompressedSize: false,
    minify: "esbuild",
    target: "es2022",
    rollupOptions: {
      output: {
        manualChunks: {
          "react-vendor": ["react", "react-dom", "react-router-dom"],
          "query-vendor": ["@tanstack/react-query"],
          "motion-vendor": ["motion"],
          "sileo-vendor": ["sileo"],
          "sentry-vendor": ["@sentry/browser"],
          "dnd-vendor": ["@dnd-kit/core", "@dnd-kit/sortable", "@dnd-kit/utilities", "@dnd-kit/modifiers"],
        },
      },
    },
    chunkSizeWarningLimit: 500,
  },
});

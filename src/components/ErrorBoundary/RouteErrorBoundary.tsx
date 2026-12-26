import { useEffect, useMemo, useState } from "react";
import { useRouteError } from "react-router-dom";
import { FallbackErrorPage } from "./FallbackErrorPage";
import { whenSentryReady } from "@/lib/sentry";
import { handleChunkLoadError } from "@/lib/lazy";

/** Приводит ошибку из error boundary роутера к Error. */
function normalizeRouteError(error: unknown): Error {
  if (error instanceof Error) return error;
  if (typeof error === "string") return new Error(error);
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
  ) {
    return new Error((error as { message: string }).message);
  }
  return new Error("Произошла непредвиденная ошибка");
}

/**
 * errorElement для React Router.
 *
 * Ловит ошибки рендера маршрутов (вместо стандартного экрана React Router
 * с сырым стеком), отправляет их в Sentry и показывает FallbackErrorPage.
 * Ошибки загрузки чанков дополнительно прогоняются через общий
 * handleChunkLoadError (reload с cache-busting).
 */
export function RouteErrorBoundary() {
  const routeError = useRouteError();
  const error = useMemo(() => normalizeRouteError(routeError), [routeError]);
  const [eventId, setEventId] = useState<string | null>(null);

  useEffect(() => {
    handleChunkLoadError(error);

    whenSentryReady((Sentry) => {
      Sentry.withScope((scope) => {
        scope.setTag("boundary", "route");
        scope.setExtra("path", window.location.pathname);
        const id = Sentry.captureException(error);
        if (typeof id === "string" && id) {
          setEventId(id);
        }
      });
    });
  }, [error]);

  // У errorElement роутера нет своего состояния для сброса:
  // FallbackErrorPage сам перезагружает страницу на "/" после resetError.
  const resetError = () => {};

  return (
    <FallbackErrorPage
      error={error}
      componentStack={null}
      eventId={eventId}
      resetError={resetError}
    />
  );
}

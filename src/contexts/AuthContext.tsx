import React, { useState, useCallback, useRef, type ReactNode } from "react";
import type { User } from "@/types/auth";
import { AuthContext, type AuthContextType } from "./auth.context";
import {
  getAuthToken,
  removeAuthToken,
  refreshAccessToken,
  apiLogout,
  hasSession,
} from "@/lib/authApi";
import { apiGetMe } from "@/lib/userApi";
import { claimReadingDna } from "@/lib/readingDnaApi";
import { getDnaGuestToken, clearDnaGuestToken } from "@/pages/ReadingDnaPage/utils/dnaStorage";
import { ApiRequestError } from "@/lib/api-client";
import { clearEditorCopies } from "@/lib/editorialRecovery";
import { createLogger } from "@/lib/logger";

export { AuthContext, type AuthContextType };

// Контекстный логгер для Auth
const authLogger = createLogger("Auth", { color: "blue" });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(() => hasSession());
  const refreshUserDataRef = useRef<(() => void) | null>(null);
  const previousEditor = useRef<number | null>(null);
  const editorId = user?.role === "admin" ? user.userId : null;
  React.useEffect(() => {
    const prior = previousEditor.current;
    previousEditor.current = editorId;
    if (prior !== null && prior !== editorId) {
      void clearEditorCopies(prior).catch(() => authLogger.warn("Не удалось удалить локальные копии редактора"));
    }
  }, [editorId]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapApiUserToAuthUser = (fullUserData: any): User => ({
    userId: fullUserData.id,
    username: fullUserData.username,
    livelibUsername: fullUserData.livelibUsername ?? null,
    avatarUrl: fullUserData.avatarUrl,
    role: fullUserData.role || "user",
    feedbackDismissedAt: fullUserData.feedbackDismissedAt ?? null,
    createdAt: fullUserData.createdAt,
  });

  const fetchUser = useCallback(
    async (force = false, options: { silent?: boolean } = {}) => {
      const token = getAuthToken();
      if (!token) {
        setUser(null);
        if (!options.silent) setIsLoading(false);
        return;
      }

      if (!options.silent) setIsLoading(true);

      try {
      authLogger.info(`Fetching user profile (force=${force})`);
      const fullUserData = await apiGetMe();
      setUser(mapApiUserToAuthUser(fullUserData));
      authLogger.debug(
        `User data fetched: id=${fullUserData.id} username=${fullUserData.username}`,
      );
      const pendingDnaGuestToken = getDnaGuestToken();
      if (pendingDnaGuestToken) {
        claimReadingDna(pendingDnaGuestToken)
          .then((res) => {
            if (res?.dna) {
              window.dispatchEvent(
                new CustomEvent("reading-dna-claimed", { detail: res.dna }),
              );
            }
          })
          .catch(() => {
            // Билет мог быть уже привязан или не найден — не блокируем вход
          })
          .finally(() => {
            clearDnaGuestToken();
          });
      }
    } catch (err) {
      authLogger.warn("Failed to fetch user profile", {
        error: err instanceof Error ? err.message : String(err),
      });
      // Сбрасываем сессию при ошибке авторизации или если refresh-токен
      // ссылается на пользователя, которого больше нет в базе (404).
      // При 429 (rate limit) или сетевых ошибках токен остаётся валидным —
      // иначе удаление токена превращает временный rate-limit в каскад 401.
      const isUnauthorized =
        err instanceof ApiRequestError && err.status === 401;
      const isUserMissing =
        err instanceof ApiRequestError && err.status === 404;
      if (isUnauthorized || isUserMissing) {
        setUser(null);
        removeAuthToken();
        if (isUserMissing) {
          await apiLogout();
        }
      }
    }
    if (!options.silent) setIsLoading(false);
  }, []);

  const refreshUser = useCallback(
    async (options?: { silent?: boolean }) => {
      authLogger.info("Refresh user called");
      await fetchUser(true, options);
    },
    [fetchUser],
  );

  /** Установить пользователя напрямую из данных ответа API.
   *  Используется после регистрации/входа чтобы мгновенно сделать isAuthenticated=true
   *  и избежать гонки: ProtectedRoute рендерится до завершения apiGetMe().
   *  После оптимистичной установки запускаем fetchUser, чтобы получить полные данные
   *  (avatarUrl, актуальная роль и т.д.) — токен к этому моменту уже установлен. */
  const loginWithData = useCallback(
    (data: { userId: number; username: string; role?: string }) => {
      authLogger.info("Login with data (optimistic)", {
        userId: data.userId,
        username: data.username,
      });
      setUser({
        userId: data.userId,
        username: data.username,
        role: data.role || "user",
      });
      setIsLoading(false);
      // Загружаем полные данные пользователя (avatar, роль) — токен уже в памяти
      fetchUser(true);
    },
    [fetchUser],
  );

  React.useEffect(() => {
    refreshUserDataRef.current = refreshUser;
  }, [refreshUser]);

  const handleAuthTokenChanged = useCallback(() => {
    // Обновляем данные пользователя при смене токена (logout, обновление профиля).
    // Не вызываем fetchUser если уже идёт загрузка — чтобы не плодить параллельные apiGetMe().
    fetchUser(true);
  }, [fetchUser]);

  const handleAvatarUpdated = useCallback(() => {
    authLogger.info("Avatar updated event received, refreshing user data");
    refreshUser();
  }, [refreshUser]);

  React.useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      // При старте access-токен хранится только в памяти.
      // Если его нет — пробуем восстановить сессию через refresh-токен (HttpOnly cookie).
      // Предварительно проверяем флаг сессии, чтобы не делать лишний 401-запрос
      // для новых посетителей, у которых никогда не было сессии.
      if (!getAuthToken() && hasSession()) {
        try {
          authLogger.info("Сессия не найдена в памяти, пробуем refresh");
          await refreshAccessToken();
        } catch {
          authLogger.info("Refresh не удался — пользователь не авторизован");
        }
      }

      if (isMounted) {
        await fetchUser();
      }
    };

    restoreSession();

    window.addEventListener("auth-token-changed", handleAuthTokenChanged);
    window.addEventListener(
      "avatar-updated",
      handleAvatarUpdated as EventListener,
    );

    return () => {
      isMounted = false;
      window.removeEventListener("auth-token-changed", handleAuthTokenChanged);
      window.removeEventListener(
        "avatar-updated",
        handleAvatarUpdated as EventListener,
      );
    };
  }, [fetchUser, handleAuthTokenChanged, handleAvatarUpdated]);

  function logout() {
    authLogger.info("User logout");
    apiLogout();
    setUser(null);
    removeAuthToken();
  }

  const value: AuthContextType = {
    user,
    isLoading,
    isAuthenticated: !!user,
    logout,
    refreshUser,
    loginWithData,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

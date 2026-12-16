import { useCallback, useEffect, useState } from "react";

/**
 * Бэкенд ставит setnx-лок на username при forceRefresh на 5 минут:
 * повторное «Обновить» раньше возвращает 429. Держим тот же кулдаун
 * на фронте, чтобы не ловить ошибку и показать пользователю остаток времени.
 */
export const LIVELIB_REFRESH_COOLDOWN_MS = 5 * 60 * 1000;

export function formatCooldown(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function useLiveLibRefreshCooldown() {
  const [availableAt, setAvailableAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (availableAt === null) return;
    const timer = setInterval(() => {
      const current = Date.now();
      if (current >= availableAt) {
        setAvailableAt(null);
      } else {
        setNow(current);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [availableAt]);

  const startCooldown = useCallback(() => {
    const current = Date.now();
    setNow(current);
    setAvailableAt(current + LIVELIB_REFRESH_COOLDOWN_MS);
  }, []);

  const remainingMs = availableAt !== null ? Math.max(0, availableAt - now) : 0;
  return { remainingMs, startCooldown, isCoolingDown: remainingMs > 0 };
}

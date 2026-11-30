/**
 * Отдаёт управление браузеру, чтобы он успел отрисовать кадр (визуальный отклик)
 * до продолжения тяжёлой синхронной работы. Это снижает INP (Interaction to Next Paint).
 *
 * Использует scheduler.yield() (Chrome 115+), с запасным вариантом на setTimeout(0)
 * для браузеров без поддержки (см. статью про Core Web Vitals 2026).
 *
 * Вызов безопасно игнорировать в тестах/SSR: при отсутствии window возвращает
 * разрешённый промис.
 */
export async function yieldToBrowser(): Promise<void> {
  if (typeof window === "undefined") return;
  const scheduler = (window as unknown as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (scheduler && typeof scheduler.yield === "function") {
    try {
      await scheduler.yield();
      return;
    } catch {
      // fall through to setTimeout
    }
  }
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

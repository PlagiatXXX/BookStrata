/**
 * «Книга летит на полку»: копия обложки летит дугой в кнопку «Полка» в шапке,
 * кнопка подпрыгивает. Чистый Web Animations API — без зависимостей и без ре-рендеров.
 *
 * Цели — существующая кнопка «Полка» в Header.tsx (data-analytics="nav.main.shelf",
 * десктоп) и кнопка «Полка» в MobileBottomNav (data-analytics="nav.mobile.shelf",
 * мобильная навигация): findVisibleTarget выберет видимую из них.
 * Если кнопки не видно или включён prefers-reduced-motion —
 * анимация пропускается, а пульс шапки из BookshelfContext всё равно срабатывает.
 */

const SHELF_TARGET_SELECTOR = '[data-analytics="nav.main.shelf"], [data-analytics="nav.mobile.shelf"]';
const FLIGHT_MS = 780;

function prefersReducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

function findVisibleTarget(): HTMLElement | null {
  const candidates = document.querySelectorAll<HTMLElement>(SHELF_TARGET_SELECTOR);
  for (const el of candidates) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return el;
  }
  return null;
}

export function flyToShelf(source: HTMLElement | null | undefined): void {
  if (typeof window === "undefined" || !source) return;
  if (prefersReducedMotion()) return;

  const target = findVisibleTarget();
  if (!target) return;

  const from = source.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  if (from.width === 0 || from.height === 0) return;

  const img = source instanceof HTMLImageElement ? source : source.querySelector("img");
  const imageSrc = img?.currentSrc || img?.src || "";

  const ghost = document.createElement(imageSrc ? "img" : "div");
  if (ghost instanceof HTMLImageElement) {
    ghost.src = imageSrc;
    ghost.alt = "";
    ghost.decoding = "async";
  }
  ghost.setAttribute("aria-hidden", "true");
  Object.assign(ghost.style, {
    position: "fixed",
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
    objectFit: "cover",
    borderRadius: "8px",
    zIndex: "9999",
    pointerEvents: "none",
    background: imageSrc ? "transparent" : "linear-gradient(135deg,#00dbe9,#bd00ff)",
    boxShadow: "0 0 18px rgba(0,219,233,.55), 0 14px 40px rgba(0,0,0,.5)",
    transformOrigin: "center center",
    willChange: "transform, opacity",
  } satisfies Partial<CSSStyleDeclaration>);
  document.body.appendChild(ghost);

  // Старые браузеры / happy-dom без Web Animations API: призрак не должен висеть
  if (typeof ghost.animate !== "function") {
    ghost.remove();
    return;
  }

  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const endScale = Math.max(0.08, Math.min(0.35, 26 / from.width));
  // Вершина дуги — чуть выше старта и цели, чтобы полёт читался как бросок
  const lift = Math.min(140, Math.abs(dx) * 0.25 + 60);

  const cleanup = () => ghost.remove();
  // Страховка запланирована ДО animate: синхронный бросок не должен оставлять призрака;
  // сам полёт — декоративный, flyToShelf никогда не бросает (вызывающий код добавляет книгу после)
  window.setTimeout(cleanup, FLIGHT_MS + 600);

  let flight: Animation;
  try {
    flight = ghost.animate(
      [
        { transform: "translate(0px, 0px) scale(1) rotate(0deg)", opacity: 1 },
        {
          transform: `translate(${dx * 0.4}px, ${dy * 0.4 - lift}px) scale(${0.55 + endScale}) rotate(-10deg)`,
          opacity: 1,
          offset: 0.45,
        },
        { transform: `translate(${dx}px, ${dy}px) scale(${endScale}) rotate(8deg)`, opacity: 0.15 },
      ],
      { duration: FLIGHT_MS, easing: "cubic-bezier(.55,0,.35,1)", fill: "forwards" },
    );
  } catch {
    cleanup();
    return;
  }

  flight.onfinish = () => {
    cleanup();
    try {
      if (typeof target.animate === "function") {
        target.animate(
          [
            { transform: "scale(1)" },
            { transform: "scale(1.16) rotate(-3deg)" },
            { transform: "scale(0.96)" },
            { transform: "scale(1)" },
          ],
          { duration: 420, easing: "cubic-bezier(.3,1.6,.5,1)" },
        );
      }
    } catch {
      // подпрыгивание цели — декорация, ошибка не должна всплывать из onfinish
    }
  };
  flight.oncancel = cleanup;
}

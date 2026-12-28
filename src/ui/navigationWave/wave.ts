import { prepareDust } from "./particles";
import waveCss from "./wave.css?inline";

export const NAV_WAVE_ENABLED = import.meta.env.VITE_NAV_WAVE !== "0";

const DURATION = 600;
const COMMIT_LIMIT = 250;
// Холодный чанк может успеть отрисоваться после задержки Suspense (~300 мс).
const LOADING_GRACE = 450;

type LoadingHold = { path: string; until: Promise<void> };
let loadingHold: LoadingHold | undefined;
const loadingListeners = new Set<() => void>();
let active: { stop: () => void; commit: (path: string, loading: boolean) => void } | undefined;

export function getWaveLoadingHold() {
  return loadingHold;
}

export function subscribeToWaveLoading(listener: () => void) {
  loadingListeners.add(listener);
  return () => { loadingListeners.delete(listener); };
}

function setLoadingHold(hold?: LoadingHold) {
  loadingHold = hold;
  loadingListeners.forEach(listener => listener());
}

export function wavePageReady(path: string, loading = false) {
  active?.commit(path, loading);
}

/** true — навигация передана браузеру. navigate возвращает false, если нового кадра не будет. */
export function startWave(event: MouseEvent, navigate: () => boolean | void, onCancel?: () => void): boolean {
  if (!NAV_WAVE_ENABLED) return false;
  active?.stop();
  if (!document.startViewTransition || !event.detail || event.button !== 0 ||
      event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !CSS.supports("mask-composite", "intersect")) return false;

  // Пропускаем захват страницы и подготовку частиц только при известных ограничениях.
  const cores = navigator.hardwareConcurrency;
  const memory = "deviceMemory" in navigator ? navigator.deviceMemory : undefined;
  if ((cores > 0 && cores <= 2) || (typeof memory === "number" && memory > 0 && memory <= 2)) {
    return false;
  }

  const root = document.documentElement;
  const style = document.createElement("style");
  const canvas = document.createElement("canvas");
  const { clientX, clientY } = event;
  const controller = new AbortController();
  const { signal } = controller;
  let transition: ViewTransition | undefined;
  let frame = 0;
  let timeout: number | undefined;
  let release: (() => void) | undefined;
  let releaseLoading: (() => void) | undefined;
  let committedPath: string | undefined;
  let navigationCancelled = false;

  function cleanup() {
    if (signal.aborted) return;
    controller.abort();
    active = undefined;
    window.clearTimeout(timeout);
    release?.();
    if (releaseLoading) {
      setLoadingHold(undefined);
      releaseLoading();
    }
    cancelAnimationFrame(frame);
    canvas.remove();
    style.remove();
    root.style.removeProperty("--wave-origin");
    root.style.removeProperty("--wave-duration");
  }

  function stop() {
    transition?.skipTransition();
    cleanup();
  }

  function onHistoryNavigation() {
    navigationCancelled = true;
    stop();
  }

  function finish() {
    window.removeEventListener("popstate", onHistoryNavigation, true);
    cleanup();
  }

  try {
    const paint = prepareDust(canvas, clientX, clientY);
    if (!paint) return false;
    canvas.dataset.navWave = "";
    canvas.setAttribute("aria-hidden", "true");
    style.textContent = waveCss;
    root.style.setProperty("--wave-origin", `${clientX}px ${clientY}px`);
    root.style.setProperty("--wave-duration", `${DURATION}ms`);
    document.head.append(style);
    active = {
      stop,
      commit(path, loading) {
        if (committedPath && path !== committedPath) return stop();
        if (!release || (loading && path === committedPath)) return;
        committedPath = path;
        window.clearTimeout(timeout);
        if (loading) {
          timeout = window.setTimeout(() => {
            const until = new Promise<void>(resolve => { releaseLoading = resolve; });
            setLoadingHold({ path, until });
            release?.();
            release = undefined;
          }, LOADING_GRACE);
        } else {
          release();
          release = undefined;
        }
      },
    };

    transition = document.startViewTransition(() => {
      // Прерывание эффекта не отменяет клик, если пользователь не ушёл через историю.
      if (navigationCancelled) return onCancel?.();
      if (signal.aborted) {
        navigate();
        return;
      }
      document.body.append(canvas);
      const committed = new Promise<void>(resolve => { release = resolve; });
      timeout = window.setTimeout(stop, COMMIT_LIMIT);
      if (navigate() === false) stop();
      return committed;
    });

    const options = { signal, capture: true, passive: true };
    // Прерываем по вводу, не по scroll: событие от ScrollRestoration может прийти после ready.
    for (const name of ["wheel", "touchmove", "pointerdown", "keydown", "resize"]) {
      window.addEventListener(name, stop, options);
    }
    // skipTransition() всё равно вызовет update; Back должен иметь приоритет и в этом окне.
    window.addEventListener("popstate", onHistoryNavigation, true);
    document.addEventListener("visibilitychange", stop, options);
    transition.ready.then(() => {
      if (signal.aborted) return;
      const start = performance.now();
      const tick = (now: number) => {
        const progress = (now - start) / DURATION;
        paint(progress);
        if (progress < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }, cleanup);
    transition.finished.then(finish, finish);
    return true;
  } catch {
    finish();
    return false;
  }
}

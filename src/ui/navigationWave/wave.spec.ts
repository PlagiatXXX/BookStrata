import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createParticles, particleCount } from "./particles";
import { startWave, wavePageReady } from "./wave";

describe("Волна навигации — параметры стенда", () => {
  it("оставляет 60% частиц на узком экране и 100% от 768 px", () => {
    expect(particleCount(390, 844)).toBe(1646);
    expect(particleCount(767, 600)).toBe(2301);
    expect(particleCount(768, 600)).toBe(3840);
    expect(particleCount(900, 600)).toBe(4500);
  });

  it("не создаёт больше 6000 частиц даже на большом экране", () => {
    expect(createParticles(1440, 900, 100, 42)).toHaveLength(6000);
  });

  it("рассыпается от места клика, оставляя время на затухание дальних частиц", () => {
    const particles = createParticles(600, 300, 600, 0);
    const near = particles.filter(({ x, y }) => x > 540 && y < 60);
    const far = particles.filter(({ x, y }) => x < 60 && y > 240);
    expect(near.length).toBeGreaterThan(0);
    expect(far.length).toBeGreaterThan(0);
    expect(near.every(p => p.born < 0.3)).toBe(true);
    expect(far.every(p => p.born > 0.5)).toBe(true);
    expect(particles.every(p => p.born >= 0 && p.life > 0 && p.born + p.life <= 1)).toBe(true);
  });
});

describe("Волна навигации — жизненный цикл", () => {
  const original = Object.getOwnPropertyDescriptor(document, "startViewTransition");
  const click = () => new MouseEvent("click", { clientX: 140, clientY: 42, detail: 1 });
  const overlay = () => document.querySelector("canvas[data-nav-wave]");
  let update: () => void | Promise<void>;
  let finish: () => void;
  let ready: () => void;
  let skip: ReturnType<typeof vi.fn>;
  let transition: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("navigator", { hardwareConcurrency: 8, deviceMemory: 8 });
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    vi.stubGlobal("CSS", { supports: () => true });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillRect: vi.fn(), clearRect: vi.fn(), drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    const finished = new Promise<void>(resolve => { finish = resolve; });
    const captured = new Promise<void>(resolve => { ready = resolve; });
    skip = vi.fn(finish);
    transition = vi.fn(callback => {
      update = callback;
      return { ready: captured, finished, skipTransition: skip };
    });
    Object.defineProperty(document, "startViewTransition", { configurable: true, value: transition });
  });

  afterEach(async () => {
    finish();
    await Promise.resolve();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    if (original) Object.defineProperty(document, "startViewTransition", original);
    else Reflect.deleteProperty(document, "startViewTransition");
  });

  it.each([
    { flag: undefined, enabled: true },
    { flag: "1", enabled: true },
    { flag: "0", enabled: false },
  ])("в production при VITE_NAV_WAVE=$flag запуск волны: $enabled", async ({ flag, enabled }) => {
    vi.stubEnv("DEV", false);
    vi.stubEnv("PROD", true);
    vi.stubEnv("VITE_NAV_WAVE", flag);
    vi.resetModules();
    const wave = await import("./wave");

    expect(wave.startWave(click(), vi.fn())).toBe(enabled);
    expect(transition).toHaveBeenCalledTimes(enabled ? 1 : 0);
  });

  it.each([
    { hardwareConcurrency: 2, deviceMemory: 8 },
    { hardwareConcurrency: 8, deviceMemory: 2 },
  ])("пропускает волну до подготовки холста при ограниченных ресурсах: %o", resources => {
    vi.stubGlobal("navigator", resources);
    const navigate = vi.fn();
    expect(startWave(click(), navigate)).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
    expect(HTMLCanvasElement.prototype.getContext).not.toHaveBeenCalled();
    expect(transition).not.toHaveBeenCalled();
  });

  it("не отключает волну, если браузер не сообщает характеристики устройства", () => {
    vi.stubGlobal("navigator", {});
    expect(startWave(click(), vi.fn())).toBe(true);
  });

  it("навигация не ждёт окончания волны, слой исчезает после перехода", async () => {
    const navigate = vi.fn();
    expect(startWave(click(), navigate)).toBe(true);
    const commit = update();
    expect(navigate).toHaveBeenCalledTimes(1);
    wavePageReady("/reading-dna");
    await commit;
    ready();
    await vi.advanceTimersByTimeAsync(300);
    expect(overlay()).not.toBeNull();
    expect(document.documentElement.style.getPropertyValue("--wave-origin")).toBe("140px 42px");
    expect(document.documentElement.style.getPropertyValue("--wave-duration")).toBe("600ms");
    finish();
    await Promise.resolve();
    expect(overlay()).toBeNull();
    expect(document.documentElement.style.getPropertyValue("--wave-origin")).toBe("");
    expect(skip).not.toHaveBeenCalled();
  });

  it("не прерывает возврат домой, если scroll от восстановления позиции пришёл после ready", async () => {
    startWave(click(), vi.fn());
    const commit = update();
    wavePageReady("/");
    await commit;
    ready();
    await Promise.resolve();

    window.dispatchEvent(new Event("scroll"));

    expect(skip).not.toHaveBeenCalled();
    expect(overlay()).not.toBeNull();
  });

  it.each(["wheel", "touchmove", "pointerdown", "keydown", "popstate"])("снимает слой при %s без повторного перехода", async type => {
    const go = vi.fn();
    startWave(click(), go);
    const commit = update();
    wavePageReady("/templates");
    await commit;
    ready();
    await Promise.resolve();
    window.dispatchEvent(new Event(type));
    expect(skip).toHaveBeenCalledOnce();
    expect(overlay()).toBeNull();
    expect(go).toHaveBeenCalledOnce();
  });

  it("не перезаписывает историю, если нажали «Назад» до начала отложенной навигации", async () => {
    const go = vi.fn(() => window.history.pushState(null, "", "/templates"));
    const before = window.location.href;
    const cancel = vi.fn();
    startWave(click(), go, cancel);

    window.dispatchEvent(new PopStateEvent("popstate"));
    try {
      await update();

      expect(window.location.href).toBe(before);
      expect(cancel).toHaveBeenCalledOnce();
      expect(overlay()).toBeNull();
    } finally {
      window.history.replaceState(null, "", before);
    }
  });

  it("не оставляет замороженный снимок, если пользовательский обработчик не сменил страницу", async () => {
    startWave(click(), vi.fn());
    const commit = update();
    await vi.advanceTimersByTimeAsync(350);
    await commit;
    expect(skip).toHaveBeenCalledOnce();
    expect(overlay()).toBeNull();
  });

  it("оставляет обычный переход для reduced motion, дополнительных кнопок и клавиатуры", () => {
    expect(startWave(new MouseEvent("click", { detail: 1, ctrlKey: true }), vi.fn())).toBe(false);
    expect(startWave(new MouseEvent("click"), vi.fn())).toBe(false);
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    expect(startWave(click(), vi.fn())).toBe(false);
    expect(transition).not.toHaveBeenCalled();
  });

  it("не забирает навигацию при отсутствии API или ошибке захвата", () => {
    const go = vi.fn();
    transition.mockImplementationOnce(() => { throw Error("snapshot"); });
    expect(startWave(click(), go)).toBe(false);
    Reflect.deleteProperty(document, "startViewTransition");
    expect(startWave(click(), go)).toBe(false);
    expect(go).not.toHaveBeenCalled();
    expect(overlay()).toBeNull();
  });
});

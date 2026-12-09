/**
 * BookSlam — эффект «тяжёлой плиты» при приземлении книги на полку:
 * разгон вниз → удар о полку (squash) → пыль и осколки на canvas,
 * трещины на поверхности, тряска полки, подпрыгивание соседей, вибрация.
 * Звука нет (осознанно).
 *
 * Использование: вызвать сразу после того, как карточка оказалась
 * на новом месте в DOM. Возвращает cancel — его нужно дёрнуть при
 * размонтировании / новой анимации той же карточки.
 *
 *   const cancel = slamCard(el, { surface: shelfEl, shake: shelfEl, neighbours });
 *   // в cleanup эффекта: cancel();
 */

const SLAM_MS = 560;
const IMPACT_OFFSET = 0.36; // доля анимации, на которой карточка «бьётся» о полку
const DUST_COUNT = 30;
const DEBRIS_COUNT = 9;
const SHAKE_POWER = 1;
const CRACK_LIFE_MS = 1400;

export interface SlamOptions {
  /** Поверхность, на которой рисуются трещины (обычно полка тира) */
  surface?: HTMLElement | null;
  /** Элемент, который трясётся от удара (по умолчанию — surface) */
  shake?: HTMLElement | null;
  /** Соседние карточки, которые подпрыгнут от удара */
  neighbours?: HTMLElement[];
}

interface Particle {
  kind: "dust" | "debris";
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  growth: number;
  alpha: number;
  life: number;
  t: number;
  rgb: [number, number, number];
  floor: number;
  size: number;
  rot: number;
  vr: number;
}

/* ---------------- Холст для пыли (синглтон, создаётся лениво на первом ударе) ---------------- */

let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let parts: Particle[] = [];
let rafId = 0;
let lastTick = 0;
let dpr = 1;

function onResize() {
  if (!canvas) return;
  const cap = window.innerWidth < 768 ? 1.5 : 2;
  dpr = Math.min(window.devicePixelRatio || 1, cap);
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
}

function ensureCanvas(): boolean {
  if (canvas && ctx) return true;
  if (typeof document === "undefined") return false;

  canvas = document.createElement("canvas");
  canvas.dataset.bookSlam = "";
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText =
    "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:1999";
  document.body.appendChild(canvas);
  ctx = canvas.getContext("2d");
  onResize();
  window.addEventListener("resize", onResize);
  return ctx !== null;
}

/** Убрать canvas и все слушатели. Безопасно вызывать многократно. */
export function destroyBookSlam(): void {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  parts = [];
  window.removeEventListener("resize", onResize);
  canvas?.remove();
  canvas = null;
  ctx = null;
}

/** Пыль светлее на тёмном фоне и темнее на светлом */
function dustColor(el: HTMLElement | null): [number, number, number] {
  let node: HTMLElement | null = el;
  while (node) {
    try {
      const bg = getComputedStyle(node).backgroundColor;
      const m = bg.match(
        /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/,
      );
      if (m && (m[4] === undefined || +m[4] > 0.5)) {
        const lum =
          (0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3]) / 255;
        return lum < 0.45 ? [214, 206, 192] : [150, 138, 120];
      }
    } catch {
      break;
    }
    node = node.parentElement;
  }
  return [150, 138, 120];
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Остановить пыль немедленно (новый драг начался — не конкурировать с ним за кадр) */
export function cancelBookSlamParticles(): void {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  parts = [];
  if (ctx && canvas) {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }
}

function spawnDust(rect: DOMRect, rgb: [number, number, number]) {
  if (!ensureCanvas()) return;

  const cx = rect.left + rect.width / 2;
  const floor = rect.bottom;
  const half = rect.width / 2;

  // На узких экранах частиц заметно меньше: полноэкранный canvas дорог мобильному GPU
  const narrow = window.innerWidth < 768;
  const dustCount = narrow ? 12 : DUST_COUNT;
  const debrisCount = narrow ? 4 : DEBRIS_COUNT;

  // Клубы пыли, вырывающиеся из-под плиты в стороны
  for (let i = 0; i < dustCount; i++) {
    const side = Math.random() < 0.5 ? -1 : 1;
    parts.push({
      kind: "dust",
      x: cx + side * rand(half * 0.3, half * 1.05),
      y: floor - rand(0, 8),
      vx: side * rand(1.2, 4.6),
      vy: -rand(0.2, 1.5),
      r: rand(3, 6),
      growth: rand(0.18, 0.4),
      alpha: rand(0.28, 0.55),
      life: rand(650, 1150),
      t: 0,
      rgb,
      floor,
      size: 0,
      rot: 0,
      vr: 0,
    });
  }
  // Плотное облачко прямо под карточкой
  for (let j = 0; j < 6; j++) {
    parts.push({
      kind: "dust",
      x: cx + rand(-half, half),
      y: floor - 2,
      vx: rand(-0.6, 0.6),
      vy: -rand(0.3, 0.9),
      r: rand(5, 9),
      growth: rand(0.25, 0.45),
      alpha: rand(0.2, 0.35),
      life: rand(800, 1300),
      t: 0,
      rgb,
      floor,
      size: 0,
      rot: 0,
      vr: 0,
    });
  }
  // Осколки бетона: летят, падают и отскакивают
  for (let n = 0; n < debrisCount; n++) {
    const s = Math.random() < 0.5 ? -1 : 1;
    parts.push({
      kind: "debris",
      x: cx + s * rand(half * 0.5, half),
      y: floor - 3,
      vx: s * rand(1, 3.8),
      vy: -rand(2, 4.5),
      r: 0,
      growth: 0,
      alpha: 0,
      life: rand(550, 850),
      t: 0,
      rgb: [Math.max(0, rgb[0] - 50), Math.max(0, rgb[1] - 50), Math.max(0, rgb[2] - 50)],
      floor,
      size: rand(1.5, 3.4),
      rot: rand(0, 6.28),
      vr: rand(-0.3, 0.3),
    });
  }

  if (!rafId) {
    lastTick = performance.now();
    rafId = requestAnimationFrame(tick);
  }
}

function tick(now: number) {
  rafId = 0;
  if (!ctx || !canvas) return;

  const dt = Math.min(now - lastTick, 40);
  lastTick = now;
  const f = dt / 16.67;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.t += dt;
    const k = p.t / p.life;
    if (k >= 1) {
      parts.splice(i, 1);
      continue;
    }
    if (p.kind === "dust") {
      p.vx *= Math.pow(0.93, f);
      p.vy = p.vy * Math.pow(0.96, f) - 0.012 * f;
      p.x += p.vx * f;
      p.y += p.vy * f;
      p.r += p.growth * f;
      const alpha = p.alpha * (1 - k) * (1 - k);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      g.addColorStop(0, `rgba(${p.rgb.join(",")},${alpha})`);
      g.addColorStop(1, `rgba(${p.rgb.join(",")},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, 6.283);
      ctx.fill();
    } else {
      p.vy += 0.32 * f;
      p.x += p.vx * f;
      p.y += p.vy * f;
      p.rot += p.vr * f;
      if (p.y > p.floor) {
        p.y = p.floor;
        p.vy *= -0.35;
        p.vx *= 0.6;
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = `rgba(${p.rgb.join(",")},${1 - k})`;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.8);
      ctx.restore();
    }
  }

  if (parts.length) {
    rafId = requestAnimationFrame(tick);
  } else if (canvas) {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }
}

/* ---------------- Трещины на полке ---------------- */

function crack(surface: HTMLElement | null, rect: DOMRect): (() => void) | undefined {
  if (!surface) return undefined;

  const sr = surface.getBoundingClientRect();
  const x0 = rect.left + rect.width / 2 - sr.left;
  const y0 = rect.bottom - sr.top - 2;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;overflow:visible;transition:opacity .9s ease .35s";

  const stroke =
    dustColor(surface)[0] > 200 ? "rgba(255,255,255,.22)" : "rgba(40,30,20,.28)";
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1;
    let x = x0 + side * rand(4, rect.width * 0.4);
    let y = y0;
    let d = `M${x.toFixed(1)} ${y.toFixed(1)}`;
    const len = rand(22, 54);
    const steps = 4 + (Math.random() * 3) | 0;
    for (let s = 0; s < steps; s++) {
      x += (side * len) / steps;
      y += rand(-6, 3);
      d += `L${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", d);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", stroke);
    path.setAttribute("stroke-width", rand(0.8, 1.6).toFixed(2));
    path.setAttribute("stroke-linecap", "round");
    svg.appendChild(path);
  }
  surface.appendChild(svg);

  svg.childNodes.forEach((node) => {
    const path = node as SVGPathElement;
    let length = 60;
    try {
      length = path.getTotalLength();
    } catch {
      /* happy-dom/старые браузеры без getTotalLength — рисуем сразу */
    }
    path.style.strokeDasharray = String(length);
    path.style.strokeDashoffset = String(length);
    try {
      path.animate?.(
        [{ strokeDashoffset: length }, { strokeDashoffset: 0 }],
        { duration: 140, easing: "ease-out", fill: "forwards" },
      );
    } catch {
      path.style.strokeDashoffset = "0";
    }
  });
  requestAnimationFrame(() => {
    svg.style.opacity = "0";
  });

  const timer = setTimeout(() => svg.remove(), CRACK_LIFE_MS);
  return () => {
    clearTimeout(timer);
    svg.remove();
  };
}

/* ---------------- Тряска и «подпрыгивание» соседей ---------------- */

function shakeEl(el: HTMLElement | null | undefined) {
  if (!el || !SHAKE_POWER) return;
  const a = 3.2 * SHAKE_POWER;
  try {
    el.animate?.(
      [
        { transform: "translate(0,0)" },
        { transform: `translate(${-a * 0.5}px,${a}px)` },
        { transform: `translate(${a * 0.4}px,${-a * 0.6}px)` },
        { transform: `translate(${-a * 0.2}px,${a * 0.3}px)` },
        { transform: "translate(0,0)" },
      ],
      { duration: 300, easing: "ease-out" },
    );
  } catch {
    /* анимация не критична */
  }
}

function bumpNeighbours(neighbours: HTMLElement[], rect: DOMRect) {
  const cx = rect.left + rect.width / 2;
  for (const n of neighbours) {
    const r = n.getBoundingClientRect();
    const dist = Math.abs(r.left + r.width / 2 - cx);
    const h = Math.max(1.5, 7 - dist / 40);
    const rot = (r.left < rect.left ? -1 : 1) * rand(1, 3);
    try {
      n.animate?.(
        [
          { transform: "none" },
          { transform: `translateY(${-h}px) rotate(${rot}deg)` },
          { transform: "translateY(0) scaleY(.97)" },
          { transform: "none" },
        ],
        { duration: 320, delay: dist / 4, easing: "cubic-bezier(.3,.7,.4,1)" },
      );
    } catch {
      /* анимация не критична */
    }
  }
}

function defaultNeighbours(card: HTMLElement): HTMLElement[] {
  if (!card.parentElement) return [];
  return Array.from(card.parentElement.children).filter(
    (n): n is HTMLElement => n instanceof HTMLElement && n !== card,
  );
}

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/* ---------------- Главный эффект ---------------- */

/**
 * Запустить «тяжёлое приземление» карточки, уже стоящей на новом месте.
 * Возвращает cancel: отменяет анимацию, удар и трещины.
 */
export function slamCard(card: HTMLElement, opts: SlamOptions = {}): () => void {
  const surface = opts.surface ?? null;
  const shakeTarget = opts.shake ?? surface;

  if (prefersReducedMotion()) {
    let anim: Animation | null = null;
    try {
      anim =
        card.animate?.(
          [{ transform: "scale(.96)" }, { transform: "none" }],
          { duration: 160 },
        ) ?? null;
    } catch {
      anim = null;
    }
    return () => {
      try {
        anim?.cancel();
      } catch {
        /* уже завершена */
      }
    };
  }

  let cancelled = false;
  const prevOrigin = card.style.transformOrigin;
  const prevZ = card.style.zIndex;
  const prevPos = card.style.position;
  card.style.transformOrigin = "50% 100%";
  card.style.zIndex = "5";
  try {
    if (getComputedStyle(card).position === "static") {
      card.style.position = "relative";
    }
  } catch {
    /* happy-dom без computed styles — оставляем как есть */
  }

  const restore = () => {
    card.style.transformOrigin = prevOrigin;
    card.style.zIndex = prevZ;
    card.style.position = prevPos;
  };

  let anim: Animation | null = null;
  try {
    anim =
      card.animate?.(
        // Без анимируемого filter: drop-shadow каждый кадр = repaint, на мобильных это главный тормоз.
        // Тень карточки (.nb-book-card box-shadow) и так масштабируется вместе с transform.
        [
          {
            offset: 0,
            transform: "translateY(-30px) scale(1.14) rotate(-4deg)",
            easing: "cubic-bezier(.6,0,1,.6)",
          },
          {
            offset: IMPACT_OFFSET,
            transform: "translateY(0) scale(1.09,.86) rotate(0deg)",
          },
          {
            offset: 0.52,
            transform: "translateY(-4px) scale(.97,1.04)",
          },
          {
            offset: 0.7,
            transform: "translateY(0) scale(1.025,.975)",
          },
          { offset: 0.85, transform: "translateY(-1px) scale(.995,1.005)" },
          { offset: 1, transform: "none" },
        ],
        { duration: SLAM_MS, easing: "linear" },
      ) ?? null;
  } catch {
    anim = null;
  }
  if (anim) {
    anim.onfinish = restore;
    anim.oncancel = restore;
  }
  // Страховка: если onfinish не сработает (мок в тестах, прерванная анимация)
  const restoreTimer = setTimeout(restore, SLAM_MS + 50);

  let crackCleanup: (() => void) | undefined;
  const impactTimer = setTimeout(() => {
    if (cancelled) return;
    const rect = card.getBoundingClientRect();
    if (rect.width === 0) return;
    spawnDust(rect, dustColor(surface ?? card.parentElement));
    crackCleanup = crack(surface, rect);
    shakeEl(shakeTarget);
    bumpNeighbours(opts.neighbours ?? defaultNeighbours(card), rect);
    try {
      navigator.vibrate?.([22, 30, 10]);
    } catch {
      /* вибрация не критична */
    }
  }, SLAM_MS * IMPACT_OFFSET);

  return () => {
    cancelled = true;
    clearTimeout(impactTimer);
    clearTimeout(restoreTimer);
    try {
      anim?.cancel();
    } catch {
      /* уже завершена */
    }
    crackCleanup?.();
    restore();
  };
}

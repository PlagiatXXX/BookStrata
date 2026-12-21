import { isSeasonalTheme } from "@/lib/tierListApi";

export interface ExportAtmosphereHandle {
  cleanup: () => void;
}

const CANVAS_CLASS = "export-atmosphere__canvas";
const FILL_CLASS = "export-atmosphere__fill";

/**
 * Снимает текущий кадр canvas-слоёв сезонной атмосферы.
 * Атмосфера рисует снег/дождь/листья/иней/сияние на отдельных fixed-canvas,
 * которые не попадают в экспортируемый элемент, поэтому переносим их кадр
 * в PNG как изображение.
 */
function snapshotCanvases(layer: "back" | "front"): HTMLImageElement[] {
  const canvases = document.querySelectorAll<HTMLCanvasElement>(
    `canvas[data-atmosphere-canvas="${layer}"]`,
  );
  const images: HTMLImageElement[] = [];

  canvases.forEach((canvas) => {
    if (!canvas.width || !canvas.height) return;

    let dataUrl = "";
    try {
      dataUrl = canvas.toDataURL("image/png");
    } catch {
      return;
    }
    if (!dataUrl || dataUrl === "data:,") return;

    const img = document.createElement("img");
    img.src = dataUrl;
    img.alt = "";
    img.className = CANVAS_CLASS;
    images.push(img);
  });

  return images;
}

function createFill(): HTMLDivElement {
  const el = document.createElement("div");
  el.className = FILL_CLASS;
  return el;
}

function buildBackdrop(theme: string): Node[] {
  const nodes: Node[] = [];

  switch (theme) {
    case "autumn-leaves":
    case "winter-newyear":
    case "winter-aurora": {
      nodes.push(createFill());
      if (theme === "winter-aurora") nodes.push(...snapshotCanvases("back"));
      break;
    }
    case "autumn-rain": {
      const sky = document.createElement("img");
      sky.src = "/autumn-storm-clouds-hd.webp";
      sky.alt = "";
      sky.className = CANVAS_CLASS;
      sky.style.objectPosition = "center top";
      sky.style.opacity = "0.95";
      sky.style.filter = "brightness(0.92)";
      nodes.push(sky);
      nodes.push(createFill());
      break;
    }
    case "winter-frost": {
      nodes.push(...snapshotCanvases("back"));
      nodes.push(createFill());
      break;
    }
  }

  return nodes;
}

function buildFront(theme: string): Node[] {
  const nodes: Node[] = [...snapshotCanvases("front")];

  if (theme === "winter-newyear") {
    const garland = document.querySelector<SVGElement>(
      "[data-atmosphere-garland] svg",
    );
    if (garland) {
      const clone = garland.cloneNode(true) as SVGElement;
      clone.removeAttribute("class");
      clone.removeAttribute("width");
      clone.removeAttribute("height");
      clone.setAttribute("preserveAspectRatio", "none");
      clone.style.position = "absolute";
      clone.style.top = "0";
      clone.style.left = "0";
      clone.style.width = "100%";
      clone.style.height = "48px";
      clone.style.overflow = "visible";
      clone.style.filter = "drop-shadow(0 2px 8px rgba(0, 0, 0, 0.5))";
      nodes.push(clone);
    }
  }

  return nodes;
}

function createLayer(kind: "back" | "front", theme: string): HTMLDivElement {
  const layer = document.createElement("div");
  layer.className = `export-atmosphere export-atmosphere--${kind} export-atmosphere--${theme}`;
  layer.setAttribute("aria-hidden", "true");
  return layer;
}

/**
 * Добавляет в экспортируемый элемент фоновый слой темы и слой погоды,
 * снятый с сезонной атмосферы. Возвращает handle с cleanup; null — если
 * тема не сезонная или атмосфера не смонтирована (эффекты выключены).
 */
export function attachExportAtmosphere(
  element: HTMLElement,
  theme: string,
): ExportAtmosphereHandle | null {
  if (!isSeasonalTheme(theme)) return null;

  // Атмосфера рендерится только при включённых сезонных эффектах
  const hasAtmosphere =
    document.querySelector("canvas[data-atmosphere-canvas]") !== null;
  if (!hasAtmosphere) return null;

  const back = createLayer("back", theme);
  back.append(...buildBackdrop(theme));

  const front = createLayer("front", theme);
  front.append(...buildFront(theme));

  element.insertBefore(back, element.firstChild);
  element.appendChild(front);

  let cleaned = false;
  return {
    cleanup: () => {
      if (cleaned) return;
      cleaned = true;
      back.remove();
      front.remove();
    },
  };
}

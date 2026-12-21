import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { attachExportAtmosphere } from "./exportAtmosphere";

function makeCanvas(layer: "back" | "front", dataUrl: string) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("data-atmosphere-canvas", layer);
  canvas.width = 32;
  canvas.height = 32;
  Object.defineProperty(canvas, "toDataURL", {
    configurable: true,
    value: vi.fn(() => dataUrl),
  });
  document.body.appendChild(canvas);
  return canvas;
}

describe("attachExportAtmosphere", () => {
  let element: HTMLDivElement;

  beforeEach(() => {
    element = document.createElement("div");
    document.body.appendChild(element);
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("не добавляет слои для несезонной темы", () => {
    expect(attachExportAtmosphere(element, "default")).toBeNull();
    expect(element.children.length).toBe(0);
  });

  it("не добавляет слои, если атмосфера не смонтирована (эффекты выключены)", () => {
    expect(attachExportAtmosphere(element, "winter-newyear")).toBeNull();
    expect(element.children.length).toBe(0);
  });

  it("добавляет фон и погоду для winter-newyear и убирает их при cleanup", () => {
    makeCanvas("front", "data:image/png;base64,FRONT");
    const garland = document.createElement("div");
    garland.setAttribute("data-atmosphere-garland", "");
    garland.innerHTML = "<svg><circle cx='1' cy='1' r='1'/></svg>";
    document.body.appendChild(garland);

    const handle = attachExportAtmosphere(element, "winter-newyear");
    expect(handle).not.toBeNull();

    const back = element.querySelector<HTMLElement>(".export-atmosphere--back");
    const front = element.querySelector<HTMLElement>(".export-atmosphere--front");
    expect(back).not.toBeNull();
    expect(front).not.toBeNull();
    expect(back?.classList.contains("export-atmosphere--winter-newyear")).toBe(true);
    expect(back?.querySelector(".export-atmosphere__fill")).not.toBeNull();
    expect(front?.querySelector("img")?.getAttribute("src")).toBe(
      "data:image/png;base64,FRONT",
    );
    expect(front?.querySelector("svg")).not.toBeNull();

    handle?.cleanup();
    expect(element.querySelector(".export-atmosphere")).toBeNull();
  });

  it("кладёт облака в фон для autumn-rain", () => {
    makeCanvas("front", "data:image/png;base64,RAIN");

    const handle = attachExportAtmosphere(element, "autumn-rain");
    const back = element.querySelector<HTMLElement>(".export-atmosphere--back");
    const cloud = back?.querySelector("img");
    expect(cloud?.getAttribute("src")).toBe("/autumn-storm-clouds-hd.webp");
    handle?.cleanup();
  });

  it("использует снимок back-canvas для winter-frost", () => {
    makeCanvas("back", "data:image/png;base64,FROST");
    makeCanvas("front", "data:image/png;base64,SNOW");

    const handle = attachExportAtmosphere(element, "winter-frost");
    const back = element.querySelector<HTMLElement>(".export-atmosphere--back");
    expect(back?.querySelector("img")?.getAttribute("src")).toBe(
      "data:image/png;base64,FROST",
    );
    handle?.cleanup();
  });
});

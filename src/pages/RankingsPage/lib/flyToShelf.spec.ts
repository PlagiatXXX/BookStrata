import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { flyToShelf } from "./flyToShelf";

describe("flyToShelf", () => {
  beforeEach(() => { document.body.innerHTML = ""; });
  afterEach(() => {
    vi.restoreAllMocks();
    delete (Element.prototype as { animate?: unknown }).animate;
    document.body.innerHTML = "";
  });

  it("нет видимой цели или источника — ничего не добавляет и не бросает", () => {
    const src = document.createElement("div");
    expect(() => flyToShelf(src)).not.toThrow();
    expect(() => flyToShelf(null)).not.toThrow();
    expect(document.body.querySelector("img")).toBeNull();
  });

  it("находит видимую мобильную цель nav.mobile.shelf и добавляет призрак полёта", () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: false } as MediaQueryList);
    // happy-dom не определяет Element.prototype.animate — spyOn неприменим, ставим стаб напрямую
    const animateMock = vi.fn(() => ({} as Animation));
    Element.prototype.animate = animateMock as unknown as typeof Element.prototype.animate;

    const target = document.createElement("button");
    target.setAttribute("data-analytics", "nav.mobile.shelf");
    vi.spyOn(target, "getBoundingClientRect").mockReturnValue({
      x: 100, y: 600, left: 100, top: 600, right: 160, bottom: 644, width: 60, height: 44,
    } as DOMRect);

    const src = document.createElement("div");
    vi.spyOn(src, "getBoundingClientRect").mockReturnValue({
      x: 10, y: 10, left: 10, top: 10, right: 70, bottom: 100, width: 60, height: 90,
    } as DOMRect);

    document.body.appendChild(target);
    document.body.appendChild(src);
    flyToShelf(src);

    expect(animateMock).toHaveBeenCalled();
    const ghost = document.body.querySelector('[aria-hidden="true"]');
    expect(ghost).not.toBeNull();
    expect(document.body.children.length).toBe(3); // target + source + ghost
  });

  it("animate бросает синхронно — flyToShelf не бросает и не оставляет призрака", () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: false } as MediaQueryList);
    Element.prototype.animate = (() => {
      throw new Error("animate failed");
    }) as unknown as typeof Element.prototype.animate;

    const target = document.createElement("button");
    target.setAttribute("data-analytics", "nav.mobile.shelf");
    vi.spyOn(target, "getBoundingClientRect").mockReturnValue({
      x: 100, y: 600, left: 100, top: 600, right: 160, bottom: 644, width: 60, height: 44,
    } as DOMRect);

    const src = document.createElement("div");
    vi.spyOn(src, "getBoundingClientRect").mockReturnValue({
      x: 10, y: 10, left: 10, top: 10, right: 70, bottom: 100, width: 60, height: 90,
    } as DOMRect);

    document.body.appendChild(target);
    document.body.appendChild(src);

    expect(() => flyToShelf(src)).not.toThrow();
    expect(document.body.querySelector('[aria-hidden="true"]')).toBeNull();
    expect(document.body.children.length).toBe(2); // только target + source
  });

  it("при prefers-reduced-motion полёт пропускается", () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
    const target = document.createElement("button");
    target.setAttribute("data-analytics", "nav.main.shelf");
    document.body.appendChild(target);
    const src = document.createElement("div");
    flyToShelf(src);
    // В body только цель: призрак обложки не появился
    expect(document.body.children.length).toBe(1);
  });
});

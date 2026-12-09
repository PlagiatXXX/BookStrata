/// <reference types="vitest/globals" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { destroyBookSlam, slamCard } from "./bookSlam";

const fakeRect = (left: number, width: number, bottom: number): DOMRect =>
  ({
    left,
    top: bottom - 120,
    width,
    height: 120,
    right: left + width,
    bottom,
    x: left,
    y: bottom - 120,
    toJSON: () => ({}),
  }) as DOMRect;

function setup() {
  const surface = document.createElement("div");
  const card = document.createElement("div");
  const neighbour = document.createElement("div");
  surface.append(card, neighbour);
  document.body.append(surface);
  vi.spyOn(card, "getBoundingClientRect").mockReturnValue(fakeRect(20, 80, 140));
  vi.spyOn(surface, "getBoundingClientRect").mockReturnValue(fakeRect(0, 400, 140));
  card.animate = vi.fn(() => ({ cancel: vi.fn() })) as unknown as typeof card.animate;
  neighbour.animate = vi.fn(() => ({ cancel: vi.fn() })) as unknown as typeof neighbour.animate;
  return { surface, card, neighbour };
}

describe("slamCard (эффект «тяжёлой плиты» без звука)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    destroyBookSlam();
    document.body.innerHTML = "";
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("рисует трещины на полке в момент удара и убирает их через ~1.4 с", () => {
    const { surface, card } = setup();

    slamCard(card, { surface, shake: surface });
    expect(surface.querySelector("svg")).toBeNull();

    // Удар — на 36% от длительности анимации (560 мс)
    vi.advanceTimersByTime(210);
    expect(surface.querySelector("svg")).not.toBeNull();

    vi.advanceTimersByTime(1400);
    expect(surface.querySelector("svg")).toBeNull();
  });

  it("отмена до удара не даёт ни трещин, ни пыли", () => {
    const { surface, card } = setup();

    const cancel = slamCard(card, { surface, shake: surface });
    cancel();
    vi.advanceTimersByTime(1000);

    expect(surface.querySelector("svg")).toBeNull();
    expect(document.querySelector("canvas[data-book-slam]")).toBeNull();
  });

  it("подпрыгивает соседей в момент удара", () => {
    const { surface, card, neighbour } = setup();

    slamCard(card, { surface, neighbours: [neighbour] });
    vi.advanceTimersByTime(210);

    expect(neighbour.animate).toHaveBeenCalled();
  });

  it("destroyBookSlam убирает canvas с пыли из DOM и не бросает", () => {
    const { surface, card } = setup();

    slamCard(card, { surface, shake: surface });
    vi.advanceTimersByTime(210);
    expect(document.querySelector("canvas[data-book-slam]")).not.toBeNull();

    expect(() => destroyBookSlam()).not.toThrow();
    expect(document.querySelector("canvas[data-book-slam]")).toBeNull();
  });
});

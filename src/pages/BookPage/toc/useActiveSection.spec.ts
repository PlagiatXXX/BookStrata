// src/pages/BookPage/toc/useActiveSection.spec.ts
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useActiveSection } from "./useActiveSection";

type ObserverCallback = (entries: Partial<IntersectionObserverEntry>[]) => void;

let callback: ObserverCallback | null = null;

class MockObserver {
  constructor(cb: ObserverCallback) {
    callback = cb;
  }
  observe = vi.fn();
  disconnect = vi.fn();
  unobserve = vi.fn();
}

describe("useActiveSection", () => {
  beforeEach(() => {
    callback = null;
    vi.stubGlobal("IntersectionObserver", MockObserver);
    document.body.innerHTML = '<div id="a"></div><div id="b"></div>';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("первым активным считает первый пункт", () => {
    const { result } = renderHook(() => useActiveSection(["a", "b"]));
    expect(result.current.activeId).toBe("a");
  });

  it("подсвечивает ближайшую к верхней границе полосы секцию", () => {
    const { result } = renderHook(() => useActiveSection(["a", "b"]));
    act(() => {
      callback?.([
        {
          target: document.getElementById("a")!,
          isIntersecting: true,
          boundingClientRect: { top: -10 } as DOMRect,
        },
        {
          target: document.getElementById("b")!,
          isIntersecting: true,
          boundingClientRect: { top: 40 } as DOMRect,
        },
      ]);
    });
    expect(result.current.activeId).toBe("a");
  });

  it("select() переключает пункт сразу и держит его до конца программной прокрутки", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useActiveSection(["a", "b"]));
    act(() => result.current.select("b"));
    expect(result.current.activeId).toBe("b");

    // Во время блокировки скролл не перебивает выбор
    act(() => {
      callback?.([
        {
          target: document.getElementById("a")!,
          isIntersecting: true,
          boundingClientRect: { top: 0 } as DOMRect,
        },
      ]);
    });
    expect(result.current.activeId).toBe("b");

    act(() => {
      vi.advanceTimersByTime(700);
    });
    vi.useRealTimers();
  });

  it("игнорирует id, которых нет в списке", () => {
    const { result } = renderHook(() => useActiveSection(["a"]));
    act(() => result.current.select("zzz"));
    expect(result.current.activeId).toBe("a");
  });
});

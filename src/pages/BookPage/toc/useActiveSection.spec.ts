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
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("первым активным считает первый пункт", () => {
    const { result } = renderHook(() => useActiveSection(["a", "b"]));
    expect(result.current.activeId).toBe("a");
  });

  it("при прокрутке вниз и вверх выделяет раздел по полному id", () => {
    document.body.innerHTML = '<div id="guide"></div><div id="match"></div><div id="author-books"></div>';
    const { result } = renderHook(() => useActiveSection(["guide", "match", "author-books"]));
    const entry = (id: string, top: number, isIntersecting = true) => ({
      target: document.getElementById(id)!,
      isIntersecting,
      boundingClientRect: { top } as DOMRect,
    });

    act(() => callback?.([entry("match", 95)]));
    expect(result.current.activeId).toBe("match");
    act(() => callback?.([entry("match", -700, false), entry("author-books", -40)]));
    expect(result.current.activeId).toBe("author-books");
    // При движении вверх предыдущая секция возвращается в полосу раньше,
    // чем нижняя её покинет. У нижней всё ещё хранится старая координата.
    act(() => callback?.([entry("match", 0)]));
    expect(result.current.activeId).toBe("match");
  });

  it("после клика учитывает достигнутый раздел, даже если прокрутка уже закончилась", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useActiveSection(["a", "b"]));
    act(() => result.current.select("b"));
    act(() => callback?.([{
      target: document.getElementById("b")!,
      isIntersecting: true,
      boundingClientRect: { top: 96 } as DOMRect,
    }]));
    act(() => vi.advanceTimersByTime(700));
    expect(result.current.activeId).toBe("b");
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

  it("ушедшая из полосы секция перестаёт быть активной", () => {
    const { result } = renderHook(() => useActiveSection(["a", "b"]));
    act(() => {
      callback?.([
        {
          target: document.getElementById("a")!,
          isIntersecting: true,
          boundingClientRect: { top: -20 } as DOMRect,
        },
      ]);
    });
    expect(result.current.activeId).toBe("a");

    act(() => {
      callback?.([
        {
          target: document.getElementById("a")!,
          isIntersecting: false,
          boundingClientRect: { top: -600 } as DOMRect,
        },
        {
          target: document.getElementById("b")!,
          isIntersecting: true,
          boundingClientRect: { top: 10 } as DOMRect,
        },
      ]);
    });
    expect(result.current.activeId).toBe("b");
  });

  it("без IntersectionObserver переключает пункт по скроллу", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const tops: Record<string, number> = { a: -300, b: 400 };
    const rectSpy = vi
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: Element) {
        return { top: tops[this.id] ?? 0 } as DOMRect;
      });

    const { result } = renderHook(() => useActiveSection(["a", "b"]));
    expect(result.current.activeId).toBe("a");

    act(() => {
      tops.b = -120;
      window.dispatchEvent(new Event("scroll"));
    });
    expect(result.current.activeId).toBe("b");

    rectSpy.mockRestore();
  });

  it("игнорирует id, которых нет в списке", () => {
    const { result } = renderHook(() => useActiveSection(["a"]));
    act(() => result.current.select("zzz"));
    expect(result.current.activeId).toBe("a");
  });
});

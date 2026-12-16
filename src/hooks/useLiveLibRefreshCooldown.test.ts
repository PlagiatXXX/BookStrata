import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import {
  LIVELIB_REFRESH_COOLDOWN_MS,
  formatCooldown,
  useLiveLibRefreshCooldown,
} from "./useLiveLibRefreshCooldown";

describe("useLiveLibRefreshCooldown", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("запускает 5-минутный кулдаун после обновления и снимает его по истечении", () => {
    const { result } = renderHook(() => useLiveLibRefreshCooldown());
    expect(result.current.isCoolingDown).toBe(false);

    act(() => result.current.startCooldown());
    expect(result.current.isCoolingDown).toBe(true);
    expect(result.current.remainingMs).toBeGreaterThan(0);

    act(() => {
      vi.advanceTimersByTime(LIVELIB_REFRESH_COOLDOWN_MS);
    });
    expect(result.current.isCoolingDown).toBe(false);
    expect(result.current.remainingMs).toBe(0);
  });

  it("formatCooldown форматирует остаток как мм:сс", () => {
    expect(formatCooldown(300_000)).toBe("5:00");
    expect(formatCooldown(61_000)).toBe("1:01");
    expect(formatCooldown(9_000)).toBe("0:09");
  });
});

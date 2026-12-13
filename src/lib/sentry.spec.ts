import { afterEach, describe, expect, it, vi } from "vitest";
import { scheduleSentryInit } from "./sentry";

describe("scheduleSentryInit", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("не инициализирует Sentry до первого взаимодействия", () => {
    vi.useFakeTimers();
    const init = vi.fn();
    const cancel = scheduleSentryInit(init);

    expect(init).not.toHaveBeenCalled();

    cancel();
  });

  it("инициализирует Sentry после первого взаимодействия", () => {
    const init = vi.fn();
    const cancel = scheduleSentryInit(init);

    window.dispatchEvent(new Event("pointerdown"));

    expect(init).toHaveBeenCalledTimes(1);
    cancel();
  });

  it("не инициализирует повторно при нескольких событиях", () => {
    const init = vi.fn();
    const cancel = scheduleSentryInit(init);

    window.dispatchEvent(new Event("pointerdown"));
    window.dispatchEvent(new Event("keydown"));

    expect(init).toHaveBeenCalledTimes(1);
    cancel();
  });

  it("инициализирует по таймауту, если взаимодействия не было", () => {
    vi.useFakeTimers();
    const init = vi.fn();
    const cancel = scheduleSentryInit(init);

    vi.advanceTimersByTime(14_999);
    expect(init).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);

    expect(init).toHaveBeenCalledTimes(1);
    cancel();
  });

  it("отмена снимает слушатели и таймер", () => {
    vi.useFakeTimers();
    const init = vi.fn();
    const cancel = scheduleSentryInit(init);

    cancel();
    window.dispatchEvent(new Event("pointerdown"));
    vi.advanceTimersByTime(20_000);

    expect(init).not.toHaveBeenCalled();
  });
});

it("передаёт раннюю ошибку логгера в Sentry только после инициализации SDK", async () => {
  const init = vi.fn();
  const captureException = vi.fn();
  vi.stubEnv("VITE_SENTRY_DSN", "https://public@example.org/1");
  vi.resetModules();
  vi.doMock("@sentry/browser", () => ({ init, captureException }));
  vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const sentry = await import("./sentry");
    const { createLogger } = await import("./logger");
    const cancel = sentry.scheduleSentryInit();
    const error = new Error("early");
    createLogger("Boot").error(error);
    await vi.dynamicImportSettled();
    expect(captureException).not.toHaveBeenCalled();
    window.dispatchEvent(new Event("keydown"));
    await vi.dynamicImportSettled();
    cancel();
    expect(init).toHaveBeenCalledOnce();
    expect(captureException).toHaveBeenCalledWith(error, expect.objectContaining({ tags: { loggerName: "Boot" } }));
    expect(init).toHaveBeenCalledBefore(captureException);
  } finally {
    vi.doUnmock("@sentry/browser");
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  }
});

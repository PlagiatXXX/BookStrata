import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";

const { trackEvent } = vi.hoisted(() => ({
  trackEvent: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../modules/analytics/analytics.service.js", () => ({
  createAnalyticsService: () => ({ trackEvent }),
}));

vi.mock("./prisma.js", () => ({ prisma: {} }));

import { eventBus } from "./event-emitter.js";
import { registerAnalyticsSubscriptions } from "./analytics-subscriptions.js";

describe("analytics-subscriptions", () => {
  beforeAll(() => {
    registerAnalyticsSubscriptions();
  });

  beforeEach(() => {
    trackEvent.mockClear();
  });

  it("прокидывает anonymousId из user:registered в событие user_register", async () => {
    await eventBus.emit("user:registered", {
      userId: 7,
      anonymousId: "anon-7",
    });

    expect(trackEvent).toHaveBeenCalledWith({
      userId: 7,
      anonymousId: "anon-7",
      event: "user_register",
    });
  });

  it("прокидывает anonymousId из user:login в событие login", async () => {
    await eventBus.emit("user:login", {
      userId: 8,
      anonymousId: "anon-8",
    });

    expect(trackEvent).toHaveBeenCalledWith({
      userId: 8,
      anonymousId: "anon-8",
      event: "login",
    });
  });
});

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createTestServer } from "./helpers.js";
import type { TestContext } from "./helpers.js";
import {
  createAnalyticsService,
  getMoscowDateString,
  getMoscowDayStart,
} from "../../modules/analytics/analytics.service.js";
import type { TimeseriesResult } from "../../modules/analytics/analytics.types.js";

/**
 * Проверяет, что sargable-фильтры по created_at сохраняют границу календарных
 * суток МСК (UTC+3): событие в 23:59:30 МСК относится ко вчера, а в 00:00:30 МСК
 * — к сегодня. Сравнивает с baseline до сида, ничего не удаляет целиком.
 */
describe("Analytics MSK day boundary (sargable filters)", () => {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const marker = `boundary-${Date.now()}`;
  const anonYesterday = `${marker}-yesterday`;
  const anonToday = `${marker}-today`;

  let ctx: TestContext;
  let analytics: ReturnType<typeof createAnalyticsService>;
  let userId: number;
  let beforeTs: TimeseriesResult;
  let beforeMetrics: Awaited<ReturnType<typeof analytics.getMetrics>>;
  let todayDate: string;
  let yesterdayDate: string;

  beforeAll(async () => {
    ctx = await createTestServer();
    analytics = createAnalyticsService(ctx.prisma);

    const boundary = getMoscowDayStart();
    todayDate = getMoscowDateString(boundary);
    yesterdayDate = getMoscowDateString(new Date(boundary.getTime() - DAY_MS));

    beforeTs = await analytics.getTimeseries(2);
    beforeMetrics = await analytics.getMetrics();

    const role = await ctx.prisma.role.findUniqueOrThrow({
      where: { name: "user" },
    });
    const user = await ctx.prisma.user.create({
      data: {
        username: marker,
        email: `${marker}@example.com`,
        passwordHash: "x",
        roleId: role.id,
      },
    });
    userId = user.id;

    await ctx.prisma.analyticsEvent.createMany({
      data: [
        {
          event: "page_view",
          userId,
          anonymousId: anonYesterday,
          url: "/",
          // 23:59:30 МСК вчера
          createdAt: new Date(boundary.getTime() - 30_000),
        },
        {
          event: "page_view",
          userId,
          anonymousId: anonToday,
          url: "/",
          // 00:00:30 МСК сегодня
          createdAt: new Date(boundary.getTime() + 30_000),
        },
      ],
    });
  });

  afterAll(async () => {
    if (!ctx) return;
    await ctx.prisma.analyticsEvent.deleteMany({
      where: { anonymousId: { in: [anonYesterday, anonToday] } },
    });
    if (userId) await ctx.prisma.user.deleteMany({ where: { id: userId } });
    await ctx.prisma.$disconnect();
    await ctx.fastify.close();
  });

  it("относит событие до полуночи МСК ко вчера, а после — к сегодня", async () => {
    const afterTs = await analytics.getTimeseries(2);
    const before = (date: string) =>
      beforeTs.points.find((p) => p.date === date);
    const after = (date: string) => afterTs.points.find((p) => p.date === date);

    expect(
      (after(yesterdayDate)?.visitors ?? 0) -
        (before(yesterdayDate)?.visitors ?? 0),
    ).toBe(1);
    expect(
      (after(todayDate)?.visitors ?? 0) - (before(todayDate)?.visitors ?? 0),
    ).toBe(1);
    expect(
      (after(yesterdayDate)?.dau ?? 0) - (before(yesterdayDate)?.dau ?? 0),
    ).toBe(1);
    expect((after(todayDate)?.dau ?? 0) - (before(todayDate)?.dau ?? 0)).toBe(
      1,
    );
  });

  it("считает DAU и посетителей сегодня только по событию после полуночи", async () => {
    const afterMetrics = await analytics.getMetrics();

    expect(afterMetrics.dau - beforeMetrics.dau).toBe(1);
    expect(
      afterMetrics.uniqueVisitorsToday - beforeMetrics.uniqueVisitorsToday,
    ).toBe(1);
  });
});

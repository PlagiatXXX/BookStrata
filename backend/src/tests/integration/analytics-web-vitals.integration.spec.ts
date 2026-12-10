import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createTestServer } from "./helpers.js";
import type { TestContext } from "./helpers.js";
import { createAnalyticsService } from "../../modules/analytics/analytics.service.js";
import type { WebVitalsResult } from "../../modules/analytics/analytics.types.js";

/**
 * Проверяет реальный SQL queryWebVitals на настоящей БД: cap аномального INP,
 * дедуп повторов по meta.id, отсечку целочисленной эпохи CLS (до 2026-12-07),
 * группировку страниц по path без query, samples только по LCP.
 * Тест НЕ очищает базу: baseline + дельты, свои строки по маркеру.
 */
describe("Analytics web vitals (SQL aggregation)", () => {
  const marker = `itwv-${Date.now()}`;
  const base = `/itwv-${marker}`;
  const now = new Date();

  let ctx: TestContext;
  let analytics: ReturnType<typeof createAnalyticsService>;
  let before: WebVitalsResult;

  const metric = (after: WebVitalsResult, name: string) =>
    after.metrics.find((m) => m.name === name);

  beforeAll(async () => {
    ctx = await createTestServer();
    analytics = createAnalyticsService(ctx.prisma);
    before = await analytics.getWebVitals(365);

    const row = (
      meta: Record<string, unknown>,
      url: string,
      deviceType: string,
      createdAt: Date = now,
    ) => ({
      event: "web_vitals",
      anonymousId: `${marker}-anon`,
      url,
      deviceType,
      createdAt,
      meta: { itMarker: marker, navigationType: "navigate", ...meta },
    });

    await ctx.prisma.analyticsEvent.createMany({
      data: [
        // INP-мусор от замороженной вкладки: один id, три репорта с гигантскими значениями
        row({ name: "INP", value: 371000000, rating: "poor", id: `${marker}-garbage` }, `${base}/shelf`, "mobile"),
        row({ name: "INP", value: 371500000, rating: "poor", id: `${marker}-garbage` }, `${base}/shelf`, "mobile"),
        row({ name: "INP", value: 372000000, rating: "poor", id: `${marker}-garbage` }, `${base}/shelf`, "mobile"),
        // INP живые mobile: два обычных + один с дублем (120 → 180, финальное берём одно)
        row({ name: "INP", value: 100, rating: "good", id: `${marker}-inp-1` }, `${base}/shelf`, "mobile"),
        row({ name: "INP", value: 150, rating: "good", id: `${marker}-inp-2` }, `${base}/shelf`, "mobile"),
        row({ name: "INP", value: 120, rating: "good", id: `${marker}-inp-3` }, `${base}/shelf`, "mobile"),
        row({ name: "INP", value: 180, rating: "good", id: `${marker}-inp-3` }, `${base}/shelf`, "mobile"),
        // CLS до границы эпох: целое значение 1 при rating poor — должно быть исключено
        row(
          { name: "CLS", value: 1, rating: "poor", id: `${marker}-cls-old` },
          `${base}/collections`,
          "desktop",
          new Date("2026-12-07T10:00:00Z"),
        ),
        // CLS после границы: две poor + одна good (collections) и одна poor на dune
        row({ name: "CLS", value: 0.5, rating: "poor", id: `${marker}-cls-1` }, `${base}/collections`, "desktop"),
        row({ name: "CLS", value: 0.4, rating: "poor", id: `${marker}-cls-2` }, `${base}/collections`, "desktop"),
        row({ name: "CLS", value: 0.01, rating: "good", id: `${marker}-cls-3` }, `${base}/collections`, "desktop"),
        row({ name: "CLS", value: 0.3, rating: "poor", id: `${marker}-cls-4` }, `${base}/dune`, "desktop"),
        // LCP страницы dune: 5 замеров, два URL с query — группировка обязана склеить в path
        row({ name: "LCP", value: 3000, rating: "needs-improvement", id: `${marker}-lcp-1` }, `${base}/dune`, "desktop"),
        row({ name: "LCP", value: 3100, rating: "needs-improvement", id: `${marker}-lcp-2` }, `${base}/dune?ysclid=aaa`, "desktop"),
        row({ name: "LCP", value: 3200, rating: "needs-improvement", id: `${marker}-lcp-3` }, `${base}/dune?ysclid=bbb`, "desktop"),
        row({ name: "LCP", value: 3300, rating: "needs-improvement", id: `${marker}-lcp-4` }, `${base}/dune`, "desktop"),
        row({ name: "LCP", value: 3400, rating: "needs-improvement", id: `${marker}-lcp-5` }, `${base}/dune?utm_source=x`, "desktop"),
        // Страница с 2 LCP — не должна попасть в худшие (порог именно по LCP)
        row({ name: "LCP", value: 9000, rating: "poor", id: `${marker}-lcp-6` }, `${base}/short`, "desktop"),
        row({ name: "LCP", value: 9500, rating: "poor", id: `${marker}-lcp-7` }, `${base}/short`, "desktop"),
      ],
    });
  });

  afterAll(async () => {
    if (!ctx) return;
    await ctx.prisma.analyticsEvent.deleteMany({
      where: { meta: { path: ["itMarker"], equals: marker } },
    });
    await ctx.prisma.$disconnect();
  });

  it("INP: мусор отсечён, дубли склеены — ровно +3 замера, p75 реалистичный", async () => {
    const after = await analytics.getWebVitals(365);
    const inpBefore = metric(before, "INP");
    const inpAfter = metric(after, "INP");

    expect(inpAfter).toBeDefined();
    expect(inpAfter!.samples - (inpBefore?.samples ?? 0)).toBe(3);
    expect(inpAfter!.p75).not.toBeNull();
    expect(inpAfter!.p75!).toBeLessThanOrEqual(10000);
  });

  it("CLS: до-граничная строка исключена, после — учитываются (+4, poor +3)", async () => {
    const after = await analytics.getWebVitals(365);
    const clsBefore = metric(before, "CLS");
    const clsAfter = metric(after, "CLS");

    expect(clsAfter).toBeDefined();
    expect(clsAfter!.samples - (clsBefore?.samples ?? 0)).toBe(4);
    expect(clsAfter!.poor - (clsBefore?.poor ?? 0)).toBe(3);
  });

  it("По устройствам: mobile INP samples +3, desktop CLS samples +4 от новых строк", async () => {
    const after = await analytics.getWebVitals(365);
    const mobBefore = before.byDevice.find((d) => d.deviceType === "mobile");
    const mobAfter = after.byDevice.find((d) => d.deviceType === "mobile");
    const deskBefore = before.byDevice.find((d) => d.deviceType === "desktop");
    const deskAfter = after.byDevice.find((d) => d.deviceType === "desktop");

    expect(mobAfter).toBeDefined();
    expect(mobAfter!.inpSamples - (mobBefore?.inpSamples ?? 0)).toBe(3);
    expect(mobAfter!.inpP75).not.toBeNull();
    expect(mobAfter!.inpP75!).toBeLessThanOrEqual(10000);
    expect(deskAfter!.clsSamples - (deskBefore?.clsSamples ?? 0)).toBe(4);
  });

  it("Худшие страницы: path без query, samples = LCP-замеры, CLS присутствует, short отсутствует", async () => {
    const after = await analytics.getWebVitals(365);

    const dune = after.worstPages.find((p) => p.url === `${base}/dune`);
    expect(dune).toBeDefined();
    expect(dune!.lcpSamples).toBe(5);
    expect(dune!.lcpP75).toBe(3300);
    expect(dune!.clsSamples).toBe(1);
    expect(dune!.clsP75).toBe(0.3);
    expect(after.worstPages.some((p) => p.url === `${base}/short`)).toBe(false);
    expect(after.worstPages.some((p) => p.url.includes("ysclid"))).toBe(false);
  });
});

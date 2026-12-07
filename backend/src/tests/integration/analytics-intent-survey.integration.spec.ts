import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createTestServer } from "./helpers.js";
import type { TestContext } from "./helpers.js";
import { createAnalyticsService } from "../../modules/analytics/analytics.service.js";
import type { IntentSurveyReport } from "../../modules/analytics/analytics.types.js";

/**
 * Проверяет реальный SQL агрегации опроса о цели визита на настоящей БД:
 * склейку повторов по surveyInstanceId, приоритет ответа над закрытием,
 * выбор последнего ответа, фильтр источника и доли.
 *
 * Тест НЕ очищает базу: сидит события с уникальным маркером, сравнивает
 * результат с baseline и удаляет в конце только собственные строки.
 */
describe("Analytics intent survey (SQL aggregation)", () => {
  const marker = `it-${Date.now()}`;
  const instance = (name: string) => `${marker}-${name}`;

  let ctx: TestContext;
  let analytics: ReturnType<typeof createAnalyticsService>;
  let baseline: IntentSurveyReport;
  let baselineSearch: IntentSurveyReport;

  beforeAll(async () => {
    ctx = await createTestServer();
    analytics = createAnalyticsService(ctx.prisma);

    baseline = await analytics.getIntentSurveyReport({ days: 30 });
    baselineSearch = await analytics.getIntentSurveyReport({
      days: 30,
      sourceGroup: "search",
    });

    const row = (
      event: string,
      name: string | null,
      meta: Record<string, unknown>,
      anonymousId?: string,
    ) => ({
      event,
      anonymousId: anonymousId ?? null,
      meta: { ...(name ? { surveyInstanceId: instance(name) } : {}), itMarker: marker, ...meta },
    });

    await ctx.prisma.analyticsEvent.createMany({
      data: [
        // i1: два показа, два ответа (должен победить последний — information)
        row("intent_survey_shown", "i1", { sourceGroup: "search" }, `${marker}-anon-1`),
        row("intent_survey_shown", "i1", { sourceGroup: "search" }, `${marker}-anon-1`),
        row("intent_survey_answered", "i1", { intent: "buy" }, `${marker}-anon-1`),
        row("intent_survey_answered", "i1", { intent: "information" }, `${marker}-anon-1`),
        // i2: показан и закрыт, без anonymousId
        row("intent_survey_shown", "i2", { sourceGroup: "unknown" }),
        row("intent_survey_dismissed", "i2", {}),
        // i3: только показан + невалидный intent (игнорируется)
        row("intent_survey_shown", "i3", { sourceGroup: "search" }, `${marker}-anon-3`),
        row("intent_survey_answered", "i3", { intent: "nonsense" }, `${marker}-anon-3`),
        // пустой instanceId отбрасывается
        row("intent_survey_shown", null, { sourceGroup: "search" }),
      ],
    });
  });

  afterAll(async () => {
    if (!ctx) return;
    // Удаляем только собственные события теста, не трогая остальную базу.
    await ctx.prisma.analyticsEvent.deleteMany({
      where: { meta: { path: ["itMarker"], equals: marker } },
    });
    await ctx.prisma.$disconnect();
    await ctx.fastify.close();
  });

  it("сводит показы, разделяет ответы/закрытия и берёт последний ответ", async () => {
    const result = await analytics.getIntentSurveyReport({ days: 30 });

    expect(result.impressions - baseline.impressions).toBe(3);
    expect(result.answeredImpressions - baseline.answeredImpressions).toBe(1);
    expect(result.dismissedImpressions - baseline.dismissedImpressions).toBe(1);
    expect(result.incompleteImpressions - baseline.incompleteImpressions).toBe(1);
    expect(result.uniqueBrowsersWithShown - baseline.uniqueBrowsersWithShown).toBe(2);
    expect(result.uniqueBrowsersWithAnswer - baseline.uniqueBrowsersWithAnswer).toBe(1);

    const infoBefore =
      baseline.intents.find((i) => i.intent === "information")?.count ?? 0;
    const infoAfter =
      result.intents.find((i) => i.intent === "information")?.count ?? 0;
    expect(infoAfter - infoBefore).toBe(1);
  });

  it("фильтрует по sourceGroup показа", async () => {
    const result = await analytics.getIntentSurveyReport({
      days: 30,
      sourceGroup: "search",
    });

    expect(result.impressions - baselineSearch.impressions).toBe(2);
    expect(result.answeredImpressions - baselineSearch.answeredImpressions).toBe(1);
    expect(result.dismissedImpressions - baselineSearch.dismissedImpressions).toBe(0);
    expect(result.incompleteImpressions - baselineSearch.incompleteImpressions).toBe(1);
  });
});

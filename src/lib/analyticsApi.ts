import { apiClient } from "./api-client";

export interface AnalyticsEvent {
  id: string;
  userId: number | null;
  anonymousId: string | null;
  sessionId: string | null;
  event: string;
  meta: Record<string, unknown> | null;
  url: string | null;
  ip: string | null;
  userAgent: string | null;
  deviceType: string | null;
  browser: string | null;
  os: string | null;
  referrer: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  createdAt: string;
  username: string | null;
}

export interface AnalyticsResult {
  events: AnalyticsEvent[];
  nextCursor: string | null;
  total: number;
}

export interface EventCount {
  event: string;
  count: number;
}

export interface AnalyticsSummary {
  todayTotal: number;
  todayByEvent: EventCount[];
  weekTotal: number;
  weekByEvent: EventCount[];
}

export interface MetricsResult {
  dau: number;
  wau?: number;
  mau: number;
  stickiness: number;
  churn: number;
  churnRate: number;
  uniqueVisitorsToday: number;
  deltas?: {
    dauYesterday: number;
    visitorsYesterday: number;
    newUsersToday: number;
    newUsersYesterday: number;
    dauPctChange: number | null;
    visitorsPctChange: number | null;
  };
}

export interface FunnelStage {
  name: string;
  count: number;
  conversionFromPrev?: number | null;
  conversionFromStart?: number | null;
}

export interface FunnelResult {
  stages: FunnelStage[];
  activation?: {
    days: number;
    stages: FunnelStage[];
  };
  acquisition?: {
    days: number;
    stages: FunnelStage[];
  };
}

export interface CohortWindowStat {
  eligible: number;
  retained: number;
  rate: number | null;
}

export interface WeeklyCohortRow {
  weekStart: string;
  cohortSize: number;
  retentionByWeek: Array<number | null>;
}

export interface RetentionResult {
  d1: number | null;
  d7: number | null;
  d30: number | null;
  cohorts?: {
    d1: CohortWindowStat;
    d7: CohortWindowStat;
    d30: CohortWindowStat;
  };
  weeklyMatrix?: WeeklyCohortRow[];
}

export interface TimeseriesPoint {
  date: string;
  visitors: number;
  dau: number;
  registrations: number;
  tierlists: number;
  searches: number;
  aiRequests: number;
}

export interface TimeseriesResult {
  days: number;
  points: TimeseriesPoint[];
}

export interface InsightsResult {
  days: number;
  topPages: Array<{ url: string; views: number; uniqueVisitors: number }>;
  topSearches: Array<{
    query: string;
    count: number;
    avgResults: number | null;
  }>;
  zeroResultSearches: Array<{ query: string; count: number }>;
  devices: Array<{ deviceType: string; count: number }>;
  browsers: Array<{ browser: string; count: number }>;
  sources: Array<{ source: string; visits: number; uniqueVisitors: number }>;
  features: {
    aiLibrarianMessages: number;
    aiAvatars: number;
    dnaStarted: number;
    dnaSealed: number;
    dnaDuels: number;
    dnaShared: number;
    exportsPng: number;
    shares: number;
    donateOpens: number;
    donateCopies: number;
  };
}

export interface UserJourneyResult {
  user: {
    userId: number;
    username: string;
    avatarUrl: string | null;
    role: string;
    isPro: boolean;
    createdAt: string;
    lastActivityAt: string | null;
    totalActiveMinutes: number;
    tierListsCount: number;
    commentsCount: number;
    likesGivenCount: number;
  } | null;
  anonymousId: string | null;
  firstSource: {
    referrer: string | null;
    utmSource: string | null;
    utmMedium: string | null;
    utmCampaign: string | null;
  } | null;
  devices: string[];
  events: AnalyticsEvent[];
}

export interface AbBookTestVariantStats {
  exposures: number;
  uniqueVisitors: number;
  dwellSamples: number;
  medianSeconds: number | null;
  p75Seconds: number | null;
  avgSeconds: number | null;
  bounceRatePct: number | null;
  avgScrollPct: number | null;
  interactionRatePct: number | null;
  ctaClicks: number;
}

export interface AbBookTestDeviceRow {
  deviceType: string;
  aSamples: number;
  bSamples: number;
  aMedianSeconds: number | null;
  bMedianSeconds: number | null;
  aBounceRatePct: number | null;
  bBounceRatePct: number | null;
}

export interface AbBookTestResult {
  experiment: string;
  days: number;
  splitPctA: number | null;
  splitPctB: number | null;
  variants: {
    A: AbBookTestVariantStats;
    B: AbBookTestVariantStats;
  };
  byDevice: AbBookTestDeviceRow[];
}

export interface WebVitalsMetricRow {
  name: string;
  samples: number;
  p50: number | null;
  p75: number | null;
  good: number;
  needsImprovement: number;
  poor: number;
}

export interface WebVitalsDeviceRow {
  deviceType: string;
  lcpSamples: number;
  inpSamples: number;
  clsSamples: number;
  lcpP75: number | null;
  inpP75: number | null;
  clsP75: number | null;
}

export interface WebVitalsPageRow {
  url: string;
  lcpSamples: number;
  clsSamples: number;
  lcpP75: number | null;
  inpP75: number | null;
  clsP75: number | null;
}

export interface WebVitalsResult {
  days: number;
  metrics: WebVitalsMetricRow[];
  byDevice: WebVitalsDeviceRow[];
  worstPages: WebVitalsPageRow[];
}

export interface AnalyticsQuery {
  event?: string;
  excludeEvents?: string;
  userId?: number;
  anonymousId?: string;
  sessionId?: string;
  search?: string;
  from?: string;
  to?: string;
  limit?: number;
  cursor?: string;
}

export function apiGetAnalytics({
  event,
  excludeEvents,
  userId,
  anonymousId,
  sessionId,
  search,
  from,
  to,
  limit,
  cursor,
}: AnalyticsQuery) {
  const queryParams: Record<
    string,
    string | number | boolean | null | undefined
  > = {
    ...(event && { event }),
    ...(excludeEvents && { excludeEvents }),
    ...(userId !== undefined && { userId }),
    ...(anonymousId && { anonymousId }),
    ...(sessionId && { sessionId }),
    ...(search && { search }),
    ...(from && { from }),
    ...(to && { to }),
    ...(limit !== undefined && { limit }),
    ...(cursor && { cursor }),
  };
  return apiClient.get<AnalyticsResult>("/admin/analytics/events", queryParams);
}

export function apiGetAnalyticsSummary() {
  return apiClient.get<AnalyticsSummary>("/admin/analytics/summary");
}

export function apiGetAnalyticsMetrics() {
  return apiClient.get<MetricsResult>("/admin/analytics/metrics");
}

export function apiGetAnalyticsFunnel(days: number = 30) {
  return apiClient.get<FunnelResult>("/admin/analytics/funnel", { days });
}

export function apiGetAnalyticsRetention() {
  return apiClient.get<RetentionResult>("/admin/analytics/retention");
}

export function apiGetAnalyticsTimeseries(days: number = 30) {
  return apiClient.get<TimeseriesResult>("/admin/analytics/timeseries", {
    days,
  });
}

export function apiGetAnalyticsInsights(days: number = 30) {
  return apiClient.get<InsightsResult>("/admin/analytics/insights", { days });
}

export function apiGetUserJourney(params: {
  userId?: number;
  anonymousId?: string;
}) {
  return apiClient.get<UserJourneyResult>(
    "/admin/analytics/user-journey",
    params,
  );
}

export type IntentSurveySourceGroup = "search" | "unknown";
export type IntentSurveyIntent =
  | "download"
  | "read_online"
  | "listen"
  | "buy"
  | "information"
  | "opinions"
  | "other";

export interface IntentSurveyReport {
  days: number;
  sourceGroup: IntentSurveySourceGroup | null;
  impressions: number;
  respondents: number;
  answeredImpressions: number;
  dismissedImpressions: number;
  incompleteImpressions: number;
  uniqueBrowsersWithShown: number;
  uniqueBrowsersWithAnswer: number;
  answerRate: number | null;
  dismissRate: number | null;
  intents: Array<{
    intent: IntentSurveyIntent;
    count: number;
    share: number | null;
  }>;
}

/** §9.4–9.5: сводка полезности книжных страниц по двум инлайн-вопросам */
export type BookQuestionId = "facts_value" | "guide_value";

export interface BookQuestionSummary {
  question: BookQuestionId;
  shown: number;
  answered: number;
  yes: number;
  no: number;
  /** «Уже читал» — отдельно от «Нет» */
  alreadyRead: number;
  /** Доля «Да» среди «Да» + «Нет»; null без пар ответов */
  usefulness: number | null;
  /** Мало данных — результат предварительный */
  preliminary: boolean;
}

export interface BookQuestionBookRow extends BookQuestionSummary {
  bookId: number;
  bookSlug: string | null;
  bookTitle: string | null;
}

export interface BookQuestionsReport {
  days: number;
  sourceGroup: "search" | "unknown" | null;
  questions: BookQuestionSummary[];
  books: BookQuestionBookRow[];
}

export function apiGetIntentSurveyReport(
  days: number = 30,
  sourceGroup?: "search" | "unknown",
) {
  return apiClient.get<IntentSurveyReport>("/admin/analytics/intent-survey", {
    days,
    ...(sourceGroup ? { sourceGroup } : {}),
  });
}

export function apiGetBookQuestionsReport(
  days: number = 30,
  sourceGroup?: "search" | "unknown",
) {
  return apiClient.get<BookQuestionsReport>("/admin/analytics/book-questions", {
    days,
    ...(sourceGroup ? { sourceGroup } : {}),
  });
}

export function apiGetAbBookTest(days: number = 30) {
  return apiClient.get<AbBookTestResult>("/admin/analytics/ab-book-test", {
    days,
  });
}

export function apiGetWebVitals(days: number = 30) {
  return apiClient.get<WebVitalsResult>("/admin/analytics/web-vitals", {
    days,
  });
}

// Транспорт очереди вынесен в analyticsQueue; реэкспорт сохраняет прежний API.
export {
  apiTrackEvent,
  flushAnalyticsQueue,
  _resetAnalyticsQueueForTests,
} from "./analyticsQueue";


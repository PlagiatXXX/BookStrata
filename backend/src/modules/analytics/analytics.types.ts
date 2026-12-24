export interface TrackPayload {
  userId?: number | null;
  anonymousId?: string | null;
  sessionId?: string | null;
  event: string;
  meta?: Record<string, unknown>;
  url?: string;
  /** Клиентское время возникновения события (epoch ms). См. buildEventData. */
  clientTs?: number | null;
  ip?: string;
  userAgent?: string;
  referrer?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
}

export interface AnalyticsEventRow {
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

export interface AnalyticsQuery {
  event?: string;
  excludeEvents?: string[];
  userId?: number;
  anonymousId?: string;
  sessionId?: string;
  search?: string;
  from?: string;
  to?: string;
  limit: number;
  cursor?: string;
}

export interface AnalyticsResult {
  events: AnalyticsEventRow[];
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
  wau: number;
  mau: number;
  stickiness: number;
  churn: number;
  churnRate: number;
  uniqueVisitorsToday: number;
  deltas: {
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
  activation: {
    days: number;
    stages: FunnelStage[];
  };
  acquisition: {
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
  cohorts: {
    d1: CohortWindowStat;
    d7: CohortWindowStat;
    d30: CohortWindowStat;
  };
  weeklyMatrix: WeeklyCohortRow[];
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
  events: AnalyticsEventRow[];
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

export interface IntentSurveyReportQuery {
  days: number;
  sourceGroup?: IntentSurveySourceGroup;
}

export interface IntentSurveyIntentCount {
  intent: IntentSurveyIntent;
  count: number;
  share: number | null;
}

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
  intents: IntentSurveyIntentCount[];
}

// ── §9.4–9.5: полезность книжных страниц (два инлайн-вопроса) ─────────

export type BookQuestionId = "facts_value" | "guide_value";

export type BookQuestionAnswerValue = "yes" | "no" | "already_read";

/** Сводка по одному вопросу: показы, ответы и доля полезности */
export interface BookQuestionSummary {
  question: BookQuestionId;
  /** Уникальные браузеры, которым вопрос был реально показан */
  shown: number;
  answered: number;
  yes: number;
  no: number;
  /** «Уже читал» — отдельно от «Нет» (§9.4) */
  alreadyRead: number;
  /** Доля «Да» среди «Да» + «Нет»; null, если отвечали только «Уже читал» */
  usefulness: number | null;
  /** Мало ответов — результат предварительный (§9.5) */
  preliminary: boolean;
}

/** Строка таблицы по книге — те же показатели, что у сводки */
export interface BookQuestionBookRow extends BookQuestionSummary {
  bookId: number;
  bookSlug: string | null;
  bookTitle: string | null;
}

export interface BookQuestionsReport {
  days: number;
  sourceGroup: IntentSurveySourceGroup | null;
  questions: BookQuestionSummary[];
  books: BookQuestionBookRow[];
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

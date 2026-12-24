import { Prisma, type PrismaClient } from "@prisma/client";
import type {
  AbBookTestDeviceRow,
  AbBookTestResult,
  AbBookTestVariantStats,
  CohortWindowStat,
  FunnelResult,
  FunnelStage,
  InsightsResult,
  IntentSurveyIntent,
  IntentSurveySourceGroup,
  MetricsResult,
  RetentionResult,
  TimeseriesPoint,
  WeeklyCohortRow,
  WebVitalsDeviceRow,
  WebVitalsMetricRow,
  WebVitalsPageRow,
  WebVitalsResult,
} from "./analytics.types.js";

function excludedEventsFilterSql(excludedIds: number[], alias = "ae"): Prisma.Sql {
  if (excludedIds.length === 0) return Prisma.empty;
  const col = Prisma.raw(`${alias}."userId"`);
  return Prisma.sql`AND (${col} IS NULL OR ${col} NOT IN (${Prisma.join(excludedIds)}))`;
}

function excludedUsersFilterSql(excludedIds: number[], alias = "u"): Prisma.Sql {
  if (excludedIds.length === 0) return Prisma.empty;
  const col = Prisma.raw(`${alias}."id"`);
  return Prisma.sql`AND ${col} NOT IN (${Prisma.join(excludedIds)})`;
}

function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return current > 0 ? 100 : null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function calcRate(retained: number, eligible: number): number | null {
  if (eligible === 0) return null;
  return Math.round((retained / eligible) * 10000) / 100;
}

function enrichFunnelStages(rawStages: Array<{ name: string; count: number }>): FunnelStage[] {
  const firstCount = rawStages[0]?.count ?? 0;
  return rawStages.map((s, idx) => {
    const prevCount = idx > 0 ? rawStages[idx - 1]!.count : 0;
    return {
      name: s.name,
      count: s.count,
      conversionFromPrev:
        idx > 0 && prevCount > 0 ? Math.round((s.count / prevCount) * 1000) / 10 : null,
      conversionFromStart:
        idx > 0 && firstCount > 0 ? Math.round((s.count / firstCount) * 1000) / 10 : null,
    };
  });
}

export async function queryMetrics(
  prisma: PrismaClient,
  excludedIds: number[],
): Promise<MetricsResult> {
  const evFilter = excludedEventsFilterSql(excludedIds, "ae");
  const uFilter = excludedUsersFilterSql(excludedIds, "u");

  const [eventRows, regRows] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        dau: bigint;
        dau_yesterday: bigint;
        wau: bigint;
        mau: bigint;
        prev_mau: bigint;
        retained_from_prev_mau: bigint;
        visitors_today: bigint;
        visitors_yesterday: bigint;
      }>
    >`
      WITH msk_bounds AS (
        SELECT
          (NOW() AT TIME ZONE 'Europe/Moscow')::date AS today_msk
      ),
      user_windows AS (
        SELECT
          ae."userId",
          BOOL_OR((ae."created_at" + INTERVAL '3 hours')::date = b.today_msk) AS active_today,
          BOOL_OR((ae."created_at" + INTERVAL '3 hours')::date = b.today_msk - 1) AS active_yesterday,
          BOOL_OR((ae."created_at" + INTERVAL '3 hours')::date >= b.today_msk - 6) AS active_7d,
          BOOL_OR((ae."created_at" + INTERVAL '3 hours')::date >= b.today_msk - 29) AS active_30d,
          BOOL_OR(
            (ae."created_at" + INTERVAL '3 hours')::date >= b.today_msk - 59
            AND (ae."created_at" + INTERVAL '3 hours')::date < b.today_msk - 29
          ) AS active_prev_30d
        FROM "analytics_events" ae
        CROSS JOIN msk_bounds b
        WHERE ae."userId" IS NOT NULL
          AND ae."created_at" >= ((b.today_msk - 59)::timestamp - INTERVAL '3 hours')
          ${evFilter}
        GROUP BY ae."userId"
      ),
      visitors AS (
        SELECT
          COUNT(DISTINCT COALESCE(ae."anonymous_id", ae."ip")) FILTER (
            WHERE (ae."created_at" + INTERVAL '3 hours')::date = b.today_msk
          ) AS visitors_today,
          COUNT(DISTINCT COALESCE(ae."anonymous_id", ae."ip")) FILTER (
            WHERE (ae."created_at" + INTERVAL '3 hours')::date = b.today_msk - 1
          ) AS visitors_yesterday
        FROM "analytics_events" ae
        CROSS JOIN msk_bounds b
        WHERE COALESCE(ae."anonymous_id", ae."ip") IS NOT NULL
          AND ae."created_at" >= ((b.today_msk - 1)::timestamp - INTERVAL '3 hours')
          ${evFilter}
      )
      SELECT
        COALESCE((SELECT COUNT(*) FILTER (WHERE active_today) FROM user_windows), 0) AS dau,
        COALESCE((SELECT COUNT(*) FILTER (WHERE active_yesterday) FROM user_windows), 0) AS dau_yesterday,
        COALESCE((SELECT COUNT(*) FILTER (WHERE active_7d) FROM user_windows), 0) AS wau,
        COALESCE((SELECT COUNT(*) FILTER (WHERE active_30d) FROM user_windows), 0) AS mau,
        COALESCE((SELECT COUNT(*) FILTER (WHERE active_prev_30d) FROM user_windows), 0) AS prev_mau,
        COALESCE((SELECT COUNT(*) FILTER (WHERE active_prev_30d AND active_30d) FROM user_windows), 0) AS retained_from_prev_mau,
        COALESCE((SELECT visitors_today FROM visitors), 0) AS visitors_today,
        COALESCE((SELECT visitors_yesterday FROM visitors), 0) AS visitors_yesterday
    `,
    prisma.$queryRaw<Array<{ new_today: bigint; new_yesterday: bigint }>>`
      WITH msk_bounds AS (
        SELECT (NOW() AT TIME ZONE 'Europe/Moscow')::date AS today_msk
      )
      SELECT
        COUNT(*) FILTER (WHERE (u."created_at" + INTERVAL '3 hours')::date = b.today_msk) AS new_today,
        COUNT(*) FILTER (WHERE (u."created_at" + INTERVAL '3 hours')::date = b.today_msk - 1) AS new_yesterday
      FROM "User" u
      CROSS JOIN msk_bounds b
      WHERE (u."created_at" + INTERVAL '3 hours')::date >= b.today_msk - 1
        ${uFilter}
    `,
  ]);

  const row = eventRows[0];
  const reg = regRows[0];

  const dau = Number(row?.dau ?? 0);
  const dauYesterday = Number(row?.dau_yesterday ?? 0);
  const wau = Number(row?.wau ?? 0);
  const mau = Number(row?.mau ?? 0);
  const prevMau = Number(row?.prev_mau ?? 0);
  const retainedFromPrevMau = Number(row?.retained_from_prev_mau ?? 0);
  const uniqueVisitorsToday = Number(row?.visitors_today ?? 0);
  const visitorsYesterday = Number(row?.visitors_yesterday ?? 0);
  const newUsersToday = Number(reg?.new_today ?? 0);
  const newUsersYesterday = Number(reg?.new_yesterday ?? 0);

  const churn = Math.max(0, prevMau - retainedFromPrevMau);
  const churnRate = prevMau > 0 ? Math.round((churn / prevMau) * 10000) / 100 : 0;
  const stickiness = mau > 0 ? Math.round((dau / mau) * 10000) / 100 : 0;

  return {
    dau,
    wau,
    mau,
    stickiness,
    churn,
    churnRate,
    uniqueVisitorsToday,
    deltas: {
      dauYesterday,
      visitorsYesterday,
      newUsersToday,
      newUsersYesterday,
      dauPctChange: pctChange(dau, dauYesterday),
      visitorsPctChange: pctChange(uniqueVisitorsToday, visitorsYesterday),
    },
  };
}

export async function queryFunnels(
  prisma: PrismaClient,
  excludedIds: number[],
  days: number,
): Promise<FunnelResult> {
  const safeDays = Math.max(1, Math.min(days, 365));
  const evFilter = excludedEventsFilterSql(excludedIds, "ae");
  const uFilter = excludedUsersFilterSql(excludedIds, "u");

  const [activationRows, acquisitionRows] = await Promise.all([
    prisma.$queryRaw<
      Array<{ step1: bigint; step2: bigint; step3: bigint; step4: bigint }>
    >`
      WITH cohort AS (
        SELECT u."id", u."created_at" AS reg_at
        FROM "User" u
        WHERE u."created_at" >= NOW() - (${safeDays} * INTERVAL '1 day')
          ${uFilter}
      ),
      step2 AS (
        SELECT c."id", MIN(ae."created_at") AS at
        FROM cohort c
        JOIN "analytics_events" ae ON ae."userId" = c."id"
        WHERE ae."event" = 'tierlist_create'
          AND ae."created_at" >= c.reg_at
        GROUP BY c."id"
      ),
      step3 AS (
        SELECT s2."id", MIN(ae."created_at") AS at
        FROM step2 s2
        JOIN "analytics_events" ae ON ae."userId" = s2."id"
        WHERE ae."event" IN ('book_placed', 'tierlist_save', 'book_add')
          AND ae."created_at" >= s2.at
        GROUP BY s2."id"
      ),
      step4 AS (
        SELECT s3."id", MIN(ae."created_at") AS at
        FROM step3 s3
        JOIN "analytics_events" ae ON ae."userId" = s3."id"
        WHERE ae."event" IN ('tierlist_publish', 'export_png', 'share_clicked')
          AND ae."created_at" >= s3.at
        GROUP BY s3."id"
      )
      SELECT
        (SELECT COUNT(*) FROM cohort) AS step1,
        (SELECT COUNT(*) FROM step2) AS step2,
        (SELECT COUNT(*) FROM step3) AS step3,
        (SELECT COUNT(*) FROM step4) AS step4
    `,
    prisma.$queryRaw<
      Array<{ step1: bigint; step2: bigint; step3: bigint; step4: bigint }>
    >`
      WITH visitors AS (
        SELECT ae."anonymous_id", MIN(ae."created_at") AS at
        FROM "analytics_events" ae
        WHERE ae."anonymous_id" IS NOT NULL
          AND ae."created_at" >= NOW() - (${safeDays} * INTERVAL '1 day')
          AND ae."event" IN ('session_start', 'page_view')
          ${evFilter}
        GROUP BY ae."anonymous_id"
      ),
      engaged AS (
        SELECT v."anonymous_id", MIN(ae."created_at") AS at
        FROM visitors v
        JOIN "analytics_events" ae ON ae."anonymous_id" = v."anonymous_id"
        WHERE ae."created_at" >= v.at
          AND (
            ae."event" LIKE 'cta.landing.try_template_%'
            OR ae."event" IN ('cta.landing.start_free_hero', 'cta.landing.try_reading_dna', 'dna_started', 'book_search', 'tierlist_create')
          )
        GROUP BY v."anonymous_id"
      ),
      auth_intent AS (
        SELECT e."anonymous_id", MIN(ae."created_at") AS at
        FROM engaged e
        JOIN "analytics_events" ae ON ae."anonymous_id" = e."anonymous_id"
        WHERE ae."created_at" >= e.at
          AND ae."event" IN (
            'auth.register_landing', 'auth.tab_register', 'auth.submit_register',
            'auth.login_landing', 'auth.login_header', 'cta.landing.register_after_try',
            'cta.landing.create_account_final'
          )
        GROUP BY e."anonymous_id"
      ),
      registered AS (
        SELECT ai."anonymous_id", MIN(ae."created_at") AS at
        FROM auth_intent ai
        JOIN "analytics_events" ae ON ae."anonymous_id" = ai."anonymous_id"
        WHERE ae."created_at" >= ai.at
          AND ae."event" = 'user_register'
        GROUP BY ai."anonymous_id"
      )
      SELECT
        (SELECT COUNT(*) FROM visitors) AS step1,
        (SELECT COUNT(*) FROM engaged) AS step2,
        (SELECT COUNT(*) FROM auth_intent) AS step3,
        (SELECT COUNT(*) FROM registered) AS step4
    `,
  ]);

  const act = activationRows[0];
  const acq = acquisitionRows[0];

  const activationStages = enrichFunnelStages([
    { name: "Регистрация", count: Number(act?.step1 ?? 0) },
    { name: "Создание тир-листа", count: Number(act?.step2 ?? 0) },
    { name: "Наполнение / сохранение", count: Number(act?.step3 ?? 0) },
    { name: "Публикация / PNG / Шейр", count: Number(act?.step4 ?? 0) },
  ]);

  const acquisitionStages = enrichFunnelStages([
    { name: "Визит на сайт", count: Number(acq?.step1 ?? 0) },
    { name: "Взаимодействие с фичей", count: Number(acq?.step2 ?? 0) },
    { name: "Переход к регистрации", count: Number(acq?.step3 ?? 0) },
    { name: "Завершил регистрацию", count: Number(acq?.step4 ?? 0) },
  ]);

  return {
    stages: activationStages,
    activation: { days: safeDays, stages: activationStages },
    acquisition: { days: safeDays, stages: acquisitionStages },
  };
}

export async function queryRetention(
  prisma: PrismaClient,
  excludedIds: number[],
): Promise<RetentionResult> {
  const uFilter = excludedUsersFilterSql(excludedIds, "u");

  const [dayCohortRows, weeklyRows] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        d1_eligible: bigint;
        d1_retained: bigint;
        d7_eligible: bigint;
        d7_retained: bigint;
        d30_eligible: bigint;
        d30_retained: bigint;
      }>
    >`
      WITH msk AS (
        SELECT (NOW() AT TIME ZONE 'Europe/Moscow')::date AS today_msk
      ),
      regs AS (
        SELECT
          u."id",
          (u."created_at" + INTERVAL '3 hours')::date AS reg_date
        FROM "User" u
        CROSS JOIN msk
        WHERE u."created_at" >= ((msk.today_msk - 60)::timestamp - INTERVAL '3 hours')
          ${uFilter}
      ),
      active_days AS (
        SELECT DISTINCT
          ae."userId",
          (ae."created_at" + INTERVAL '3 hours')::date AS act_date
        FROM "analytics_events" ae
        CROSS JOIN msk
        WHERE ae."userId" IS NOT NULL
          AND ae."created_at" >= ((msk.today_msk - 60)::timestamp - INTERVAL '3 hours')
      ),
      flags AS (
        SELECT
          r."id",
          r.reg_date,
          EXISTS(SELECT 1 FROM active_days ad WHERE ad."userId" = r."id" AND ad.act_date = r.reg_date + 1) AS hit_d1,
          EXISTS(SELECT 1 FROM active_days ad WHERE ad."userId" = r."id" AND ad.act_date = r.reg_date + 7) AS hit_d7,
          EXISTS(SELECT 1 FROM active_days ad WHERE ad."userId" = r."id" AND ad.act_date = r.reg_date + 30) AS hit_d30
        FROM regs r
      )
      SELECT
        COUNT(*) FILTER (WHERE f.reg_date <= msk.today_msk - 1 AND f.reg_date >= msk.today_msk - 30) AS d1_eligible,
        COUNT(*) FILTER (WHERE f.reg_date <= msk.today_msk - 1 AND f.reg_date >= msk.today_msk - 30 AND f.hit_d1) AS d1_retained,
        COUNT(*) FILTER (WHERE f.reg_date <= msk.today_msk - 7 AND f.reg_date >= msk.today_msk - 37) AS d7_eligible,
        COUNT(*) FILTER (WHERE f.reg_date <= msk.today_msk - 7 AND f.reg_date >= msk.today_msk - 37 AND f.hit_d7) AS d7_retained,
        COUNT(*) FILTER (WHERE f.reg_date <= msk.today_msk - 30 AND f.reg_date >= msk.today_msk - 60) AS d30_eligible,
        COUNT(*) FILTER (WHERE f.reg_date <= msk.today_msk - 30 AND f.reg_date >= msk.today_msk - 60 AND f.hit_d30) AS d30_retained
      FROM flags f
      CROSS JOIN msk
    `,
    prisma.$queryRaw<
      Array<{
        week_start: Date;
        cohort_size: bigint;
        w0: bigint;
        w1: bigint;
        w2: bigint;
        w3: bigint;
        w4: bigint;
      }>
    >`
      WITH msk AS (
        SELECT DATE_TRUNC('week', (NOW() AT TIME ZONE 'Europe/Moscow'))::date AS current_week
      ),
      regs AS (
        SELECT
          u."id",
          DATE_TRUNC('week', (u."created_at" + INTERVAL '3 hours'))::date AS reg_week
        FROM "User" u
        CROSS JOIN msk
        WHERE u."created_at" >= ((msk.current_week - (5 * INTERVAL '1 week')) - INTERVAL '3 hours')
          ${uFilter}
      ),
      active_weeks AS (
        SELECT DISTINCT
          ae."userId",
          DATE_TRUNC('week', (ae."created_at" + INTERVAL '3 hours'))::date AS act_week
        FROM "analytics_events" ae
        CROSS JOIN msk
        WHERE ae."userId" IS NOT NULL
          AND ae."created_at" >= ((msk.current_week - (5 * INTERVAL '1 week')) - INTERVAL '3 hours')
      )
      SELECT
        r.reg_week AS week_start,
        COUNT(DISTINCT r."id") AS cohort_size,
        COUNT(DISTINCT r."id") AS w0,
        COUNT(DISTINCT r."id") FILTER (WHERE EXISTS (SELECT 1 FROM active_weeks aw WHERE aw."userId" = r."id" AND aw.act_week = (r.reg_week + INTERVAL '1 week')::date)) AS w1,
        COUNT(DISTINCT r."id") FILTER (WHERE EXISTS (SELECT 1 FROM active_weeks aw WHERE aw."userId" = r."id" AND aw.act_week = (r.reg_week + INTERVAL '2 weeks')::date)) AS w2,
        COUNT(DISTINCT r."id") FILTER (WHERE EXISTS (SELECT 1 FROM active_weeks aw WHERE aw."userId" = r."id" AND aw.act_week = (r.reg_week + INTERVAL '3 weeks')::date)) AS w3,
        COUNT(DISTINCT r."id") FILTER (WHERE EXISTS (SELECT 1 FROM active_weeks aw WHERE aw."userId" = r."id" AND aw.act_week = (r.reg_week + INTERVAL '4 weeks')::date)) AS w4
      FROM regs r
      GROUP BY r.reg_week
      ORDER BY r.reg_week DESC
    `,
  ]);

  const dc = dayCohortRows[0];
  const d1Stat: CohortWindowStat = {
    eligible: Number(dc?.d1_eligible ?? 0),
    retained: Number(dc?.d1_retained ?? 0),
    rate: calcRate(Number(dc?.d1_retained ?? 0), Number(dc?.d1_eligible ?? 0)),
  };
  const d7Stat: CohortWindowStat = {
    eligible: Number(dc?.d7_eligible ?? 0),
    retained: Number(dc?.d7_retained ?? 0),
    rate: calcRate(Number(dc?.d7_retained ?? 0), Number(dc?.d7_eligible ?? 0)),
  };
  const d30Stat: CohortWindowStat = {
    eligible: Number(dc?.d30_eligible ?? 0),
    retained: Number(dc?.d30_retained ?? 0),
    rate: calcRate(Number(dc?.d30_retained ?? 0), Number(dc?.d30_eligible ?? 0)),
  };

  const nowMskMs = Date.now() + 3 * 60 * 60 * 1000;
  const currentWeekStartMs = (() => {
    const d = new Date(nowMskMs);
    const day = d.getUTCDay();
    const diff = day === 0 ? -6 : 1 - day;
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + diff);
  })();

  const weeklyMatrix: WeeklyCohortRow[] = weeklyRows.map((w) => {
    const size = Number(w.cohort_size ?? 0);
    const weekDate = new Date(w.week_start);
    const weekStartIso = weekDate.toISOString().slice(0, 10);
    const weeksElapsed = Math.floor(
      (currentWeekStartMs - weekDate.getTime()) / (7 * 24 * 60 * 60 * 1000),
    );
    const counts = [Number(w.w0), Number(w.w1), Number(w.w2), Number(w.w3), Number(w.w4)];
    const retentionByWeek = counts.map((cnt, idx) => {
      if (idx > weeksElapsed) return null;
      return calcRate(cnt, size);
    });
    return { weekStart: weekStartIso, cohortSize: size, retentionByWeek };
  });

  return {
    d1: d1Stat.rate,
    d7: d7Stat.rate,
    d30: d30Stat.rate,
    cohorts: { d1: d1Stat, d7: d7Stat, d30: d30Stat },
    weeklyMatrix,
  };
}

export async function queryTimeseries(
  prisma: PrismaClient,
  excludedIds: number[],
  days: number,
): Promise<TimeseriesPoint[]> {
  const safeDays = Math.max(1, Math.min(days, 365));
  const lookbackDays = safeDays - 1;
  const evFilter = excludedEventsFilterSql(excludedIds, "ae");
  const uFilter = excludedUsersFilterSql(excludedIds, "u");
  const tlFilter =
    excludedIds.length > 0
      ? Prisma.sql`AND tl."userId" NOT IN (${Prisma.join(excludedIds)})`
      : Prisma.empty;

  const rows = await prisma.$queryRaw<
    Array<{
      day: Date;
      visitors: bigint;
      dau: bigint;
      registrations: bigint;
      tierlists: bigint;
      searches: bigint;
      ai_requests: bigint;
    }>
  >`
    WITH msk AS (
      SELECT (NOW() AT TIME ZONE 'Europe/Moscow')::date AS today_msk
    ),
    days AS (
      SELECT generate_series(msk.today_msk - ${lookbackDays}::int, msk.today_msk, INTERVAL '1 day')::date AS day
      FROM msk
    ),
    ev_daily AS (
      SELECT
        (ae."created_at" + INTERVAL '3 hours')::date AS day,
        COUNT(DISTINCT COALESCE(ae."anonymous_id", ae."ip")) FILTER (WHERE COALESCE(ae."anonymous_id", ae."ip") IS NOT NULL) AS visitors,
        COUNT(DISTINCT ae."userId") FILTER (WHERE ae."userId" IS NOT NULL) AS dau,
        COUNT(*) FILTER (WHERE ae."event" = 'book_search') AS searches,
        COUNT(*) FILTER (WHERE ae."event" IN ('ai_librarian_message', 'ai_librarian_suggestion', 'ai_avatar')) AS ai_requests
      FROM "analytics_events" ae
      CROSS JOIN msk
      WHERE ae."created_at" >= ((msk.today_msk - ${lookbackDays}::int)::timestamp - INTERVAL '3 hours')
        ${evFilter}
      GROUP BY 1
    ),
    reg_daily AS (
      SELECT
        (u."created_at" + INTERVAL '3 hours')::date AS day,
        COUNT(*) AS registrations
      FROM "User" u
      CROSS JOIN msk
      WHERE u."created_at" >= ((msk.today_msk - ${lookbackDays}::int)::timestamp - INTERVAL '3 hours')
        ${uFilter}
      GROUP BY 1
    ),
    tl_daily AS (
      SELECT
        (tl."created_at" + INTERVAL '3 hours')::date AS day,
        COUNT(*) AS tierlists
      FROM "tier_lists" tl
      CROSS JOIN msk
      WHERE tl."is_template" = false
        AND tl."created_at" >= ((msk.today_msk - ${lookbackDays}::int)::timestamp - INTERVAL '3 hours')
        ${tlFilter}
      GROUP BY 1
    ),
    rollup_daily AS (
      SELECT
        ds."date"::date AS day,
        MAX(CASE WHEN ds."metric_key" = 'visitors' THEN ds."unique_count" ELSE 0 END) AS visitors,
        MAX(CASE WHEN ds."metric_key" = 'dau' THEN ds."unique_count" ELSE 0 END) AS dau,
        MAX(CASE WHEN ds."metric_key" = 'event:book_search' THEN ds."count" ELSE 0 END) AS searches,
        MAX(CASE WHEN ds."metric_key" = 'ai_requests' THEN ds."count" ELSE 0 END) AS ai_requests
      FROM "analytics_daily_stats" ds
      CROSS JOIN msk
      WHERE ds."date" >= msk.today_msk - ${lookbackDays}::int
        AND ds."dimension" = ''
      GROUP BY 1
    )
    SELECT
      d.day,
      -- Сырые события авторитетны, пока они есть; роллап подставляет
      -- значения только для дней, уже удалённых из analytics_events.
      COALESCE(ev.visitors, ro.visitors, 0) AS visitors,
      COALESCE(ev.dau, ro.dau, 0) AS dau,
      COALESCE(reg.registrations, 0) AS registrations,
      COALESCE(tl.tierlists, 0) AS tierlists,
      COALESCE(ev.searches, ro.searches, 0) AS searches,
      COALESCE(ev.ai_requests, ro.ai_requests, 0) AS ai_requests
    FROM days d
    LEFT JOIN ev_daily ev ON ev.day = d.day
    LEFT JOIN reg_daily reg ON reg.day = d.day
    LEFT JOIN tl_daily tl ON tl.day = d.day
    LEFT JOIN rollup_daily ro ON ro.day = d.day
    ORDER BY d.day ASC
  `;

  return rows.map((r) => ({
    date: new Date(r.day).toISOString().slice(0, 10),
    visitors: Number(r.visitors ?? 0),
    dau: Number(r.dau ?? 0),
    registrations: Number(r.registrations ?? 0),
    tierlists: Number(r.tierlists ?? 0),
    searches: Number(r.searches ?? 0),
    aiRequests: Number(r.ai_requests ?? 0),
  }));
}

export async function queryInsights(
  prisma: PrismaClient,
  excludedIds: number[],
  days: number,
): Promise<InsightsResult> {
  const safeDays = Math.max(1, Math.min(days, 365));
  const evFilter = excludedEventsFilterSql(excludedIds, "ae");

  const [
    topPageRows,
    topSearchRows,
    zeroSearchRows,
    deviceRows,
    browserRows,
    sourceRows,
    featureRows,
  ] = await Promise.all([
    prisma.$queryRaw<Array<{ url: string; views: bigint; unique_visitors: bigint }>>`
      SELECT
        ae."url",
        COUNT(*) AS views,
        COUNT(DISTINCT COALESCE(ae."anonymous_id", ae."ip")) AS unique_visitors
      FROM "analytics_events" ae
      WHERE ae."event" = 'page_view'
        AND ae."url" IS NOT NULL
        AND ae."created_at" >= NOW() - (${safeDays} * INTERVAL '1 day')
        ${evFilter}
      GROUP BY ae."url"
      ORDER BY views DESC
      LIMIT 15
    `,
    prisma.$queryRaw<Array<{ query: string; count: bigint; avg_results: number | null }>>`
      SELECT
        LOWER(TRIM(ae."meta"->>'query')) AS query,
        COUNT(*) AS count,
        AVG(
          CASE
            WHEN (ae."meta"->>'resultsCount') ~ '^[0-9]+$'
            THEN (ae."meta"->>'resultsCount')::float
            ELSE NULL
          END
        ) AS avg_results
      FROM "analytics_events" ae
      WHERE ae."event" = 'book_search'
        AND NULLIF(TRIM(ae."meta"->>'query'), '') IS NOT NULL
        AND ae."created_at" >= NOW() - (${safeDays} * INTERVAL '1 day')
        ${evFilter}
      GROUP BY 1
      ORDER BY count DESC
      LIMIT 15
    `,
    prisma.$queryRaw<Array<{ query: string; count: bigint }>>`
      SELECT
        LOWER(TRIM(ae."meta"->>'query')) AS query,
        COUNT(*) AS count
      FROM "analytics_events" ae
      WHERE ae."event" = 'book_search'
        AND NULLIF(TRIM(ae."meta"->>'query'), '') IS NOT NULL
        AND (ae."meta"->>'resultsCount') = '0'
        AND ae."created_at" >= NOW() - (${safeDays} * INTERVAL '1 day')
        ${evFilter}
      GROUP BY 1
      ORDER BY count DESC
      LIMIT 15
    `,
    prisma.$queryRaw<Array<{ device_type: string; count: bigint }>>`
      SELECT
        COALESCE(ae."device_type", 'desktop') AS device_type,
        COUNT(DISTINCT COALESCE(ae."anonymous_id", ae."ip")) AS count
      FROM "analytics_events" ae
      WHERE ae."created_at" >= NOW() - (${safeDays} * INTERVAL '1 day')
        ${evFilter}
      GROUP BY 1
      ORDER BY count DESC
    `,
    prisma.$queryRaw<Array<{ browser: string; count: bigint }>>`
      SELECT
        COALESCE(ae."browser", 'Неизвестно') AS browser,
        COUNT(DISTINCT COALESCE(ae."anonymous_id", ae."ip")) AS count
      FROM "analytics_events" ae
      WHERE ae."created_at" >= NOW() - (${safeDays} * INTERVAL '1 day')
        ${evFilter}
      GROUP BY 1
      ORDER BY count DESC
      LIMIT 8
    `,
    prisma.$queryRaw<Array<{ source: string; visits: bigint; unique_visitors: bigint }>>`
      SELECT
        COALESCE(
          NULLIF(ae."utm_source", ''),
          NULLIF(REGEXP_REPLACE(COALESCE(ae."referrer", ''), '^https?://([^/:]+).*$', '\\1'), ''),
          'Прямой заход'
        ) AS source,
        COUNT(DISTINCT COALESCE(ae."session_id", ae."id"::text)) AS visits,
        COUNT(DISTINCT COALESCE(ae."anonymous_id", ae."ip")) AS unique_visitors
      FROM "analytics_events" ae
      WHERE ae."event" IN ('session_start', 'page_view')
        AND ae."created_at" >= NOW() - (${safeDays} * INTERVAL '1 day')
        ${evFilter}
      GROUP BY 1
      ORDER BY visits DESC
      LIMIT 10
    `,
    prisma.$queryRaw<
      Array<{
        ai_librarian_messages: bigint;
        ai_avatars: bigint;
        dna_started: bigint;
        dna_sealed: bigint;
        dna_duels: bigint;
        dna_shared: bigint;
        exports_png: bigint;
        shares: bigint;
        donate_opens: bigint;
        donate_copies: bigint;
      }>
    >`
      SELECT
        COUNT(*) FILTER (WHERE ae."event" IN ('ai_librarian_message', 'ai_librarian_suggestion')) AS ai_librarian_messages,
        COUNT(*) FILTER (WHERE ae."event" = 'ai_avatar') AS ai_avatars,
        COUNT(*) FILTER (WHERE ae."event" = 'dna_started') AS dna_started,
        COUNT(*) FILTER (WHERE ae."event" = 'dna_sealed') AS dna_sealed,
        COUNT(*) FILTER (WHERE ae."event" = 'dna_duel') AS dna_duels,
        COUNT(*) FILTER (WHERE ae."event" = 'dna_shared') AS dna_shared,
        COUNT(*) FILTER (WHERE ae."event" = 'export_png') AS exports_png,
        COUNT(*) FILTER (WHERE ae."event" = 'share_clicked') AS shares,
        COUNT(*) FILTER (WHERE ae."event" IN ('donate_page_open', 'cta.landing.donate', 'cta.footer.donate')) AS donate_opens,
        COUNT(*) FILTER (WHERE ae."event" IN ('donate_copy', 'donate.footer.copy_card')) AS donate_copies
      FROM "analytics_events" ae
      WHERE ae."created_at" >= NOW() - (${safeDays} * INTERVAL '1 day')
        ${evFilter}
    `,
  ]);

  const f = featureRows[0];

  return {
    days: safeDays,
    topPages: topPageRows.map((r) => ({
      url: r.url,
      views: Number(r.views),
      uniqueVisitors: Number(r.unique_visitors),
    })),
    topSearches: topSearchRows.map((r) => ({
      query: r.query,
      count: Number(r.count),
      avgResults: r.avg_results !== null ? Math.round(r.avg_results * 10) / 10 : null,
    })),
    zeroResultSearches: zeroSearchRows.map((r) => ({
      query: r.query,
      count: Number(r.count),
    })),
    devices: deviceRows.map((r) => ({
      deviceType: r.device_type,
      count: Number(r.count),
    })),
    browsers: browserRows.map((r) => ({
      browser: r.browser,
      count: Number(r.count),
    })),
    sources: sourceRows.map((r) => ({
      source: r.source,
      visits: Number(r.visits),
      uniqueVisitors: Number(r.unique_visitors),
    })),
    features: {
      aiLibrarianMessages: Number(f?.ai_librarian_messages ?? 0),
      aiAvatars: Number(f?.ai_avatars ?? 0),
      dnaStarted: Number(f?.dna_started ?? 0),
      dnaSealed: Number(f?.dna_sealed ?? 0),
      dnaDuels: Number(f?.dna_duels ?? 0),
      dnaShared: Number(f?.dna_shared ?? 0),
      exportsPng: Number(f?.exports_png ?? 0),
      shares: Number(f?.shares ?? 0),
      donateOpens: Number(f?.donate_opens ?? 0),
      donateCopies: Number(f?.donate_copies ?? 0),
    },
  };
}

/**
 * Сворачивает события вчерашнего дня (или дней старше cutoff, перед очисткой)
 * в таблицу analytics_daily_stats. Идемпотентен благодаря ON CONFLICT DO UPDATE.
 */
export async function rollupDailyStatsSql(
  prisma: PrismaClient,
  excludedIds: number[],
  fromDay: string,
  beforeDay: string,
): Promise<void> {
  const evFilter = excludedEventsFilterSql(excludedIds, "ae");
  // Полуинтервал [fromDay, beforeDay) в календарных днях МСК: сворачиваем только
  // целые дни, которые ещё есть в таблице, чтобы ON CONFLICT не перезаписал
  // агрегат частичного/уже удалённого дня нулями.

  await prisma.$executeRaw`
    INSERT INTO "analytics_daily_stats" ("date", "metric_key", "dimension", "count", "unique_count")
    SELECT
      (ae."created_at" + INTERVAL '3 hours')::date AS date,
      'visitors' AS metric_key,
      '' AS dimension,
      COUNT(*) AS count,
      COUNT(DISTINCT COALESCE(ae."anonymous_id", ae."ip")) AS unique_count
    FROM "analytics_events" ae
    WHERE ae."created_at" >= (${fromDay}::date::timestamp - INTERVAL '3 hours')
      AND ae."created_at" < (${beforeDay}::date::timestamp - INTERVAL '3 hours')
      AND COALESCE(ae."anonymous_id", ae."ip") IS NOT NULL
      ${evFilter}
    GROUP BY 1
    ON CONFLICT ("date", "metric_key", "dimension")
    DO UPDATE SET "count" = EXCLUDED."count", "unique_count" = EXCLUDED."unique_count"
  `;

  await prisma.$executeRaw`
    INSERT INTO "analytics_daily_stats" ("date", "metric_key", "dimension", "count", "unique_count")
    SELECT
      (ae."created_at" + INTERVAL '3 hours')::date AS date,
      'dau' AS metric_key,
      '' AS dimension,
      COUNT(*) AS count,
      COUNT(DISTINCT ae."userId") AS unique_count
    FROM "analytics_events" ae
    WHERE ae."created_at" >= (${fromDay}::date::timestamp - INTERVAL '3 hours')
      AND ae."created_at" < (${beforeDay}::date::timestamp - INTERVAL '3 hours')
      AND ae."userId" IS NOT NULL
      ${evFilter}
    GROUP BY 1
    ON CONFLICT ("date", "metric_key", "dimension")
    DO UPDATE SET "count" = EXCLUDED."count", "unique_count" = EXCLUDED."unique_count"
  `;

  await prisma.$executeRaw`
    INSERT INTO "analytics_daily_stats" ("date", "metric_key", "dimension", "count", "unique_count")
    SELECT
      (ae."created_at" + INTERVAL '3 hours')::date AS date,
      'event:' || ae."event" AS metric_key,
      '' AS dimension,
      COUNT(*) AS count,
      COUNT(DISTINCT COALESCE(ae."userId"::text, ae."anonymous_id", ae."ip")) AS unique_count
    FROM "analytics_events" ae
    WHERE ae."created_at" >= (${fromDay}::date::timestamp - INTERVAL '3 hours')
      AND ae."created_at" < (${beforeDay}::date::timestamp - INTERVAL '3 hours')
      AND ae."event" IN ('book_search', 'tierlist_create', 'export_png', 'share_clicked')
      ${evFilter}
    GROUP BY 1, 2
    ON CONFLICT ("date", "metric_key", "dimension")
    DO UPDATE SET "count" = EXCLUDED."count", "unique_count" = EXCLUDED."unique_count"
  `;

  await prisma.$executeRaw`
    INSERT INTO "analytics_daily_stats" ("date", "metric_key", "dimension", "count", "unique_count")
    SELECT
      (ae."created_at" + INTERVAL '3 hours')::date AS date,
      'ai_requests' AS metric_key,
      '' AS dimension,
      COUNT(*) AS count,
      COUNT(DISTINCT COALESCE(ae."userId"::text, ae."anonymous_id", ae."ip")) AS unique_count
    FROM "analytics_events" ae
    WHERE ae."created_at" >= (${fromDay}::date::timestamp - INTERVAL '3 hours')
      AND ae."created_at" < (${beforeDay}::date::timestamp - INTERVAL '3 hours')
      AND ae."event" IN ('ai_librarian_message', 'ai_librarian_suggestion', 'ai_avatar')
      ${evFilter}
    GROUP BY 1
    ON CONFLICT ("date", "metric_key", "dimension")
    DO UPDATE SET "count" = EXCLUDED."count", "unique_count" = EXCLUDED."unique_count"
  `;
}

function emptyAbVariantStats(): AbBookTestVariantStats {
  return {
    exposures: 0,
    uniqueVisitors: 0,
    dwellSamples: 0,
    medianSeconds: null,
    p75Seconds: null,
    avgSeconds: null,
    bounceRatePct: null,
    avgScrollPct: null,
    interactionRatePct: null,
    ctaClicks: 0,
  };
}

function round1(val: number | null | undefined): number | null {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return null;
  return Math.round(Number(val) * 10) / 10;
}

function roundMetric(val: number | null | undefined): number | null {
  if (val === null || val === undefined || Number.isNaN(Number(val)))
    return null;
  return Math.round(Number(val) * 1000) / 1000;
}

export async function queryWebVitals(
  prisma: PrismaClient,
  excludedIds: number[],
  days: number,
): Promise<WebVitalsResult> {
  const safeDays = Math.max(1, Math.min(days, 365));
  const evFilter = excludedEventsFilterSql(excludedIds, "ae");
  // Валидация значений по фазе A исследования (2026-12-10, прод-данные):
  // - INP от замороженных/bfcache-вкладок даёт duration в дни (>60 000 мс);
  //   живые значения ≤10 000 мс, диапазон 10 001–60 000 в проде пуст → cap 10 000.
  // - LCP cap 60 000 мс — консервативная защита того же класса аномалий.
  // - CLS до 2026-12-07 21:57 UTC писался округлённым до целого (фикс 56affa5e) —
  //   такие строки из статистики CLS исключаем по границе деплоя.
  // Дедуп по meta.id: одна навигация может прислать метрику несколько раз
  // (INP в проде: 136 строк на 93 id); берём финальное (максимальное) значение.
  const dedupedCte = Prisma.sql`
    WITH filtered AS (
      SELECT
        ae."meta"->>'name' AS name,
        (ae."meta"->>'value')::float AS v,
        ae."meta"->>'rating' AS rating,
        COALESCE(NULLIF(ae."meta"->>'id', ''), 'row-' || ae."id"::text) AS metric_key,
        COALESCE(ae."device_type", 'desktop') AS device_type,
        ae."url" AS url
      FROM "analytics_events" ae
      WHERE ae."event" = 'web_vitals'
        AND ae."meta"->>'name' IN ('LCP', 'INP', 'CLS')
        AND (ae."meta"->>'value') ~ '^[0-9]+(\\.[0-9]+)?$'
        AND ae."created_at" >= NOW() - (${safeDays} * INTERVAL '1 day')
        AND (
          (ae."meta"->>'name' = 'INP' AND (ae."meta"->>'value')::float <= 10000)
          OR (ae."meta"->>'name' = 'LCP' AND (ae."meta"->>'value')::float <= 60000)
          OR (ae."meta"->>'name' = 'CLS'
              AND ae."created_at" >= TIMESTAMPTZ '2026-12-07 21:57:01+00')
        )
        ${evFilter}
    ),
    deduped AS (
      SELECT DISTINCT ON (name, metric_key) *
      FROM filtered
      ORDER BY name, metric_key, v DESC
    )`;

  const [metricRows, deviceRows, pageRows] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        name: string;
        samples: bigint;
        p50: number | null;
        p75: number | null;
        good: bigint;
        needs_improvement: bigint;
        poor: bigint;
      }>
    >`
      ${dedupedCte}
      SELECT
        name,
        COUNT(*) AS samples,
        PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY v) AS p50,
        PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY v) AS p75,
        COUNT(*) FILTER (WHERE rating = 'good') AS good,
        COUNT(*) FILTER (WHERE rating = 'needs-improvement') AS needs_improvement,
        COUNT(*) FILTER (WHERE rating = 'poor') AS poor
      FROM deduped
      GROUP BY 1
    `,
    prisma.$queryRaw<
      Array<{
        device_type: string;
        name: string;
        samples: bigint;
        p75: number | null;
      }>
    >`
      ${dedupedCte}
      SELECT
        device_type,
        name,
        COUNT(*) AS samples,
        PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY v) AS p75
      FROM deduped
      GROUP BY 1, 2
    `,
    prisma.$queryRaw<
      Array<{
        url: string;
        lcp_samples: bigint;
        cls_samples: bigint;
        lcp_p75: number | null;
        inp_p75: number | null;
        cls_p75: number | null;
      }>
    >`
      ${dedupedCte}
      SELECT
        split_part(url, '?', 1) AS url,
        COUNT(*) FILTER (WHERE name = 'LCP') AS lcp_samples,
        COUNT(*) FILTER (WHERE name = 'CLS') AS cls_samples,
        PERCENTILE_CONT(0.75) WITHIN GROUP (
          ORDER BY CASE WHEN name = 'LCP' THEN v END
        ) AS lcp_p75,
        PERCENTILE_CONT(0.75) WITHIN GROUP (
          ORDER BY CASE WHEN name = 'INP' THEN v END
        ) AS inp_p75,
        PERCENTILE_CONT(0.75) WITHIN GROUP (
          ORDER BY CASE WHEN name = 'CLS' THEN v END
        ) AS cls_p75
      FROM deduped
      WHERE url IS NOT NULL
      GROUP BY 1
      HAVING COUNT(*) FILTER (WHERE name = 'LCP') >= 5
      ORDER BY lcp_p75 DESC NULLS LAST
      LIMIT 10
    `,
  ]);

  const metricOrder: Record<string, number> = { LCP: 0, INP: 1, CLS: 2 };
  const metrics: WebVitalsMetricRow[] = metricRows
    .map((r) => ({
      name: r.name,
      samples: Number(r.samples ?? 0),
      p50: roundMetric(r.p50),
      p75: roundMetric(r.p75),
      good: Number(r.good ?? 0),
      needsImprovement: Number(r.needs_improvement ?? 0),
      poor: Number(r.poor ?? 0),
    }))
    .sort((a, b) => (metricOrder[a.name] ?? 9) - (metricOrder[b.name] ?? 9));

  const deviceMap = new Map<string, WebVitalsDeviceRow>();
  for (const row of deviceRows) {
    const deviceType = row.device_type || "desktop";
    let entry = deviceMap.get(deviceType);
    if (!entry) {
      entry = {
        deviceType,
        lcpSamples: 0,
        inpSamples: 0,
        clsSamples: 0,
        lcpP75: null,
        inpP75: null,
        clsP75: null,
      };
      deviceMap.set(deviceType, entry);
    }
    const p75 = roundMetric(row.p75);
    if (row.name === "LCP") {
      entry.lcpSamples = Number(row.samples ?? 0);
      entry.lcpP75 = p75;
    } else if (row.name === "INP") {
      entry.inpSamples = Number(row.samples ?? 0);
      entry.inpP75 = p75;
    } else if (row.name === "CLS") {
      entry.clsSamples = Number(row.samples ?? 0);
      entry.clsP75 = p75;
    }
  }
  const byDevice = [...deviceMap.values()].sort(
    (a, b) =>
      b.lcpSamples + b.inpSamples + b.clsSamples -
      (a.lcpSamples + a.inpSamples + a.clsSamples),
  );

  const worstPages: WebVitalsPageRow[] = pageRows.map((r) => ({
    url: r.url,
    lcpSamples: Number(r.lcp_samples ?? 0),
    clsSamples: Number(r.cls_samples ?? 0),
    lcpP75: roundMetric(r.lcp_p75),
    inpP75: roundMetric(r.inp_p75),
    clsP75: roundMetric(r.cls_p75),
  }));

  return { days: safeDays, metrics, byDevice, worstPages };
}

export interface IntentSurveyAggregate {
  impressions: number;
  answered: number;
  dismissed: number;
  uniqueBrowsersWithShown: number;
  uniqueBrowsersWithAnswer: number;
  intents: Array<{ intent: IntentSurveyIntent; count: number }>;
}

/**
 * Агрегирует события опроса о цели визита в PostgreSQL.
 * Один «показ» = один surveyInstanceId из intent_survey_shown; ответ важнее
 * закрытия; при нескольких ответах берётся последний (по id).
 */
/** Строка агрегата по вопросам: одна пара «вопрос + книга» (§9.4–9.5) */
export interface BookQuestionAggregateRow {
  question: string;
  book_id: number | null;
  book_slug: string | null;
  book_title: string | null;
  shown: number;
  answered: number;
  yes_count: number;
  no_count: number;
  already_read_count: number;
}

/**
 * Показы и ответы двух инлайн-вопросов (§9.4) в разрезе книг (§9.5).
 * Считаем уникальные браузеры, «Уже читал» держим отдельно от «Нет».
 */
export async function queryBookQuestionsReport(
  prisma: PrismaClient,
  excludedIds: number[],
  days: number,
): Promise<BookQuestionAggregateRow[]> {
  const safeDays = Math.max(1, Math.min(days, 365));
  const evFilter = excludedEventsFilterSql(excludedIds, "ae");

  return prisma.$queryRaw<BookQuestionAggregateRow[]>(Prisma.sql`
    WITH ev AS (
      SELECT
        ae."meta"->>'question' AS question,
        CASE
          WHEN ae."meta"->>'bookId' ~ '^[0-9]+$' THEN (ae."meta"->>'bookId')::int
          ELSE NULL
        END AS book_id,
        ae."event" AS event,
        ae."meta"->>'answer' AS answer,
        ae."anonymous_id" AS anonymous_id
      FROM "analytics_events" ae
      WHERE ae."created_at" >= NOW() - (${safeDays} * INTERVAL '1 day')
        AND ae."event" IN ('book_question_shown', 'book_question_answered')
        AND ae."meta"->>'question' IN ('facts_value', 'guide_value')
        ${evFilter}
    ),
    per_book AS (
      SELECT
        question,
        book_id,
        COUNT(DISTINCT anonymous_id) FILTER (WHERE event = 'book_question_shown') AS shown,
        COUNT(DISTINCT anonymous_id) FILTER (WHERE event = 'book_question_answered') AS answered,
        COUNT(DISTINCT anonymous_id) FILTER (WHERE event = 'book_question_answered' AND answer = 'yes') AS yes_count,
        COUNT(DISTINCT anonymous_id) FILTER (WHERE event = 'book_question_answered' AND answer = 'no') AS no_count,
        COUNT(DISTINCT anonymous_id) FILTER (WHERE event = 'book_question_answered' AND answer = 'already_read') AS already_read_count
      FROM ev
      GROUP BY question, book_id
    )
    SELECT
      pb.question,
      pb.book_id,
      b."slug" AS book_slug,
      b."title" AS book_title,
      pb.shown::int AS shown,
      pb.answered::int AS answered,
      pb.yes_count::int AS yes_count,
      pb.no_count::int AS no_count,
      pb.already_read_count::int AS already_read_count
    FROM per_book pb
    LEFT JOIN "books" b ON b."id" = pb.book_id
    ORDER BY pb.answered DESC, pb.shown DESC, pb.book_id ASC NULLS LAST
  `);
}

export async function queryIntentSurveyReport(
  prisma: PrismaClient,
  excludedIds: number[],
  days: number,
  sourceGroup?: IntentSurveySourceGroup,
): Promise<IntentSurveyAggregate> {
  const safeDays = Math.max(1, Math.min(days, 365));
  const evFilter = excludedEventsFilterSql(excludedIds, "ae");
  const sourceHaving =
    sourceGroup !== undefined
      ? Prisma.sql`HAVING MIN(source_group) = ${sourceGroup}`
      : Prisma.empty;

  const ctes = Prisma.sql`
    WITH ev AS (
      SELECT
        ae."meta"->>'surveyInstanceId' AS instance_id,
        ae."event" AS event,
        ae."meta"->>'sourceGroup' AS source_group,
        ae."meta"->>'intent' AS intent,
        ae."anonymous_id" AS anonymous_id,
        ae."id" AS id
      FROM "analytics_events" ae
      WHERE ae."created_at" >= NOW() - (${safeDays} * INTERVAL '1 day')
        AND ae."event" IN ('intent_survey_shown', 'intent_survey_answered', 'intent_survey_dismissed')
        AND NULLIF(TRIM(ae."meta"->>'surveyInstanceId'), '') IS NOT NULL
        AND LENGTH(ae."meta"->>'surveyInstanceId') <= 128
        ${evFilter}
    ),
    shown AS (
      SELECT
        instance_id,
        MIN(anonymous_id) FILTER (WHERE anonymous_id IS NOT NULL) AS anon,
        MIN(source_group) AS source_group
      FROM ev
      WHERE event = 'intent_survey_shown'
      GROUP BY instance_id
      ${sourceHaving}
    ),
    answered AS (
      SELECT DISTINCT ON (instance_id)
        instance_id,
        intent,
        anonymous_id,
        id
      FROM ev
      WHERE event = 'intent_survey_answered'
        AND intent IN ('download', 'read_online', 'listen', 'buy', 'information', 'opinions', 'other')
      ORDER BY instance_id, id DESC
    ),
    dismissed AS (
      SELECT DISTINCT instance_id
      FROM ev
      WHERE event = 'intent_survey_dismissed'
    ),
    impressions AS (
      SELECT
        s.instance_id,
        COALESCE(s.anon, a.anonymous_id) AS anon,
        CASE
          WHEN a.instance_id IS NOT NULL THEN 'answered'
          WHEN d.instance_id IS NOT NULL THEN 'dismissed'
          ELSE NULL
        END AS outcome
      FROM shown s
      LEFT JOIN answered a ON a.instance_id = s.instance_id
      LEFT JOIN dismissed d ON d.instance_id = s.instance_id
    )
  `;

  const [summaryRows, intentRows] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        impressions: bigint;
        answered: bigint;
        dismissed: bigint;
        unique_browsers_shown: bigint;
        unique_browsers_answer: bigint;
      }>
    >`
      ${ctes}
      SELECT
        COUNT(*) AS impressions,
        COUNT(*) FILTER (WHERE outcome = 'answered') AS answered,
        COUNT(*) FILTER (WHERE outcome = 'dismissed') AS dismissed,
        COUNT(DISTINCT anon) FILTER (WHERE anon IS NOT NULL) AS unique_browsers_shown,
        COUNT(DISTINCT anon) FILTER (WHERE anon IS NOT NULL AND outcome = 'answered') AS unique_browsers_answer
      FROM impressions
    `,
    prisma.$queryRaw<Array<{ intent: string; count: bigint }>>`
      ${ctes}
      SELECT
        a.intent AS intent,
        COUNT(*) AS count
      FROM answered a
      JOIN shown s ON s.instance_id = a.instance_id
      GROUP BY a.intent
      ORDER BY count DESC, a.intent
    `,
  ]);

  const summary = summaryRows[0];
  return {
    impressions: Number(summary?.impressions ?? 0),
    answered: Number(summary?.answered ?? 0),
    dismissed: Number(summary?.dismissed ?? 0),
    uniqueBrowsersWithShown: Number(summary?.unique_browsers_shown ?? 0),
    uniqueBrowsersWithAnswer: Number(summary?.unique_browsers_answer ?? 0),
    intents: intentRows.map((r) => ({
      intent: r.intent as IntentSurveyIntent,
      count: Number(r.count ?? 0),
    })),
  };
}

export async function queryAbBookTest(  prisma: PrismaClient,
  excludedIds: number[],
  days: number,
  experiment: string,
): Promise<AbBookTestResult> {
  const safeDays = Math.max(1, Math.min(days, 365));
  const evFilter = excludedEventsFilterSql(excludedIds, "ae");

  const [exposureRows, dwellRows, ctaRows, deviceRows] = await Promise.all([
    prisma.$queryRaw<
      Array<{ variant: string; exposures: bigint; unique_visitors: bigint }>
    >`
      SELECT
        ae."meta"->>'variant' AS variant,
        COUNT(*) AS exposures,
        COUNT(DISTINCT COALESCE(ae."anonymous_id", ae."ip")) AS unique_visitors
      FROM "analytics_events" ae
      WHERE ae."event" = 'ab_book_exposure'
        AND ae."meta"->>'experiment' = ${experiment}
        AND ae."meta"->>'variant' IN ('A', 'B')
        AND ae."created_at" >= NOW() - (${safeDays} * INTERVAL '1 day')
        ${evFilter}
      GROUP BY 1
    `,
    prisma.$queryRaw<
      Array<{
        variant: string;
        samples: bigint;
        median_sec: number | null;
        p75_sec: number | null;
        avg_sec: number | null;
        bounce_pct: number | null;
        avg_scroll: number | null;
        interacted_pct: number | null;
      }>
    >`
      SELECT
        ae."meta"->>'variant' AS variant,
        COUNT(*) AS samples,
        PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY (ae."meta"->>'activeSeconds')::float) AS median_sec,
        PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY (ae."meta"->>'activeSeconds')::float) AS p75_sec,
        AVG((ae."meta"->>'activeSeconds')::float) AS avg_sec,
        100.0 * AVG(CASE WHEN (ae."meta"->>'activeSeconds')::float < 10 THEN 1.0 ELSE 0.0 END) AS bounce_pct,
        AVG(
          CASE
            WHEN (ae."meta"->>'maxScrollPct') ~ '^[0-9]+(\\.[0-9]+)?$'
            THEN (ae."meta"->>'maxScrollPct')::float
            ELSE NULL
          END
        ) AS avg_scroll,
        100.0 * AVG(CASE WHEN (ae."meta"->>'interacted') = 'true' THEN 1.0 ELSE 0.0 END) AS interacted_pct
      FROM "analytics_events" ae
      WHERE ae."event" = 'book_page_dwell'
        AND ae."meta"->>'experiment' = ${experiment}
        AND ae."meta"->>'variant' IN ('A', 'B')
        AND (ae."meta"->>'activeSeconds') ~ '^[0-9]+(\\.[0-9]+)?$'
        AND ae."created_at" >= NOW() - (${safeDays} * INTERVAL '1 day')
        ${evFilter}
      GROUP BY 1
    `,
    prisma.$queryRaw<Array<{ variant: string; clicks: bigint }>>`
      SELECT
        ae."meta"->>'value' AS variant,
        COUNT(*) AS clicks
      FROM "analytics_events" ae
      WHERE ae."event" LIKE 'cta.book.%'
        AND ae."meta"->>'value' IN ('A', 'B')
        AND ae."created_at" >= NOW() - (${safeDays} * INTERVAL '1 day')
        ${evFilter}
      GROUP BY 1
    `,
    prisma.$queryRaw<
      Array<{
        device_type: string;
        variant: string;
        samples: bigint;
        median_sec: number | null;
        bounce_pct: number | null;
      }>
    >`
      SELECT
        COALESCE(ae."device_type", 'desktop') AS device_type,
        ae."meta"->>'variant' AS variant,
        COUNT(*) AS samples,
        PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY (ae."meta"->>'activeSeconds')::float) AS median_sec,
        100.0 * AVG(CASE WHEN (ae."meta"->>'activeSeconds')::float < 10 THEN 1.0 ELSE 0.0 END) AS bounce_pct
      FROM "analytics_events" ae
      WHERE ae."event" = 'book_page_dwell'
        AND ae."meta"->>'experiment' = ${experiment}
        AND ae."meta"->>'variant' IN ('A', 'B')
        AND (ae."meta"->>'activeSeconds') ~ '^[0-9]+(\\.[0-9]+)?$'
        AND ae."created_at" >= NOW() - (${safeDays} * INTERVAL '1 day')
        ${evFilter}
      GROUP BY 1, 2
    `,
  ]);

  const variants: { A: AbBookTestVariantStats; B: AbBookTestVariantStats } = {
    A: emptyAbVariantStats(),
    B: emptyAbVariantStats(),
  };

  for (const row of exposureRows) {
    if (row.variant === "A" || row.variant === "B") {
      variants[row.variant].exposures = Number(row.exposures ?? 0);
      variants[row.variant].uniqueVisitors = Number(row.unique_visitors ?? 0);
    }
  }

  for (const row of dwellRows) {
    if (row.variant === "A" || row.variant === "B") {
      variants[row.variant].dwellSamples = Number(row.samples ?? 0);
      variants[row.variant].medianSeconds = round1(row.median_sec);
      variants[row.variant].p75Seconds = round1(row.p75_sec);
      variants[row.variant].avgSeconds = round1(row.avg_sec);
      variants[row.variant].bounceRatePct = round1(row.bounce_pct);
      variants[row.variant].avgScrollPct = round1(row.avg_scroll);
      variants[row.variant].interactionRatePct = round1(row.interacted_pct);
    }
  }

  for (const row of ctaRows) {
    if (row.variant === "A" || row.variant === "B") {
      variants[row.variant].ctaClicks = Number(row.clicks ?? 0);
    }
  }

  const deviceMap = new Map<string, AbBookTestDeviceRow>();
  for (const row of deviceRows) {
    const dev = row.device_type || "desktop";
    if (!deviceMap.has(dev)) {
      deviceMap.set(dev, {
        deviceType: dev,
        aSamples: 0,
        bSamples: 0,
        aMedianSeconds: null,
        bMedianSeconds: null,
        aBounceRatePct: null,
        bBounceRatePct: null,
      });
    }
    const entry = deviceMap.get(dev)!;
    if (row.variant === "A") {
      entry.aSamples = Number(row.samples ?? 0);
      entry.aMedianSeconds = round1(row.median_sec);
      entry.aBounceRatePct = round1(row.bounce_pct);
    } else if (row.variant === "B") {
      entry.bSamples = Number(row.samples ?? 0);
      entry.bMedianSeconds = round1(row.median_sec);
      entry.bBounceRatePct = round1(row.bounce_pct);
    }
  }

  const totalUnique = variants.A.uniqueVisitors + variants.B.uniqueVisitors;
  const splitPctA = totalUnique > 0 ? round1((variants.A.uniqueVisitors / totalUnique) * 100) : null;
  const splitPctB = totalUnique > 0 ? round1((variants.B.uniqueVisitors / totalUnique) * 100) : null;

  return {
    experiment,
    days: safeDays,
    splitPctA,
    splitPctB,
    variants,
    byDevice: [...deviceMap.values()].sort(
      (a, b) => b.aSamples + b.bSamples - (a.aSamples + a.bSamples),
    ),
  };
}

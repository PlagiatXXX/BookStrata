import type { WebVitalsResult } from "@/lib/analyticsApi";

interface WebVitalsTabProps {
  data?: WebVitalsResult;
  isLoading: boolean;
}

type Rating = "good" | "ni" | "poor";

const THRESHOLDS: Record<string, { good: number; poor: number }> = {
  // Пороги Google по p75: LCP 2.5с/4с, INP 200/500 мс, CLS 0.1/0.25
  LCP: { good: 2500, poor: 4000 },
  INP: { good: 200, poor: 500 },
  CLS: { good: 0.1, poor: 0.25 },
};

const RATING_TEXT: Record<Rating, string> = {
  good: "Хорошо",
  ni: "Требует улучшения",
  poor: "Плохо",
};

const RATING_TEXT_CLASS: Record<Rating, string> = {
  good: "text-emerald-400",
  ni: "text-amber-400",
  poor: "text-red-400",
};

const RATING_BAR_CLASS: Record<Rating, string> = {
  good: "bg-emerald-500",
  ni: "bg-amber-500",
  poor: "bg-red-500",
};

function ratingOf(name: string, value: number | null): Rating | null {
  if (value === null) return null;
  const threshold = THRESHOLDS[name];
  if (!threshold) return null;
  if (value <= threshold.good) return "good";
  if (value <= threshold.poor) return "ni";
  return "poor";
}

function formatMetric(name: string, value: number | null): string {
  if (value === null) return "—";
  if (name === "CLS") return value.toFixed(3);
  if (name === "LCP") return `${(value / 1000).toFixed(2)} с`;
  return `${Math.round(value)} мс`;
}

function pct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

function DistributionBar({
  good,
  ni,
  poor,
  total,
}: {
  good: number;
  ni: number;
  poor: number;
  total: number;
}) {
  const segments: Array<[Rating, number]> = [
    ["good", good],
    ["ni", ni],
    ["poor", poor],
  ];
  return (
    <div className="mt-3">
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-gray-800">
        {segments.map(([rating, count]) => (
          <div
            key={rating}
            className={RATING_BAR_CLASS[rating]}
            style={{ width: `${pct(count, total)}%` }}
            title={`${RATING_TEXT[rating]}: ${pct(count, total)}%`}
          />
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-gray-400">
        {segments.map(([rating, count]) => (
          <span key={rating} className="inline-flex items-center gap-1">
            <span className={`inline-block size-2 rounded-full ${RATING_BAR_CLASS[rating]}`} />
            {RATING_TEXT[rating]}: {pct(count, total)}%
          </span>
        ))}
      </div>
    </div>
  );
}

export function WebVitalsTab({ data, isLoading }: WebVitalsTabProps) {
  if (isLoading && !data) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
      </div>
    );
  }

  if (!data) {
    return <p className="text-sm text-gray-500">Нет данных</p>;
  }

  return (
    <div className="space-y-6">
      {data.metrics.length === 0 ? (
        <p className="text-sm text-gray-500">
          Замеров Web Vitals за период нет
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {data.metrics.map((metric) => {
            const rating = ratingOf(metric.name, metric.p75);
            return (
              <div
                key={metric.name}
                className="rounded-xl border border-gray-800 bg-[#121212] p-4"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs uppercase tracking-wider text-gray-400">
                    {metric.name}
                  </p>
                  {rating && (
                    <span className={`text-[11px] font-medium ${RATING_TEXT_CLASS[rating]}`}>
                      {RATING_TEXT[rating]}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-3xl font-bold text-[#f6f1e8] tabular-nums">
                  {formatMetric(metric.name, metric.p75)}
                </p>
                <p className="mt-1 text-[11px] text-gray-500">
                  p75 · p50 {formatMetric(metric.name, metric.p50)} ·{" "}
                  {metric.samples} замеров
                </p>
                <DistributionBar
                  good={metric.good}
                  ni={metric.needsImprovement}
                  poor={metric.poor}
                  total={metric.samples}
                />
              </div>
            );
          })}
        </div>
      )}

      {data.byDevice.length > 0 && (
        <div className="rounded-xl border border-gray-800 bg-[#121212] p-5">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-gray-300">
            По устройствам (p75)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gray-800 text-gray-400">
                  <th className="py-2 pr-4 text-left font-medium">Устройство</th>
                  <th className="py-2 px-3 text-right font-medium">LCP</th>
                  <th className="py-2 px-3 text-right font-medium">INP</th>
                  <th className="py-2 px-3 text-right font-medium">CLS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/70">
                {data.byDevice.map((row) => (
                  <tr key={row.deviceType}>
                    <td className="py-2 pr-4 text-gray-300">{row.deviceType}</td>
                    {(
                      [
                        ["LCP", row.lcpP75, row.lcpSamples],
                        ["INP", row.inpP75, row.inpSamples],
                        ["CLS", row.clsP75, row.clsSamples],
                      ] as const
                    ).map(([name, value, samples]) => {
                      const rating = ratingOf(name, value);
                      return (
                        <td
                          key={name}
                          className={`py-2 px-3 text-right tabular-nums ${rating ? RATING_TEXT_CLASS[rating] : "text-gray-500"}`}
                        >
                          {formatMetric(name, value)}
                          {samples > 0 && (
                            <div className="text-[10px] text-gray-500">n={samples}</div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-gray-800 bg-[#121212] p-5">
        <h2 className="mb-1 text-sm font-bold uppercase tracking-wider text-gray-300">
          Худшие страницы
        </h2>
        <p className="mb-3 text-xs text-gray-500">
          Где LCP дольше всего (≥5 замеров) — сюда смотреть в первую очередь
        </p>
        {data.worstPages.length === 0 ? (
          <p className="text-xs text-gray-500">Недостаточно замеров по страницам</p>
        ) : (
          <div className="divide-y divide-gray-800/80">
            {data.worstPages.map((page) => (
              <div
                key={page.url}
                className="flex items-center justify-between gap-3 py-2 text-xs"
              >
                <span className="truncate text-gray-300" title={page.url}>
                  {page.url}
                </span>
                <div className="flex shrink-0 items-center gap-3 tabular-nums">
                  <span className="text-gray-500">{page.lcpSamples} LCP-замеров</span>
                  <span className="text-amber-400">
                    LCP {formatMetric("LCP", page.lcpP75)}
                  </span>
                  <span className="text-violet-400">
                    INP {formatMetric("INP", page.inpP75)}
                  </span>
                  {page.clsP75 !== null && (
                    <span className={RATING_TEXT_CLASS[ratingOf("CLS", page.clsP75)!]}>
                      CLS {formatMetric("CLS", page.clsP75)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

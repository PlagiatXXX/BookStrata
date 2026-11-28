import { AlertTriangle, CheckCircle2, Clock, FlaskConical, MousePointerClick, Smartphone, Monitor, Tablet } from "lucide-react";
import type { AbBookTestResult, AbBookTestVariantStats } from "@/lib/analyticsApi";

interface AbBookTestTabProps {
  data: AbBookTestResult | undefined;
  isLoading: boolean;
}

function formatSeconds(sec: number | null): string {
  if (sec === null || Number.isNaN(sec)) return "—";
  if (sec < 60) return `${Math.round(sec)} с`;
  const mins = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  return rem > 0 ? `${mins} м ${rem} с` : `${mins} м`;
}

function formatPct(val: number | null): string {
  if (val === null || Number.isNaN(val)) return "—";
  return `${val}%`;
}

function DeviceLabel({ deviceType }: { deviceType: string }) {
  if (deviceType === "mobile") {
    return (
      <span className="inline-flex items-center gap-1.5">
        <Smartphone size={14} className="text-sky-400" />
        Мобильные
      </span>
    );
  }
  if (deviceType === "tablet") {
    return (
      <span className="inline-flex items-center gap-1.5">
        <Tablet size={14} className="text-violet-400" />
        Планшеты
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <Monitor size={14} className="text-gray-400" />
      Десктоп
    </span>
  );
}

function VariantCard({
  code,
  title,
  accentClass,
  stats,
  compareMedian,
}: {
  code: "A" | "B";
  title: string;
  accentClass: string;
  stats: AbBookTestVariantStats;
  compareMedian?: number | null;
}) {
  const diffPct =
    code === "B" &&
    compareMedian !== null &&
    compareMedian !== undefined &&
    compareMedian > 0 &&
    stats.medianSeconds !== null
      ? Math.round(((stats.medianSeconds - compareMedian) / compareMedian) * 1000) / 10
      : null;

  return (
    <div className={`rounded-xl border p-5 ${accentClass}`}>
      <div className="flex items-center justify-between gap-2 mb-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
            Вариант {code}
          </span>
          <h3 className="text-base font-bold text-[#f6f1e8] mt-0.5">{title}</h3>
        </div>
        <div className="text-right">
          <p className="text-xs text-gray-400">Уникальных</p>
          <p className="text-xl font-bold text-[#f6f1e8] tabular-nums">
            {stats.uniqueVisitors}
          </p>
        </div>
      </div>

      {/* Главная метрика — Медиана активного времени */}
      <div className="rounded-lg border border-white/10 bg-black/30 p-4 mb-4">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs text-gray-400 inline-flex items-center gap-1.5">
            <Clock size={13} />
            Медиана активного времени
          </span>
          {diffPct !== null && (
            <span
              className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                diffPct >= 0
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-red-500/20 text-red-300"
              }`}
            >
              {diffPct >= 0 ? "+" : ""}
              {diffPct}% к A
            </span>
          )}
        </div>
        <p className="text-3xl font-bold text-[#f6f1e8] tabular-nums">
          {formatSeconds(stats.medianSeconds)}
        </p>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-400">
          <span>P75: <strong className="text-gray-200">{formatSeconds(stats.p75Seconds)}</strong></span>
          <span>Среднее: <strong className="text-gray-200">{formatSeconds(stats.avgSeconds)}</strong></span>
          <span>Замеров: <strong className="text-gray-200">{stats.dwellSamples}</strong></span>
        </div>
      </div>

      {/* Защитные метрики */}
      <div className="grid grid-cols-2 gap-3 text-xs">
        <div className="rounded-lg border border-white/5 bg-white/[0.03] p-3">
          <p className="text-gray-400">Быстрые уходы (&lt;10с)</p>
          <p className="text-lg font-bold text-[#f6f1e8] mt-0.5 tabular-nums">
            {formatPct(stats.bounceRatePct)}
          </p>
        </div>
        <div className="rounded-lg border border-white/5 bg-white/[0.03] p-3">
          <p className="text-gray-400">Средний скролл</p>
          <p className="text-lg font-bold text-[#f6f1e8] mt-0.5 tabular-nums">
            {formatPct(stats.avgScrollPct)}
          </p>
        </div>
        <div className="rounded-lg border border-white/5 bg-white/[0.03] p-3">
          <p className="text-gray-400">Взаимодействовали</p>
          <p className="text-lg font-bold text-[#f6f1e8] mt-0.5 tabular-nums">
            {formatPct(stats.interactionRatePct)}
          </p>
        </div>
        <div className="rounded-lg border border-white/5 bg-white/[0.03] p-3">
          <p className="text-gray-400 inline-flex items-center gap-1">
            <MousePointerClick size={12} />
            Кликов по CTA
          </p>
          <p className="text-lg font-bold text-[#f6f1e8] mt-0.5 tabular-nums">
            {stats.ctaClicks}
          </p>
        </div>
      </div>

      <p className="mt-3 text-[11px] text-gray-500">
        Всего показов: {stats.exposures}
      </p>
    </div>
  );
}

export function AbBookTestTab({ data, isLoading }: AbBookTestTabProps) {
  if (isLoading && !data) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-gray-800 bg-[#121212] p-10 text-center text-gray-500">
        Нет данных по A/B-тесту страницы книги
      </div>
    );
  }

  const totalUnique = data.variants.A.uniqueVisitors + data.variants.B.uniqueVisitors;
  const hasSrmWarning =
    totalUnique >= 100 &&
    data.splitPctB !== null &&
    (data.splitPctB < 47 || data.splitPctB > 53);

  return (
    <div className="space-y-6">
      {/* Шапка эксперимента и контроль сплита (SRM) */}
      <div className="rounded-xl border border-gray-800 bg-[#121212] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-amber-500/15 border border-amber-500/30">
              <FlaskConical className="h-5 w-5 text-amber-400" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#f6f1e8]">
                A/B тест страницы книги ({data.experiment})
              </h2>
              <p className="text-xs text-gray-400">
                Период: {data.days} дн. · Активное время на видимой вкладке (потолок 600 с)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {totalUnique === 0 ? (
              <span className="rounded-lg border border-gray-700 bg-[#1a1a1a] px-3 py-1.5 text-gray-400">
                Ожидание первых визитов…
              </span>
            ) : hasSrmWarning ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-amber-300">
                <AlertTriangle size={14} />
                Перекос сплита: A {data.splitPctA}% / B {data.splitPctB}%
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-emerald-300">
                <CheckCircle2 size={14} />
                Сплит: A {data.splitPctA ?? 0}% / B {data.splitPctB ?? 0}% ({totalUnique} чел.)
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Сравнение Вариант A vs Вариант B */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <VariantCard
          code="A"
          title="Nocturne Editorial (контроль)"
          accentClass="border-sky-500/30 bg-sky-500/[0.06]"
          stats={data.variants.A}
        />
        <VariantCard
          code="B"
          title="Pulp-Comic 1950-х (тест)"
          accentClass="border-fuchsia-500/35 bg-fuchsia-500/[0.07]"
          stats={data.variants.B}
          compareMedian={data.variants.A.medianSeconds}
        />
      </div>

      {/* Разбивка по устройствам */}
      <div className="rounded-xl border border-gray-800 bg-[#121212] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-800">
          <h3 className="text-sm font-bold text-[#f6f1e8]">
            Разбивка по устройствам (медиана времени и быстрые уходы)
          </h3>
        </div>
        {data.byDevice.length === 0 ? (
          <p className="p-5 text-xs text-gray-500">
            Пока нет замеров времени пребывания для разбивки по устройствам.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-800 bg-[#1a1a1a] text-xs text-gray-400">
                  <th className="px-4 py-3 text-left font-medium">Устройство</th>
                  <th className="px-4 py-3 text-right font-medium">A: замеров</th>
                  <th className="px-4 py-3 text-right font-medium">A: медиана</th>
                  <th className="px-4 py-3 text-right font-medium">A: &lt;10с</th>
                  <th className="px-4 py-3 text-right font-medium">B: замеров</th>
                  <th className="px-4 py-3 text-right font-medium">B: медиана</th>
                  <th className="px-4 py-3 text-right font-medium">B: &lt;10с</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800 text-xs">
                {data.byDevice.map((row) => (
                  <tr key={row.deviceType} className="hover:bg-white/[0.03]">
                    <td className="px-4 py-3 text-[#f6f1e8] font-medium">
                      <DeviceLabel deviceType={row.deviceType} />
                    </td>
                    <td className="px-4 py-3 text-right text-gray-400 tabular-nums">{row.aSamples}</td>
                    <td className="px-4 py-3 text-right text-sky-300 font-semibold tabular-nums">
                      {formatSeconds(row.aMedianSeconds)}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-400 tabular-nums">
                      {formatPct(row.aBounceRatePct)}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-400 tabular-nums">{row.bSamples}</td>
                    <td className="px-4 py-3 text-right text-fuchsia-300 font-semibold tabular-nums">
                      {formatSeconds(row.bMedianSeconds)}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-400 tabular-nums">
                      {formatPct(row.bBounceRatePct)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

import type { IntentSurveyReport } from "@/lib/analyticsApi";

export type IntentSurveySourceFilter = "all" | "search" | "unknown";

interface IntentSurveyTabProps {
  data: IntentSurveyReport | undefined;
  isLoading: boolean;
  days: number;
  sourceGroup: IntentSurveySourceFilter;
  onFiltersChange: (filters: {
    days: number;
    sourceGroup: IntentSurveySourceFilter;
  }) => void;
}

const INTENT_LABELS: Record<string, string> = {
  download: "Скачать файл книги",
  read_online: "Читать онлайн",
  listen: "Слушать аудиокнигу",
  buy: "Найти, где купить",
  information: "Узнать о книге или авторе",
  opinions: "Почитать мнения других читателей",
  other: "Другое / просто посмотреть",
};

function formatRate(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

export function IntentSurveyTab({
  data,
  isLoading,
  days,
  sourceGroup,
  onFiltersChange,
}: IntentSurveyTabProps) {
  const periodOptions = [
    { value: 7, label: "7 дней" },
    { value: 30, label: "30 дней" },
    { value: 90, label: "90 дней" },
    { value: 365, label: "365 дней" },
  ];
  const sourceOptions: Array<{
    value: IntentSurveySourceFilter;
    label: string;
  }> = [
    { value: "all", label: "Все" },
    { value: "search", label: "Поиск" },
    { value: "unknown", label: "Неизвестен" },
  ];

  if (isLoading) {
    return (
      <div className="py-10 text-sm text-gray-400">
        Загружаем отчёт опроса...
      </div>
    );
  }

  const report = data ?? {
    days,
    sourceGroup: sourceGroup === "all" ? null : sourceGroup,
    impressions: 0,
    respondents: 0,
    answeredImpressions: 0,
    dismissedImpressions: 0,
    incompleteImpressions: 0,
    uniqueBrowsersWithShown: 0,
    uniqueBrowsersWithAnswer: 0,
    answerRate: null,
    dismissRate: null,
    intents: [],
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-gray-300">
            Опрос о цели визита
          </h2>
          <p className="mt-1 text-xs text-gray-500">
            Уникальность считается по браузеру и является оценкой, а не
            идентификацией человека.
          </p>
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Фильтры отчёта">
          {periodOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-label={option.label}
              onClick={() =>
                onFiltersChange({ days: option.value, sourceGroup })
              }
              className={`rounded-lg border px-3 py-2 text-xs ${days === option.value ? "border-violet-500/40 bg-violet-500/20 text-violet-200" : "border-gray-800 bg-[#151515] text-gray-400"}`}
            >
              {option.label}
            </button>
          ))}
          {sourceOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-label={option.label}
              onClick={() =>
                onFiltersChange({ days, sourceGroup: option.value })
              }
              className={`rounded-lg border px-3 py-2 text-xs ${sourceGroup === option.value ? "border-sky-500/40 bg-sky-500/20 text-sky-200" : "border-gray-800 bg-[#151515] text-gray-400"}`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {[
          ["Показы", report.impressions],
          ["Уникальные браузеры с показом", report.uniqueBrowsersWithShown],
          ["Уникальные браузеры с ответом", report.uniqueBrowsersWithAnswer],
          ["Закрыли", report.dismissedImpressions],
          ["Не завершили", report.incompleteImpressions],
          ["Доля ответов по браузерам", formatRate(report.answerRate)],
        ].map(([label, value]) => (
          <div
            key={String(label)}
            className="rounded-lg border border-gray-800 bg-[#151515] p-4"
          >
            <div className="text-xs text-gray-500">{label}</div>
            <div className="mt-1 text-xl font-semibold text-white">{value}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="rounded-lg border border-gray-800 bg-[#151515] p-4">
          <h3 className="mb-4 text-sm font-semibold text-gray-200">
            Цели визита
          </h3>
          {report.intents.length === 0 ? (
            <div className="py-8 text-center text-sm text-gray-500">
              Ответов пока нет
            </div>
          ) : (
            <div className="space-y-3">
              {report.intents.map((item) => {
                const share = item.share === null ? 0 : item.share;
                return (
                  <div key={item.intent}>
                    <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                      <span className="text-gray-300">
                        {INTENT_LABELS[item.intent] ?? item.intent}
                      </span>
                      <span className="shrink-0 font-medium text-white">
                        {item.count} · {Math.round(share * 100)}%
                      </span>
                    </div>
                    <div
                      className="h-3 overflow-hidden rounded-sm bg-gray-800"
                      role="progressbar"
                      aria-label={`${INTENT_LABELS[item.intent] ?? item.intent}: ${item.count}, ${Math.round(share * 100)}%`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(share * 100)}
                    >
                      <div
                        className="h-full bg-sky-500"
                        style={{ width: `${share * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-gray-800 bg-[#151515] p-4">
          <h3 className="mb-4 text-sm font-semibold text-gray-200">
            Исходы показов
          </h3>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between text-gray-400">
              <span>Показы</span>
              <strong className="text-white">{report.impressions}</strong>
            </div>
            <div className="flex justify-between text-gray-400">
              <span>Ответили</span>
              <strong className="text-emerald-400">
                {report.answeredImpressions}
              </strong>
            </div>
            <div className="flex justify-between text-gray-400">
              <span>Закрыли</span>
              <strong className="text-amber-400">
                {report.dismissedImpressions}
              </strong>
            </div>
            <div className="flex justify-between text-gray-400">
              <span>Не завершили</span>
              <strong className="text-gray-300">
                {report.incompleteImpressions}
              </strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

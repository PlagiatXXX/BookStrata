// src/pages/AdminAnalyticsPage/components/PageUsefulnessTab.tsx
// «Полезность книжных страниц» (§9.5): сводка по двум инлайн-вопросам и
// таблица по книгам с теми же фильтрами периода и источника. Старые ответы
// опроса о цели визита показываются отдельным архивным блоком.
import { Link } from "react-router-dom";
import type {
  BookQuestionBookRow,
  BookQuestionSummary,
  BookQuestionsReport,
  IntentSurveyReport,
} from "@/lib/analyticsApi";
import {
  IntentSurveyTab,
  type IntentSurveySourceFilter,
} from "./IntentSurveyTab";
import { QUESTION_TITLES, formatUsefulness } from "./usefulnessFormat";

interface PageUsefulnessTabProps {
  data: BookQuestionsReport | undefined;
  isLoading: boolean;
  /** Запрос отчёта упал — это не «ответов нет», а сбой */
  isError?: boolean;
  days: number;
  sourceGroup: IntentSurveySourceFilter;
  onFiltersChange: (filters: {
    days: number;
    sourceGroup: IntentSurveySourceFilter;
  }) => void;
  /** Архивные ответы о цели визита до 23.12.2026 */
  archivedSurvey: IntentSurveyReport | undefined;
  archivedLoading: boolean;
}

function SummaryCard({ summary }: { summary: BookQuestionSummary }) {
  const usefulness = formatUsefulness(summary);
  return (
    <div className="rounded-xl border border-gray-800 bg-gray-950/60 p-4">
      <p className="text-sm font-semibold text-gray-200">
        {QUESTION_TITLES[summary.question]}
      </p>
      <p className="mt-1 text-xs text-gray-500">
        Показов: {summary.shown} · ответов: {summary.answered}
      </p>
      <p className="mt-3 text-2xl font-bold text-gray-100">
        {usefulness ?? "—"}
      </p>
      <p className="mt-1 text-xs text-gray-400">
        Уже читал: {summary.alreadyRead}
      </p>
      {summary.preliminary && summary.answered > 0 && (
        <p className="mt-2 inline-flex rounded border border-amber-500/40 px-2 py-0.5 text-[11px] text-amber-300">
          Предварительно: мало ответов
        </p>
      )}
    </div>
  );
}

function BookRow({ row }: { row: BookQuestionBookRow }) {
  const usefulness = formatUsefulness(row);
  return (
    <tr className="border-t border-gray-800/80">
      <td className="px-3 py-2 text-sm text-gray-200">
        {row.bookSlug ? (
          <Link
            to={`/books/${row.bookSlug}`}
            className="hover:text-white hover:underline"
          >
            {row.bookTitle ?? `Книга #${row.bookId}`}
          </Link>
        ) : (
          (row.bookTitle ?? `Книга #${row.bookId}`)
        )}
      </td>
      <td className="px-3 py-2 text-xs text-gray-400">
        {QUESTION_TITLES[row.question]}
      </td>
      <td className="px-3 py-2 text-sm tabular-nums text-gray-300">
        {row.shown}
      </td>
      <td className="px-3 py-2 text-sm tabular-nums text-gray-300">
        {row.answered}
      </td>
      <td className="px-3 py-2 text-sm tabular-nums text-gray-100">
        {usefulness ?? "—"}
        {row.preliminary && usefulness && (
          <span className="ml-1.5 align-middle text-[10px] text-amber-300">
            предварительно
          </span>
        )}
      </td>
      <td className="px-3 py-2 text-sm tabular-nums text-gray-400">
        {row.alreadyRead}
      </td>
    </tr>
  );
}

export function PageUsefulnessTab({
  data,
  isLoading,
  isError = false,
  days,
  sourceGroup,
  onFiltersChange,
  archivedSurvey,
  archivedLoading,
}: PageUsefulnessTabProps) {
  const periodOptions = [7, 30, 90, 365];
  const sourceOptions: Array<{ value: IntentSurveySourceFilter; label: string }> =
    [
      { value: "all", label: "Все" },
      { value: "search", label: "Поиск" },
      { value: "unknown", label: "Неизвестен" },
    ];

  const report: BookQuestionsReport = data ?? {
    days,
    sourceGroup: sourceGroup === "all" ? null : sourceGroup,
    questions: [],
    books: [],
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-gray-300">
            Полезность книжных страниц
          </h2>
          <p className="mt-1 text-xs text-gray-500">
            Два необязательных вопроса внутри страницы книги. Ответы «Уже
            читал» считаются отдельно.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Период"
            value={days}
            onChange={(e) =>
              onFiltersChange({ days: Number(e.target.value), sourceGroup })
            }
            className="rounded-lg border border-gray-800 bg-gray-950 px-3 py-1.5 text-sm text-gray-200"
          >
            {periodOptions.map((value) => (
              <option key={value} value={value}>
                {value} дней
              </option>
            ))}
          </select>
          <select
            aria-label="Источник перехода"
            value={sourceGroup}
            onChange={(e) =>
              onFiltersChange({
                days,
                sourceGroup: e.target.value as IntentSurveySourceFilter,
              })
            }
            className="rounded-lg border border-gray-800 bg-gray-950 px-3 py-1.5 text-sm text-gray-200"
          >
            {sourceOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="py-10 text-sm text-gray-400">
          Загружаем отчёт полезности...
        </div>
      ) : isError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200"
        >
          Не удалось загрузить отчёт полезности. Это сбой запроса, а не
          отсутствие ответов: по этим данным нельзя делать выводы о пилоте.
        </div>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            {report.questions.map((summary) => (
              <SummaryCard key={summary.question} summary={summary} />
            ))}
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-400">
              По книгам
            </h3>
            {report.books.length === 0 ? (
              <p className="text-sm text-gray-500">
                За выбранный период ответов нет.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-gray-800">
                <table className="min-w-full text-left">
                  <thead className="bg-gray-900/60 text-[11px] uppercase tracking-wider text-gray-500">
                    <tr>
                      <th className="px-3 py-2 font-medium">Книга</th>
                      <th className="px-3 py-2 font-medium">Вопрос</th>
                      <th className="px-3 py-2 font-medium">Показы</th>
                      <th className="px-3 py-2 font-medium">Ответы</th>
                      <th className="px-3 py-2 font-medium">Полезность</th>
                      <th className="px-3 py-2 font-medium">Уже читал</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.books.map((row) => (
                      <BookRow
                        key={`${row.question}-${row.bookId}`}
                        row={row}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <details className="rounded-xl border border-gray-800 bg-gray-950/40 p-4">
        <summary className="cursor-pointer text-sm font-semibold text-gray-300">
          Опрос о цели визита — архив до 23.12.2026
        </summary>
        <p className="mt-2 text-xs text-gray-500">
          Всплывающий опрос убран со страниц книг и сохранён здесь отдельно:
          его показатели не смешиваются с полезностью страниц.
        </p>
        <div className="mt-4">
          <IntentSurveyTab
            data={archivedSurvey}
            isLoading={archivedLoading}
            days={days}
            sourceGroup={sourceGroup}
            onFiltersChange={onFiltersChange}
          />
        </div>
      </details>
    </div>
  );
}

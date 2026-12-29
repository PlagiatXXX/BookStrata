import { ArrowRight, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useRegistrySummary } from './hooks/useRegistry';

const WEEK = 7 * 24 * 60 * 60 * 1000;

export function RegistryStatus({ importedAt, checkedAt }: { importedAt?: string; checkedAt: number }) {
  if (!importedAt) return <span>Реестр не загружен</span>;
  const date = new Date(importedAt);
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1">
      <span>Последняя сверка: <time dateTime={importedAt}>{date.toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })}</time></span>
      {checkedAt - date.getTime() >= WEEK && <strong className="text-amber-300 light:text-amber-800">Пора обновить реестр</strong>}
    </span>
  );
}

export function RegistrySummaryCard() {
  const { data, dataUpdatedAt, isError } = useRegistrySummary(true);
  return (
    <Link to="/admin/minjust" className="mb-5 flex items-center gap-4 rounded-xl border border-gray-700 bg-gray-800/50 p-5 text-gray-300 transition-colors hover:border-sky-400 light:border-gray-300 light:bg-white light:text-gray-700">
      <ShieldCheck aria-hidden className="shrink-0 text-sky-300 light:text-sky-800" />
      <div className="flex-1 text-sm">
        <h2 className="mb-1 text-lg font-semibold text-white light:text-gray-900">Реестр Минюста</h2>
        {isError ? 'Сводка недоступна' : data ? (
          <>
            <RegistryStatus importedAt={data.history[0]?.importedAt} checkedAt={dataUpdatedAt} />
            {data.pendingHigh > 0 && <p className="mt-1 font-medium text-rose-300 light:text-rose-800">Высокая уверенность: {data.pendingHigh}</p>}
          </>
        ) : 'Загружаем сводку…'}
      </div>
      <ArrowRight aria-hidden size={18} />
    </Link>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Confidence, Decision, RegistryFilters, RegistryMatch } from '@/lib/minjustApi';
import { useRegistryQueue } from './hooks/useRegistry';

const levels = { high: 'Высокая', medium: 'Средняя', low: 'Низкая' };
const decisions = { pending: 'На проверке', confirmed: 'Подтверждено', dismissed: 'Отклонено' };
const selectStyle = 'mt-1 block w-full rounded-lg border border-slate-500 bg-slate-900 px-3 py-2 text-sm light:bg-white';
const buttonStyle = 'cursor-pointer rounded-lg border border-slate-500 px-3 py-2 text-sm font-medium transition-colors hover:bg-slate-400/15 disabled:cursor-default disabled:opacity-50 motion-safe:active:scale-[0.98]';

function MatchRow({ match, disabled, onDecide }: {
  match: RegistryMatch;
  disabled: boolean;
  onDecide: (decision: Decision) => void;
}) {
  const { book } = match;
  return (
    <article className="rounded-xl border border-slate-600/40 bg-slate-800/40 p-5 light:bg-white">
      <div className="flex gap-4">
        {book.coverImageUrl && <img alt="" loading="lazy" className="h-24 w-16 rounded object-contain" src={book.coverImageUrl} />}
        <div className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-semibold">{book.title}</h3>
            <span className="text-xs">{book.status === 'published' ? 'Опубликована' : 'Черновик'}</span>
          </div>
          <p className="opacity-80">{book.author || 'Автор не указан'}</p>
          <p className="mt-2 text-xs tabular-nums">На полках: {book.shelves} · В тир-листах: {book.tierLists}</p>
          <Link className="mt-2 inline-block text-sky-300 hover:underline light:text-sky-800" to={`/admin/books?bookId=${book.id}`}>Открыть книгу</Link>
        </div>
      </div>
      <div className="mt-4 border-t border-slate-600/40 pt-4 text-sm">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <a className="font-semibold underline underline-offset-4" target="_blank" rel="noreferrer" href={`https://minjust.gov.ru/ru/extremist-materials/?q=${match.number}`}>Запись № {match.number}</a>
          <span className={match.confidence === 'high' ? 'text-amber-300 light:text-amber-800' : ''}>{levels[match.confidence]} уверенность</span>
          <span className="rounded-md bg-slate-500/15 px-2 py-1 text-xs">{decisions[match.decision]}</span>
        </div>
        <p className="mt-3 font-medium">{match.reason}</p>
        <blockquote className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap border-l-2 border-slate-500 pl-3 leading-relaxed opacity-85 [overflow-wrap:anywhere]">{match.material}</blockquote>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        {match.decision === 'pending' ? <>
          <button disabled={disabled} onClick={() => onDecide('confirmed')} className={buttonStyle}>Подтвердить совпадение</button>
          <button disabled={disabled} onClick={() => onDecide('dismissed')} className={buttonStyle}>Ложное совпадение</button>
        </> : <button disabled={disabled} onClick={() => onDecide('pending')} className={buttonStyle}>Вернуть на проверку</button>}
      </div>
    </article>
  );
}

export function RegistryQueue() {
  const [filters, setFilters] = useState<RegistryFilters>({ offset: 0, limit: 20, decision: 'pending' });
  const { offset, limit } = filters;
  const { matches, decision } = useRegistryQueue(filters);
  const total = matches.data?.total ?? 0;
  return (
    <section aria-label="Совпадения">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <h2 className="text-xl font-semibold">Совпадения{matches.data && ` · ${total}`}</h2>
        <div className="flex flex-wrap gap-3 text-xs">
          <label>Уровень
            <select aria-label="Уровень" className={selectStyle} value={filters.confidence ?? ''}
              onChange={event => setFilters({...filters, offset:0, confidence: (event.target.value || undefined) as Confidence | undefined})}>
              <option value="">Все уровни</option>
              {Object.entries(levels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Решение
            <select aria-label="Решение" className={selectStyle} value={filters.decision ?? ''}
              onChange={event => setFilters({...filters, offset:0, decision: (event.target.value || undefined) as Decision | undefined})}>
              <option value="">Все решения</option>
              {Object.entries(decisions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
      </div>
      {matches.isPending && <p role="status">Загружаем совпадения…</p>}
      {matches.isError && <p role="alert">Очередь недоступна. <button className="underline" onClick={() => void matches.refetch()}>Повторить</button></p>}
      {decision.error && <p className="mb-3 text-rose-300 light:text-rose-800" role="alert">{decision.error.message}</p>}
      {matches.isSuccess && matches.data.items.length === 0 && <p className="text-sm opacity-80">По выбранным фильтрам совпадений нет.</p>}
      <div className="space-y-4">
        {matches.data?.items.map(match => (
          <MatchRow key={match.id} match={match} disabled={decision.isPending || matches.isError}
            onDecide={value => decision.mutate({ id: match.id, version: match.version, decision: value })} />
        ))}
      </div>
      {(offset > 0 || total > limit) && (
        <nav aria-label="Страницы совпадений" className="mt-5 flex items-center justify-between gap-2">
          <button className={buttonStyle} disabled={!offset} onClick={() => setFilters({...filters,offset:offset - limit})}>Назад</button>
          <span className="text-sm tabular-nums">Страница {offset / limit + 1}</span>
          <button className={buttonStyle} disabled={offset + limit >= total} onClick={() => setFilters({...filters,offset:offset + limit})}>Далее</button>
        </nav>
      )}
    </section>
  );
}

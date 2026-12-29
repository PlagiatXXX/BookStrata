import { useState } from 'react';
import { ArrowLeft, ArrowUpRight, FileUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuthContext';
import type { RegistryImport } from '@/lib/minjustApi';
import { useRegistryImport, useRegistrySummary } from './hooks/useRegistry';
import { RegistryStatus } from './RegistrySummaryCard';
import { RegistryQueue } from './RegistryQueue';

function UploadCsv() {
  const upload = useRegistryImport();
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);

  function submit(files: FileList | null) {
    if (upload.isPending || !files?.length) return;
    upload.reset();
    if (files.length !== 1 || !/\.csv$/i.test(files[0].name)) return setError('Выберите один файл CSV.');
    if (!files[0].size || files[0].size > 6 * 1024 * 1024) return setError('Выберите непустой CSV размером до 6 МБ.');
    setError('');
    upload.mutate(files[0]);
  }

  return (
    <div className="min-w-0 sm:w-72">
      <label
        className={`flex min-h-28 flex-col items-center justify-center rounded-xl border border-dashed p-4 text-center text-sm transition-colors focus-within:ring-2 focus-within:ring-sky-400 ${
          dragging ? 'border-sky-400 bg-sky-400/10' : 'border-slate-500 hover:border-sky-400'
        } ${upload.isPending ? 'cursor-wait' : 'cursor-pointer'}`}
        onDragOver={event => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={event => { event.preventDefault(); setDragging(false); submit(event.dataTransfer.files); }}
      >
        <input type="file" aria-label="Выбрать CSV" accept=".csv" className="sr-only" disabled={upload.isPending}
          onChange={event => { submit(event.currentTarget.files); event.currentTarget.value = ''; }} />
        <FileUp aria-hidden size={21} className="mb-2 text-sky-300 light:text-sky-800" />
        <strong>{upload.isPending ? 'Сверяем каталог…' : 'Выбрать CSV'}</strong>
        <span className="text-xs opacity-80">или перетащите файл до 6 МБ</span>
      </label>
      {(error || upload.error) && <p role="alert" className="mt-2 text-sm text-rose-300 light:text-rose-800">{error || upload.error?.message}</p>}
      {upload.isSuccess && <p role="status" className="mt-2 text-sm text-emerald-300 light:text-emerald-800">Реестр обновлён. Новых совпадений: {upload.data.newMatches}.</p>}
    </div>
  );
}

function History({ rows }: { rows: RegistryImport[] }) {
  return (
    <details className="mt-4 border-t border-slate-600/40 pt-3 text-sm">
      <summary className="cursor-pointer font-medium">История обновлений ({rows.length})</summary>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-right whitespace-nowrap tabular-nums">
          <thead><tr>{['Дата', 'В реестре', 'Добавлено', 'Изменено', 'Выбыло', 'Книг', 'Новых совпадений'].map(label => (
            <th key={label} scope="col" className="px-2 py-2 text-xs font-medium first:text-left">{label}</th>
          ))}</tr></thead>
          <tbody>{rows.map(row => (
            <tr className="border-t border-slate-600/30" key={row.id}>
              <th scope="row" className="px-2 py-2 text-left font-normal">{new Date(row.importedAt).toLocaleString('ru-RU')}</th>
              {[row.active, row.added, row.changed, row.removed, row.checked, row.newMatches].map((value, index) => (
                <td key={index} className="px-2 py-2">{value}</td>
              ))}
            </tr>
          ))}</tbody>
        </table>
      </div>
    </details>
  );
}

function RegistryContents() {
  const summary = useRegistrySummary(true);
  const current = summary.data?.history[0];
  return (
    <div className="min-h-screen bg-[#0f0f1a] text-slate-100 light:bg-gray-100 light:text-gray-900">
      <div className="mx-auto max-w-5xl px-4 py-7 sm:px-8 sm:py-10">
        <Link to="/admin" className="inline-flex items-center gap-2 text-sm opacity-80 hover:opacity-100"><ArrowLeft size={17} />Назад в админку</Link>
        <h1 className="mt-6 text-3xl font-bold tracking-tight">Реестр Минюста</h1>
        <p className="mt-2 text-sm opacity-80">Совпадения требуют ручной проверки. Решения здесь не меняют публикацию книг.</p>

        <section aria-label="Обновление реестра" className="my-7 rounded-2xl border border-slate-600/40 bg-slate-800/40 p-5 light:bg-white sm:p-6">
          <div className="flex flex-col justify-between gap-5 sm:flex-row">
            <div className="flex-1 text-sm">
              <h2 className="mb-2 text-lg font-semibold">Еженедельная сверка</h2>
              {summary.isError ? <p role="alert">Не удалось получить сводку. <button onClick={() => void summary.refetch()} className="underline">Повторить</button></p>
                : summary.isPending ? 'Загружаем сводку…' : <RegistryStatus importedAt={current?.importedAt} checkedAt={summary.dataUpdatedAt} />}
              {current && <p className="mt-1 tabular-nums">В реестре: {current.active} · Проверено книг: {current.checked} · Новых совпадений: {current.newMatches}</p>}
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 font-medium text-sky-300 light:text-sky-800">
                <a href="https://minjust.gov.ru/uploaded/files/exportfsm.csv" className="hover:underline" target="_blank" rel="noreferrer">Скачать CSV</a>
                <a href="https://minjust.gov.ru/ru/extremist-materials/" className="inline-flex items-center gap-1 hover:underline" target="_blank" rel="noreferrer">Официальный список <ArrowUpRight size={15} /></a>
              </div>
              <p className="mt-2 text-xs opacity-75">Загрузите скачанный файл без изменений. Сам CSV на сервере не сохраняется.</p>
            </div>
            <UploadCsv />
          </div>
          {current && summary.data && <History rows={summary.data.history} />}
        </section>
        {current && <RegistryQueue />}
      </div>
    </div>
  );
}

export default function AdminRegistryPage() {
  const { user } = useAuth();
  // Общий AdminGuard допускает также модераторов. Реестр видит только администратор.
  if (user?.role !== 'admin') return <h1 className="p-8">Доступ запрещён</h1>;
  return <RegistryContents />;
}

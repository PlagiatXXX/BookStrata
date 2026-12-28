import type { EditorialPayload, PublicationCandidate, PublicationResult } from '@/lib/adminBooksApi';
import { ApiRequestError } from '@/lib/api-client';
import { decision } from '../editorial/notes';
import { dnaCount } from '../editorial/progress';
import { publicationChanges, publicationText } from '../editorial/publication';
import { reviewOverview } from '../editorial/review';
import { reviewLabel } from '../editorial/reviewFields';
import { secondary } from './EditorialControls';
import { EditorialSeries } from './EditorialMatching';
import { EditorialRatings } from './EditorialRatings';
import { NoticeList, PublicationHistory } from './PublicationHistory';

interface Props {
  data: EditorialPayload;
  review: Extract<PublicationResult, { status: 'review' }>;
  main: PublicationCandidate;
  change: (patch: Partial<EditorialPayload>) => void;
  recheck: (paths: string[]) => void;
}

export function PublicationError({ error, data }: { error: Error; data: EditorialPayload }) {
  const invalid = error instanceof ApiRequestError && error.status === 422;
  const lines = invalid ? error.message.split('; ') : [error.message];
  return <div className="space-y-2 border-l-2 border-[var(--collection-primary)] pl-4" role="alert">
    <h2 className="font-semibold">{invalid ? 'Публикация заблокирована' : 'Не удалось завершить публикацию'}</h2>
    <NoticeList messages={[...new Set(lines.map(line => publicationText(line, data)))]} />
    <p className="text-sm">Правки остались в форме.</p>
  </div>;
}

export function PublicationPanel({ data, review, main, change, recheck }: Props) {
  const { preview, current, duplicates } = review;
  const { book, dna } = data;
  const view = reviewOverview(data, current.id);
  const changes = publicationChanges(data, view);
  const pending = view.facts.filter(f => !f.verified && !f.item.hidden).map(f => f.path);
  const chain = data.contextChain ?? [];
  const focus = [...new Set([...changes.map(item => item.path), ...pending])];
  const notices = preview?.notices.map(({ path, message }) => path ? `${reviewLabel(path, data)}: ${message}` : message) ?? review.warnings;
  const warnings = [...new Set([...notices, ...view.alerts.map(decision)].filter(Boolean).map(line => publicationText(line, data)))];
  const axes = dnaCount(data);
  const excluded = preview ? [
    ...preview.excludedFacts.map(title => `«${title}» — останется в редакторе`),
    !preview.dna && axes && `Неполный профиль ДНК: ${axes} из 6`,
    dna?.analysis?.trim() && (!dna.analysisPublic || !preview.dna) && 'Внутренний анализ ДНК',
    !book.series?.id && book.series?.name && `Ссылка на цикл «${book.series.name}»`,
  ].filter((line): line is string => !!line) : [];
  return <>
    <div className="space-y-1">
      <h2 className="text-lg font-semibold">{current.title}{current.author && ` — ${current.author}`}</h2>
      <p className="text-sm text-[var(--ink-1)]">{duplicates.length
        ? 'До публикации выберите решение для каждого возможного дубля.'
        : preview?.characterMatches?.length ? 'Проверьте связи персонажей с каталогом ниже.' : 'Блокирующих ошибок нет.'}</p>
    </div>
    {!!warnings.length && <section className="space-y-2 border-l-2 border-[var(--collection-primary)] pl-4">
      <h3 className="font-semibold">Требует внимания · {warnings.length}</h3>
      <p className="text-sm text-[var(--ink-1)]">Можно оставить всё как есть. Ваше подтверждение действует только для этой публикации.</p>
      <NoticeList messages={warnings} />
    </section>}
    {!!(book.series?.name || book.series?.originalName) && !book.series.id && <div className="space-y-2">
      <p className="text-sm">{book.series.name || book.series.originalName}{book.series.number != null && ` · №${book.series.number}`}</p>
      <EditorialSeries book={book} change={change} />
    </div>}
    {!!focus.length && <section className="space-y-3">
      {!!changes.length && <h3 className="font-semibold">Изменения после проверки · {changes.length}</h3>}
      {[...new Set(changes.map(change => change.origin))].map(origin => <div key={origin} className="text-sm">
        <p className="text-[var(--ink-1)]">{origin}</p>
        <ul className="list-disc pl-5">{changes.filter(item => item.origin === origin).map(item => <li key={item.path}>{item.label}</li>)}</ul>
      </div>)}
      <button type="button" className={secondary} onClick={() => recheck(focus)}>{changes.length ? 'Перепроверить изменения' : 'Перепроверить факты'}</button>
    </section>}
    {preview && <section className="space-y-2">
      <h3 className="font-semibold">Содержание публикации</h3>
      <ul className="grid gap-x-5 gap-y-2 text-sm tabular-nums sm:grid-cols-2">
        <li>Паспорт книги и обложка</li>
        <li>Гид по чтению: {preview.guide ? 'есть' : 'нет'}</li>
        <li>Книжный ДНК: {axes} из 6</li>
        <li>Факты: {preview.facts} · Цитаты: {preview.quotes}</li>
        <li>Смысловые блоки: {preview.insights}</li>
        <li>Персонажи: {preview.characters} · Связи: {preview.relations}</li>
      </ul>
      {chain.some(item => item.title?.trim() || item.text?.trim()) && <fieldset className="min-w-0 text-sm">
        <legend className="font-medium">Факты и цитаты на странице книги</legend>
        <p className="my-1 text-[var(--ink-1)]">Снимите отметку, чтобы оставить материал только в редакторе.</p>
        {chain.map((item, index) => {
          if (!item.title?.trim() && !item.text?.trim()) return null;
          const title = item.title?.trim() || item.text?.trim();
          return <label key={index} className="flex min-h-10 items-center gap-2">
            <input type="checkbox" aria-label={`Публиковать: ${title}`} className="accent-[var(--collection-primary)]"
              checked={!item.hidden} onChange={event => change({ contextChain: chain.map((entry, i) => i === index
                ? { ...entry, hidden: !event.target.checked } : entry) })} />
            <span>{title}</span>
          </label>;
        })}
      </fieldset>}
      {preview.series && <p className="text-sm">Цикл: <a className="underline" target="_blank" rel="noopener noreferrer"
        href={`/series/${encodeURIComponent(preview.series.slug)}`}>{preview.series.name}</a>
        {book.series?.number != null && ` · №${book.series.number}`}{preview.series.author && ` · ${preview.series.author.name}`}
      </p>}
    </section>}
    {!!excluded.length && <section className="space-y-2">
      <h3 className="font-semibold">Не попадёт в публикацию</h3>
      <NoticeList messages={excluded} />
    </section>}
    <EditorialRatings data={data} change={change} result={main.rating} />
    <PublicationHistory data={data} />
  </>;
}

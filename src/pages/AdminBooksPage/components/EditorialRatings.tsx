import type { EditorialPayload, PublicationCandidate } from '@/lib/adminBooksApi';
import { ratingIdentity } from '../../../../backend/src/shared/editorial/ratings';
import { sanitizeExternalRatingSources } from '../../../../backend/src/modules/books/externalRating';
import { control, pair } from './EditorialControls';

interface Props {
  data: EditorialPayload;
  change: (patch: Partial<EditorialPayload>) => void;
  result?: PublicationCandidate['rating'];
}

export function EditorialRatings({ data, change, result }: Props) {
  return <div className="space-y-3 text-sm">
    {result !== undefined && <p className="font-semibold">{result
      ? `Внешняя оценка: ${result.value.toFixed(1).replace('.', ',')} из 10 · ${result.votes.toLocaleString('ru-RU')} оценок · ${result.platforms.map(p => p.label).join(', ')}`
      : 'Внешняя оценка не появится: нет подтверждённых данных для расчёта.'}</p>}
    {!!data.book.ratings?.length && <p className="text-[var(--ink-1)]">Сверьте балл, шкалу и число оценок на странице книги. При отложенном решении сохраняется последняя подтверждённая оценка.</p>}
    {data.book.ratings?.map(({ site, score, scale, count, date, ref, url }, index) => {
      const path = `book.ratings[${index}]`;
      const comment = ratingIdentity(data, index);
      const source = data.sources?.find(s => ref && s.id === ref && (s.step ?? 'passport') === 'passport');
      // У оценок из старого каталога есть ссылка, но нет прочитанного источника для нового подтверждения.
      const link = source?.url || url;
      const target = link && URL.canParse(link) ? new URL(link) : null;
      const action = data.decisions?.find(d => d.path === path && d.comment === comment)?.action ?? 'deferred';
      const [valid] = sanitizeExternalRatingSources([{ platform: site, score, scale, votes: count }]);
      let reason = '';
      if (!count || count < 0 || !Number.isSafeInteger(count)) reason = 'Нет точного числа оценок';
      else if (!score || !scale || score <= 0 || score > scale) reason = 'Проверьте балл и шкалу';
      else if (!valid) reason = 'Площадка не участвует в расчёте';
      else if (!source?.url || source.status !== 'read') reason = 'Нет прочитанного источника';
      const name = site || `Площадка ${index + 1}`;
      const skipped = action === 'confirmed' && result && !result.platforms.some(p => p.label === valid?.platform);
      return <div className={`${pair} items-start gap-y-2!`} key={path}>
        <div>{target && ['http:', 'https:'].includes(target.protocol) && !target.username && !target.password
          ? <a className="underline" target="_blank" rel="noopener noreferrer" href={target.href}>{name}</a> : name}
          <p>{score ?? '—'} из {scale ?? '—'} · {count ?? '—'} оценок{date && ` · ${date}`}</p>
          {(reason || skipped) && <p className="text-[var(--ink-1)]">{reason || 'Резервная площадка: приоритет у русскоязычных оценок'}</p>}
        </div>
        <select className={`${control} text-sm!`} aria-label={`Решение по оценке ${name}`} value={action} onChange={event => {
          const value = event.target.value as 'confirmed' | 'deferred' | 'rejected';
          change({ decisions: [...(data.decisions ?? []).filter(d => d.path !== path), { path, action: value, comment }] });
        }}>
          <option value="deferred">Отложить</option><option disabled={!!reason} value="confirmed">Подтверждаю оценку</option>
          <option value="rejected" disabled={!valid}>Исключить из расчёта</option>
        </select>
      </div>;
    })}
  </div>;
}

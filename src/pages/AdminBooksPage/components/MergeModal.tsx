// src/pages/AdminBooksPage/components/MergeModal.tsx
// Ручной merge дубля в канон (Фаза 7): книга, на которой нажали «Склеить»,
// становится каноном; здесь ищем книгу-дубль, которую канон поглотит
// (перенос связей + mergedIntoId + история для аудита).
import { useState, type ReactNode } from "react";
import { X, Search } from "lucide-react";
import type { AdminBookListItem, PublicationCandidate, PublicationConfirmation, PublicationResult } from "@/lib/adminBooksApi";
import { primary, secondary } from './EditorialControls';
import { PublicationCharacters } from './PublicationCharacters';

const sectionNames: Record<string, string> = { book: 'Паспорт', guide: 'Читательский гид', dna: 'ДНК', contextChain: 'Факты',
  insights: 'Смысловые блоки', characters: 'Персонажи', cover: 'Обложка', sources: 'Источники', reviews: 'Проверка' };

function Candidate({ book }: { book: PublicationCandidate }) {
  return <div className="flex min-w-0 gap-3">
    {book.coverImageUrl && <img className="h-24 w-16 shrink-0 object-contain" referrerPolicy="no-referrer" alt={`Обложка №${book.id}`} src={book.coverImageUrl} />}
    <div className="min-w-0 space-y-1 text-sm">
      <p className="text-[var(--ink-1)]">№{book.id} · {book.status === 'published' ? 'Опубликована' : 'Черновик'}</p>
      <strong>{book.title}</strong><p>{book.author || 'Автор не указан'} · {book.publishedYear ?? 'Год неизвестен'}</p>
      {book.hasDraft && <p>Есть редакторский черновик</p>}
    </div>
  </div>;
}

export function PublicationComparison({ review, confirm, postpone, busy, children }: {
  review: Extract<PublicationResult, { status: 'review' }>; confirm: (value: PublicationConfirmation) => void;
  postpone: () => void; busy: boolean;
  children?: (main: PublicationCandidate) => ReactNode;
}) {
  const { current, duplicates, warnings, token } = review;
  const groups = review.preview?.characterMatches ?? [];
  const [heroes, setHeroes] = useState(() => new Map<string, number | null>(
    groups.flatMap(group => group.automaticId === null ? [] : [[group.key, group.automaticId] as const]),
  ));
  const [choice, setChoice] = useState<Record<number, 'different' | 'merge'>>({});
  const [accepted, setAccepted] = useState(false);
  const merging = duplicates.filter(b => choice[b.id] === 'merge');
  const main = current.status === 'published' ? current : merging.find(b => b.status === 'published') ?? current;
  const slugBlocked = (main.id === current.id || !main.slug) && review.preview?.slugOwners?.some(id => choice[id] !== 'merge');
  const ready = !slugBlocked && duplicates.every(b => choice[b.id]) && (!merging.length || accepted) && groups.every(g => heroes.has(g.key));
  return <fieldset className="min-w-0 space-y-5 border-b border-[var(--ink-1)]/25 pb-6" disabled={busy}>
    <legend className="mb-3 text-xl font-semibold">Проверка перед публикацией</legend>
    {children ? children(main) : !!warnings.length && <ul className="list-disc space-y-1 pl-5 text-sm">{warnings.map(text => <li key={text}>{text}</li>)}</ul>}
    {!!groups.length && <PublicationCharacters groups={groups} choices={heroes} choose={(key, characterId) => {
      setHeroes(new Map(heroes).set(key, characterId));
      setAccepted(false);
    }} />}
    {duplicates.map(b => <fieldset key={b.id} className="min-w-0 space-y-4 border-t border-[var(--ink-1)]/25 pt-4">
      <legend className="pr-3 font-medium">Возможный дубль №{b.id}</legend>
      <div className="grid gap-4 sm:grid-cols-2"><Candidate book={current} /><Candidate book={b} /></div>
      {b.conflicts.length > 0 && <p className="text-sm">В другой карточке отличаются: {b.conflicts.map(c => sectionNames[c] ?? c).join(', ')}.{' '}
        <a className="underline" target="_blank" rel="noopener" href={`/admin/books?editorial=${b.id}`}>Сверить черновик</a></p>}
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {(['different', 'merge'] as const).map(action => <label key={action} className="flex min-h-10 items-center gap-2 text-sm">
          <input type="radio" name={`duplicate-${b.id}`} checked={choice[b.id] === action} disabled={action === 'different' && !b.canSeparate}
            onChange={() => { setChoice({ ...choice, [b.id]: action }); setAccepted(false); }} />
          {action === 'merge' ? 'Объединить' : 'Разные произведения'}
        </label>)}
      </div>
      {!b.canSeparate && <p className="text-sm">У книг совпадает адрес или внешний идентификатор. Для двух записей нужны уникальные значения.</p>}
    </fieldset>)}
    {slugBlocked && <p role="alert" className="border-l-2 border-[var(--collection-primary)] pl-4 text-sm">
      Адрес книги уже занят. Для разных произведений укажите другой адрес в паспорте. Объединяйте только дубли.
    </p>}
    {!!merging.length && <div className="space-y-2 text-sm">
      <strong>Основная запись: №{main.id} · {main.slug}</strong>
      <p>Другие записи перейдут в архив. Комментарии, оценки, полки и позиции в тир-листах перенесутся в основную запись. Прежние адреса сохранятся.</p>
      <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={accepted} onChange={e => setAccepted(e.target.checked)} />
        Использовать материалы текущей формы целиком. Другие редакции останутся в истории или архиве. Чтобы изменить состав материалов, отложите решение и внесите правки.</label>
    </div>}
    <div className="flex flex-wrap gap-3">
      <button type="button" className={primary} disabled={!ready} onClick={() => confirm({
        token, duplicates: duplicates.map(({ id }) => ({ id, action: choice[id] })),
        ...(groups.length && { characters: groups.map(({ key }) => ({ key, characterId: heroes.get(key)! })) }),
      })}>Подтвердить публикацию</button>
      <button type="button" className={secondary} onClick={postpone}>Отложить решение</button>
    </div>
    <p className="text-sm text-[var(--ink-1)]">До подтверждения изменения не опубликованы. Черновик можно сохранить отдельно.</p>
  </fieldset>;
}

interface Props {
  book: { id: number; title: string };
  searching: boolean;
  candidates: AdminBookListItem[];
  merging: boolean;
  onSearch: (q: string) => void;
  onMerge: (targetId: number) => void;
  onClose: () => void;
}

export function MergeModal({ book, searching, candidates, merging, onSearch, onMerge, onClose }: Props) {
  const [q, setQ] = useState("");

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-full max-w-xl rounded-2xl border border-[var(--ink-3)] bg-[var(--bg-1)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="text-lg font-bold text-[var(--ink-0)]">Поглощение дубля</h2>
            <p className="mt-1 text-sm text-[var(--ink-1)]">
              Канон: <span className="font-medium text-[var(--ink-0)]">«{book.title}» (#{book.id})</span> — эта
              книга останется. Найдите книгу-дубль: её связи (рейтинги, тир-листы, коллекции) перенесутся
              в канон, дубль получит метку mergedIntoId.
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-[var(--ink-1)] hover:bg-[var(--ink-3)] hover:text-white cursor-pointer" aria-label="Закрыть">
            <X size={18} />
          </button>
        </div>

        <div className="mb-4 flex items-center gap-2 rounded-lg border border-[var(--ink-3)] bg-[var(--bg-0)] px-3 py-2">
          <Search size={16} className="shrink-0 text-[var(--ink-2)]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && onSearch(q)}
            placeholder="Название книги-дубля… (Enter)"
            className="flex-1 bg-transparent text-sm text-[var(--ink-0)] outline-none placeholder:text-[var(--ink-2)]"
          />
          <button
            onClick={() => onSearch(q)}
            disabled={searching || !q.trim()}
            className="rounded-lg bg-[var(--accent-main)] px-3 py-1 text-xs font-medium text-[var(--bg-0)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {searching ? "…" : "Найти"}
          </button>
        </div>

        <div className="max-h-80 space-y-2 overflow-y-auto">
          {/* Сам канон в кандидатах не показываем (иначе merge сам с собой → 400) */}
          {candidates
            .filter((c) => c.id !== book.id)
            .map((c) => (
              <div key={c.id} className="flex items-center gap-3 rounded-lg border border-[var(--ink-3)] bg-[var(--bg-0)] p-3">
                <img
                  src={c.coverImageUrl || undefined}
                  alt=""
                  className="h-12 w-8 shrink-0 rounded object-cover"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[var(--ink-0)]">{c.title}</p>
                  <p className="truncate text-xs text-[var(--ink-2)]">
                    {c.author ?? "—"} · {c.status === "published" ? "опубликована" : "черновик"} · #{c.id}
                  </p>
                </div>
                <button
                  onClick={() => onMerge(c.id)}
                  disabled={merging}
                  title="Поглотить этот дубль каноном"
                  className="rounded-lg border border-red-500/40 px-3 py-1.5 text-xs text-red-300 hover:bg-red-500/10 disabled:opacity-50 cursor-pointer"
                >
                  {merging ? "…" : "Поглотить"}
                </button>
              </div>
            ))}
          {!searching && q && candidates.filter((c) => c.id !== book.id).length === 0 && (
            <p className="text-center text-sm text-[var(--ink-2)]">Ничего не найдено</p>
          )}
        </div>
      </div>
    </div>
  );
}

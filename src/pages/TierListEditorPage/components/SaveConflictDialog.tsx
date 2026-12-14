import { useEffect, useRef } from 'react';
import type { SaveChoice, SaveConflict } from '@/lib/tierListApi';
import type { TierListData } from '@/types';

interface Props {
  conflict: SaveConflict;
  list: TierListData;
  onChoice: (choice: SaveChoice | null) => void;
}

export function SaveConflictDialog({ conflict, list, onChoice }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  const { kind, left, right, title, author, year, covers } = conflict;
  const incoming = list.books[right];
  const heading = kind === 'identity' ? 'Это одна и та же книга?' : kind === 'cover' ? 'Какую обложку оставить?' : 'Книга в двух тирах';
  const button = 'rounded-xl border border-current/25 p-3 font-medium hover:bg-gray-500/10';
  return (
    <dialog ref={dialog} aria-labelledby="save-question" onCancel={event => { event.preventDefault(); onChoice(null); }}
      className="m-auto w-[min(92vw,28rem)] rounded-2xl bg-white p-6 text-gray-900 shadow-xl backdrop:bg-black/60 dark:bg-gray-900 dark:text-white">
      <h2 id="save-question" className="mb-4 text-xl font-bold">{heading}</h2>
      {kind === 'identity' && <>
        <p>Совпали название и автор. При объединении обе заметки останутся у одной книги.</p>
        <ul className="my-4 list-disc space-y-2 pl-5">
          <li><strong>{list.books[left] ? 'В тир-листе' : 'В каталоге'}</strong> — {[title, author, year].filter(Boolean).join(' · ')}</li>
          <li><strong>Добавляемая книга</strong> — {[incoming?.title ?? title, incoming?.author, incoming?.year].filter(Boolean).join(' · ')}</li>
        </ul>
        <div className="grid gap-2">
          <button className={button} onClick={() => onChoice('separate')}>Это разные книги</button>
          <button className={button} onClick={() => onChoice('merge')}>Объединить</button>
        </div>
      </>}
      {kind === 'cover' && <>
        <p>{title}</p>
        <div className="mt-3 grid grid-cols-2 gap-3">{covers?.map((url, index) => (
          <button key={url} className={button} onClick={() => onChoice(index ? 'right' : 'left')}>
            <img src={url} alt="" className="mb-2 h-40 w-full object-contain" />Обложка {index + 1}
          </button>
        ))}</div>
      </>}
      {kind === 'tier' && <p>«{list.books[title]?.title ?? title}» находится в двух тирах. Оставьте книгу в одном тире и сохраните снова.</p>}
      <p className="mt-4 text-sm opacity-80">Если вернуться в редактор, изменения останутся в черновике. Нажмите «Сохранить», чтобы возобновить автосохранение.</p>
      <button className="mt-3 w-full p-2 underline" onClick={() => onChoice(null)}>Вернуться в редактор</button>
    </dialog>
  );
}

import { BookOpen, ChevronRight, Library, Search, X } from 'lucide-react';
import { Modal } from '@/ui/Modal';

const options = [
  { id: 'search', icon: Search, title: 'Создать свой рейтинг', hint: 'Найдите первую книгу по названию или автору. Регистрация не нужна.' },
  { id: 'livelib', icon: Library, title: 'Импортировать из LiveLib', hint: 'Выберите книги из прочитанного. Для импорта понадобится вход в BookStrata.' },
  { id: 'example', icon: BookOpen, title: 'Попробовать на примере', hint: 'Расставьте 8 знакомых книг по уровням от «Шедевр» до «Плохо».' },
] as const;

export type GuestStart = (typeof options)[number]['id'] | 'empty';

export function GuestStartModal({ onChoose }: { onChoose: (choice: GuestStart) => void }) {
  const close = () => onChoose('empty');
  return (
    <Modal isOpen onClose={close} maxWidth="lg" titleId="guest-start-title"
      className="nb-heavy-border bg-(--theme-surface-3) text-(--theme-text) shadow-(--theme-shadow-lg)">
      <div className="flex items-center justify-between gap-3 p-5">
        <h2 id="guest-start-title" className="text-xl font-black">С чего начнём?</h2>
        <button type="button" aria-label="Открыть пустой редактор" onClick={close}
          className="cursor-pointer p-2 hover:text-(--theme-accent-primary)"><X size={20} /></button>
      </div>
      <div className="grid gap-3 px-4 pb-5 sm:px-5">
        {options.map(({ id, icon: Icon, title, hint }) => (
          <button key={id} type="button" autoFocus={id === 'search'} onClick={() => onChoose(id)}
            className={`nb-heavy-border flex cursor-pointer items-center gap-3 p-3 text-left hover:border-(--theme-accent-primary) focus-visible:ring-2 focus-visible:ring-(--theme-focus) sm:p-4 ${
              id === 'search' ? 'bg-(--theme-accent-primary) text-(--theme-on-accent)' : 'bg-(--theme-surface-4)'
            }`}>
            <Icon size={21} className="shrink-0" />
            <span className="flex-1">
              <span className="block font-bold leading-tight">{title}</span>
              <span className="mt-1 block text-sm leading-snug">{hint}</span>
            </span>
            <ChevronRight size={18} className="shrink-0" />
          </button>
        ))}
      </div>
    </Modal>
  );
}

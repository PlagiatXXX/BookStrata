import type { PublicationCharacterMatch } from '@/lib/adminBooksApi';

interface Props {
  groups: PublicationCharacterMatch[];
  choices: ReadonlyMap<string, number | null>;
  choose: (key: string, characterId: number | null) => void;
}

export function PublicationCharacters({ groups, choices, choose }: Props) {
  const pending = groups.filter(group => !choices.has(group.key)).length;
  return <section className="space-y-4 border-t border-[var(--ink-1)]/25 pt-4 text-sm">
    <div className="space-y-1">
      <h3 className="text-base font-semibold">Персонажи в каталоге</h3>
      <p className="text-[var(--ink-1)]" aria-live="polite">{pending
        ? `Осталось выбрать: ${pending}. Если это тёзка, создайте отдельную запись.`
        : 'Имя, роль и описание в этой книге сохранятся. Другие книги не изменятся.'}</p>
    </div>
    {groups.map((group, index) => {
      const selected = choices.get(group.key);
      return <fieldset key={group.key} className="min-w-0 space-y-1 rounded-lg bg-[var(--bg-1)] px-3 pb-2 pt-1">
        <legend className="max-w-full px-1 font-medium [overflow-wrap:anywhere]">
          №{group.position} · {group.name}{group.universeSlug && ` · ${group.universeSlug}`}
        </legend>
        {group.summary && <p className="text-[var(--ink-1)] [overflow-wrap:anywhere]">{group.summary}</p>}
        {group.candidates.map(item => {
          const taken = selected !== item.id && [...choices.values()].includes(item.id);
          return <label key={item.id} className="flex min-h-11 items-start gap-3 py-2 has-[:disabled]:opacity-60">
            <input type="radio" name={`character-${index}`} className="mt-1 shrink-0" disabled={taken}
              aria-label={`Связать: ${item.name} (№${item.id})`} checked={selected === item.id}
              onChange={() => choose(group.key, item.id)} />
            <span className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
              <span className="block font-medium">Связать: {item.name} · №{item.id}</span>
              <span className="block">{[item.match === 'alias' ? `Совпал псевдоним «${group.name}»` : 'Совпало имя',
                item.otherAuthor && 'Другой автор', item.otherSeries && 'Другой цикл',
                item.universeSlug && `Вселенная: ${item.universeSlug}`, `Книг: ${item.bookCount}`].filter(Boolean).join(' · ')}</span>
              {item.books.map((book, i) => <span key={i} className="block text-[var(--ink-1)]">
                {[book.title, book.author, book.series].filter(Boolean).join(' · ')}
              </span>)}
              {taken && <span className="block">Уже выбран для другого персонажа этой книги</span>}
              {group.automaticId === item.id && selected === item.id && <span className="block font-medium">Выбрано автоматически</span>}
            </span>
          </label>;
        })}
        <label className="flex min-h-11 items-center gap-3">
          <input type="radio" name={`character-${index}`} checked={selected === null} onChange={() => choose(group.key, null)} />
          Это другой герой
        </label>
      </fieldset>;
    })}
  </section>;
}

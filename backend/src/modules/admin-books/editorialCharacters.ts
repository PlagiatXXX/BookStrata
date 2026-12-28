import type { Prisma } from '@prisma/client';
import { characterContext, characterMatch } from '../../shared/editorial/characterMatch.js';
import type { PublicationCharacterMatch } from '../../shared/editorial/publication.js';
import { exactCharacterIds } from '../characters/characterLookup.js';
import type { EditorialPublishInput } from './editorialDraft.schema.js';
import type { projectEditorial } from './editorialProjection.js';

export async function publicationCharacters(tx: Prisma.TransactionClient, { book, characters }: ReturnType<typeof projectEditorial>) {
  const taken = new Set(characters.map(c => c.characterId));
  const pending = characters.flatMap((hero, index) => hero.characterId ? [] : [{ hero, position: index + 1 }]);
  const ids = await exactCharacterIds(tx, pending.map(({ hero }) => hero.name));
  if (!ids.length) return [];
  const people = await tx.character.findMany({
    where: { id: { in: ids } }, orderBy: { id: 'asc' },
    select: {
      id: true, name: true, aliases: true, universeSlug: true,
      books: { where: { book: { mergedIntoId: null } }, orderBy: { bookId: 'asc' }, select: {
        book: { select: { title: true, author: true, authorId: true, seriesId: true, series: { select: { name: true } } } },
      } },
    },
  });

  const groups: PublicationCharacterMatch[] = [];
  const occurrences = new Map<number, number>();
  for (const { hero, position } of pending) {
    const group: PublicationCharacterMatch = {
      key: hero.key, position, name: hero.name, summary: hero.summary, universeSlug: hero.universeSlug,
      automaticId: null, candidates: [],
    };
    for (const person of people) {
      if (taken.has(person.id)) continue;
      const match = characterMatch(hero.name, person);
      if (!match) continue;
      const books = person.books.map(link => link.book);
      const { compatible, otherAuthor, otherSeries } = characterContext(book, books, hero.universeSlug, person.universeSlug);
      group.candidates.push({ id: person.id, name: person.name, universeSlug: person.universeSlug, match, otherAuthor, otherSeries,
        bookCount: books.length, books: books.slice(0, 3).map(b => ({ title: b.title, author: b.author, series: b.series?.name ?? null })) });
      occurrences.set(person.id, (occurrences.get(person.id) ?? 0) + 1);
      // null появляется после команды «Отвязать» — не отменяем её автоматически.
      if (hero.characterId !== null && match === 'name' && compatible) group.automaticId = person.id;
    }
    if (group.candidates.length) groups.push(group);
  }
  // Два ключа одной книги не могут одновременно указывать на одну запись каталога.
  for (const group of groups) {
    if (group.candidates.length !== 1 || (group.automaticId && occurrences.get(group.automaticId) !== 1)) group.automaticId = null;
  }
  return groups;
}

export function characterChoices(groups: PublicationCharacterMatch[], answers: NonNullable<EditorialPublishInput['confirmation']>['characters'] = []) {
  const choices = new Map(answers.map(a => [a.key, a.characterId]));
  if (choices.size !== answers.length || answers.some(a => !groups.some(group => group.key === a.key))) return null;
  const used = new Set<number>();
  for (const group of groups) {
    const id = choices.get(group.key);
    if (id === null) continue;
    const selected = id ?? group.automaticId;
    if (!selected || used.has(selected) || !group.candidates.some(c => c.id === selected)) return null;
    used.add(selected);
    choices.set(group.key, selected);
  }
  return choices;
}

export function characterName(value: string) {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Сравниваем целые имена. Явный псевдоним даёт только вариант для ручного выбора. */
export function characterMatch(query: string, person: { name: string; aliases: readonly string[] }) {
  const name = characterName(query);
  if (!name) return null;
  if (characterName(person.name) === name) return 'name';
  return person.aliases.some(alias => characterName(alias) === name) ? 'alias' : null;
}

export interface CharacterBookContext {
  author: string | null;
  authorId: number | null;
  seriesId: number | null;
}

export function characterSeriesContext(seriesId: number | null, books: CharacterBookContext[]) {
  const inSeries = books.filter(b => b.seriesId === seriesId);
  return {
    inSeries,
    comparable: inSeries.length ? inSeries : books,
    otherSeries: !inSeries.length && books.some(b => b.seriesId !== null),
  };
}

export function characterContext(book: CharacterBookContext, books: CharacterBookContext[],
  universe: string | null, existing: string | null) {
  const sameAuthor = (b: CharacterBookContext) => book.authorId && b.authorId ? book.authorId === b.authorId
    : !!book.author && !!b.author && characterName(book.author) === characterName(b.author);
  const { inSeries, comparable, otherSeries } = characterSeriesContext(book.seriesId, books);
  const hasSeries = book.seriesId != null;
  const sameWorld = universe?.trim() && existing?.trim()
    ? universe.trim().toLowerCase() === existing.trim().toLowerCase() : hasSeries;
  const hasSameAuthor = comparable.some(sameAuthor);
  return {
    // У томов одного цикла могут быть разные авторы. Два пустых ID не образуют цикл.
    compatible: sameWorld && inSeries.length > 0 && (hasSeries || hasSameAuthor),
    otherAuthor: !hasSameAuthor && !!(book.authorId || book.author) && comparable.some(b => b.authorId || b.author),
    otherSeries,
  };
}

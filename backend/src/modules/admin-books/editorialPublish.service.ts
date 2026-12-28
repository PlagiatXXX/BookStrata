import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { slugify } from '../../lib/slug.js';
import { ConflictError, NotFoundError, ValidationError } from '../../lib/errors.js';
import type { PublicationCandidate, PublicationResult, PublicationPreview } from '../../shared/editorial/publication.js';
import { equal } from '../../shared/editorial/review.js';
import { checkEditorialPublication, publicationIntegrityErrors } from '../books/bookPublish.service.js';
import { mergeGroupTx, normalizeTitle, type DedupeBook } from '../books/bookDedupe.service.js';
import { generateUniqueCharacterSlug } from '../characters/characters.service.js';
import { catalogView, editorialTransaction, prepareWrite, recordEditorialPublication } from './editorialDraft.service.js';
import { editorialPayloadSchema, editorialTextLimit, type EditorialPayload, type EditorialPublishInput } from './editorialDraft.schema.js';
import { projectEditorial, projectRatings } from './editorialProjection.js';
import { characterChoices, publicationCharacters } from './editorialCharacters.js';
import { summarizeExternalRatings } from '../books/externalRating.js';

type Tx = Prisma.TransactionClient;
type Projection = ReturnType<typeof projectEditorial>;
type Invalid = { status: 'invalid'; errors: string[] };
const include = { editorialDraft: true, editorialPublications: { take: 1, orderBy: { version: 'desc' }, select: { version: true } },
  editionMatch: true } as const;
type Row = Prisma.BookGetPayload<{ include: typeof include }>;

function candidate(row: Row, data: EditorialPayload | null, canSeparate: boolean, original?: EditorialPayload): PublicationCandidate {
  const { id, title, author, publishedYear, coverImageUrl, status, slug, editorialDraft } = row;
  const draft = data && editorialDraft ? editorialPayloadSchema.parse(editorialDraft.payload) : undefined;
  const conflicts = data ? (['book', 'guide', 'dna', 'contextChain', 'insights', 'characters', 'cover', 'sources', 'reviews'] as const)
    .filter(key => [draft, original].some(other => other && !equal(other[key], data[key]))) : [];
  return { id, title: draft?.book.title || title, author: draft?.book.authors?.join(', ') ?? author,
    publishedYear: draft?.book.firstYear ?? publishedYear, coverImageUrl: draft?.cover.coverImageUrl || coverImageUrl,
    status, slug, hasDraft: !!editorialDraft, conflicts, canSeparate,
    ...(data && { rating: summarizeExternalRatings(projectRatings(data, row.externalRatings)) }) };
}

function publicationPreview({ book, characters }: Projection, payload: EditorialPayload,
  { publicChain, notices }: ReturnType<typeof checkEditorialPublication>): PublicationPreview {
  const insights = book.bookInsights;
  const quotes = publicChain.filter(item => item.quoteKind).length;
  return {
    notices, guide: !!book.readingGuide, dna: !!book.readingProfile,
    facts: publicChain.length - quotes, quotes,
    excludedFacts: (payload.contextChain ?? []).filter(item => !publicChain.includes(item)).map(item => item.title || 'Без названия'),
    insights: [insights?.terms, insights?.frameworks, insights?.practices, insights?.questions, insights?.evidence?.claims]
      .filter(items => items?.length).length + (insights?.evidence?.summary && !insights.evidence.claims.length ? 1 : 0),
    characters: characters.length, relations: characters.reduce((sum, c) => sum + c.relations.length, 0),
  };
}

function comparisonState(row: Row) {
  return { ...row, likesCount: undefined, updatedAt: undefined, isTrending: undefined, rating: undefined };
}

function sameExternal(a: Row, b: Row) {
  const x = a.externalId ? a : a.editionMatch, y = b.externalId ? b : b.editionMatch;
  return !!x?.externalId && x.externalId === y?.externalId && x.source === y.source;
}

async function candidates(tx: Tx, row: Row, book: Projection['book']) {
  const identity = row.externalId ? row : row.editionMatch;
  const titles = await tx.$queryRaw<{ id: number }[]>`SELECT book_id AS id FROM book_editorial_drafts
    WHERE book_id <> ${row.id} AND (
      replace(lower(regexp_replace(trim(payload->'book'->>'title'), '[[:space:]]+', ' ', 'g')), 'ё', 'е') = ${normalizeTitle(book.title)}
      OR payload->'book'->'edition'->>'isbn' = ${book.isbn})`;
  const draftIds = new Set(titles.map(d => d.id));
  const or: Prisma.BookWhereInput[] = [{ title: { equals: book.title, mode: 'insensitive' } }, { slug: book.slug }];
  if (draftIds.size) or.push({ id: { in: [...draftIds] } });
  if (book.authorId) or.push({ authorId: book.authorId });
  if (book.author) or.push({ author: { equals: book.author, mode: 'insensitive' } });
  if (book.isbn) or.push({ isbn: book.isbn });
  if (identity?.source && identity.externalId) {
    const key = { source: identity.source, externalId: identity.externalId };
    or.push(key, { editionMatch: key });
  }
  const matches = await tx.book.findMany({ where: { id: { not: row.id }, mergedIntoId: null, OR: or }, include, orderBy: { id: 'asc' } });
  const sameWork = (title: string, author: string | null, authorId: number | null) =>
    normalizeTitle(title) === normalizeTitle(book.title) &&
    (book.authorId && authorId === book.authorId || normalizeTitle(author ?? '') === normalizeTitle(book.author ?? ''));
  return matches.filter(b => {
    if (sameExternal(row, b) || (book.isbn && book.isbn === b.isbn) || sameWork(b.title, b.author, b.authorId)) return true;
    if (!b.editorialDraft || !draftIds.has(b.id)) return false;
    const draft = editorialPayloadSchema.parse(b.editorialDraft.payload).book;
    return (book.isbn && draft.edition?.isbn === book.isbn) || sameWork(draft.title ?? '', draft.authors?.join(', ') ?? null,
      draft.authorIds?.[0] ?? draft.authorId ?? null);
  });
}

// Сопоставляем направления по ключам из ответа. Глобальное имя и псевдонимы
// уже существующего персонажа не должны менять другие книги.
async function replaceCharacters(tx: Tx, id: number, characters: Projection['characters']) {
  await tx.bookCharacter.deleteMany({ where: { bookId: id } });
  const rows = new Map<string, number>();
  const ids: number[] = [];
  for (const [sortOrder, c] of characters.entries()) {
    const person = c.characterId ? await tx.character.findUniqueOrThrow({ where: { id: c.characterId } })
      : await tx.character.create({ data: { name: c.name, aliases: c.aliases, universeSlug: c.universeSlug,
        slug: await generateUniqueCharacterSlug(tx, c.name), traits: c.traits } });
    const row = await tx.bookCharacter.create({ data: { bookId: id, characterId: person.id, displayName: c.name,
      publicAliases: c.aliases, role: c.role, summary: c.summary, quote: c.quote, traits: c.traits, sortOrder } });
    rows.set(c.key, row.id);
    ids.push(person.id);
  }
  const links = characters.flatMap(c => c.relations.map(r => ({ fromId: rows.get(c.key)!, toId: rows.get(r.to)!, label: r.label })));
  if (links.length) await tx.bookCharacterRelation.createMany({ data: links, skipDuplicates: true });
  return ids;
}

function dedupeRow(row: Row): DedupeBook {
  // При выбранной основной книге автоматический выбор по статистике отключён.
  return { ...row, placementsCount: 0, ratingsCount: 0, statusesCount: 0, collectionBooksCount: 0,
    celebrityBooksCount: 0, commentsCount: 0, likesCount: row.likesCount };
}

async function mergeRecords(tx: Tx, main: Row, others: Row[]) {
  if (!others.length) return [];
  const result = await mergeGroupTx(tx, { key: `editorial:${main.id}`, books: [main, ...others].map(dedupeRow) },
    { forceCanonId: main.id, allowDifferentEditions: true });
  for (const other of others) {
    const where = { bookId: other.id }, data = { bookId: main.id };
    await tx.bookComment.updateMany({ where, data });
    const likes = await tx.bookLike.findMany({ where });
    if (likes.length) {
      await tx.bookLike.createMany({ data: likes.map(({ userId, createdAt }) => ({ ...data, userId, createdAt })), skipDuplicates: true });
      await tx.bookLike.deleteMany({ where });
    }
    const votes = await tx.bookReadingVote.findMany({ where });
    if (votes.length) {
      await tx.bookReadingVote.createMany({ data: votes.map(({ id: _id, ...vote }) => ({ ...vote, ...data })), skipDuplicates: true });
      await tx.bookReadingVote.deleteMany({ where });
    }
  }
  return result.affectedTierListIds;
}

// При объединении переносим отчёт для того же произведения на ID основной записи.
// Сами значения снимка и решения редактора остаются прежними.
function forCanonicalBook(data: EditorialPayload, bookId: number) {
  const id = String(bookId);
  return editorialPayloadSchema.parse({ ...data, reviews: data.reviews?.map(({ snapshot, report, decisions }) => ({
    snapshot: { ...snapshot as object, id, card: snapshot.card.map(doc => ({ ...doc, id })) }, decisions,
    report: report && { ...report as object, id },
  })) });
}

async function publishTx(tx: Tx, id: number, editor: number, input: EditorialPublishInput): Promise<PublicationResult | Invalid> {
  const { confirmation } = input;
  await prepareWrite(tx, id, input);
  const row = await tx.book.findUnique({ where: { id }, include });
  if (!row) throw new NotFoundError('Книга не найдена');
  const payload = structuredClone(input.payload);
  if (!row.publishedAt && row.slug?.startsWith('draft-') && row.slug === payload.book.slug && !payload.locks?.includes('book.slug')) {
    const base = slugify([payload.book.title, ...payload.book.authors ?? []].filter(Boolean).join('-'));
    if (base) {
      const occupied = async (slug: string) => await tx.book.findUnique({ where: { slug }, select: { id: true } })
        || await tx.bookSlugHistory.findUnique({ where: { oldSlug: slug } });
      payload.book.slug = await occupied(base) ? `${base}-${id}` : base;
    }
  }
  const check = checkEditorialPublication(id, payload);
  const { errors, warnings, needsConfirmation } = check;
  if (errors.length) return { status: 'invalid', errors };
  const projected = projectEditorial(payload, row);
  const series = projected.book.seriesId ? await tx.series.findUnique({ where: { id: projected.book.seriesId },
    select: { name: true, slug: true, author: { select: { id: true, name: true } } } }) : null;
  if (projected.book.seriesId && !series) return { status: 'invalid', errors: ['Выбранный цикл удалён. Проверьте привязку в паспорте.'] };
  const matches = await candidates(tx, row, projected.book);
  const requestedSlug = projected.book.slug;
  const direct = await tx.book.findUnique({ where: { slug: requestedSlug }, select: { id: true } });
  const previous = await tx.bookSlugHistory.findUnique({ where: { oldSlug: requestedSlug } });
  const slugOwners = [...new Set([direct?.id, previous?.bookId].filter((owner): owner is number => owner != null && owner !== id))];
  // При объединении адрес может перейти от дубля или сохраниться за уже опубликованной записью.
  const canKeepPublishedSlug = row.status !== 'published' && matches.some(m => m.status === 'published' && !!m.slug);
  if (!canKeepPublishedSlug && slugOwners.some(owner => !matches.some(m => m.id === owner))) {
    return { status: 'invalid', errors: ['Адрес книги уже занят. Укажите другой slug.'] };
  }
  const originals = new Map<number, EditorialPayload>();
  for (const match of matches) {
    if (!match.editorialPublications.length && match.status === 'published') {
      originals.set(match.id, (await catalogView(match.id, tx)).payload);
    }
  }
  const duplicates = matches.map(m => candidate(m, payload, !sameExternal(row, m) && m.slug !== projected.book.slug, originals.get(m.id)));
  const characterMatches = await publicationCharacters(tx, projected);
  const choices = characterChoices(characterMatches, confirmation?.characters);
  const token = createHash('sha256').update(JSON.stringify([editor, input.expectedVersion, payload,
    comparisonState(row), matches.map(comparisonState), [...originals], series, slugOwners, characterMatches])).digest('hex');
  const accepted = choices && confirmation?.token === token && confirmation.duplicates.length === duplicates.length &&
    duplicates.every(d => confirmation.duplicates.some(item => item.id === d.id && (item.action === 'merge' || d.canSeparate)));
  if (input.preview || (!accepted && (needsConfirmation || matches.length || characterMatches.length || confirmation))) {
    const current = { ...candidate(row, null, false), title: projected.book.title, author: projected.book.author,
      coverImageUrl: projected.book.coverImageUrl, publishedYear: projected.book.publishedYear, slug: projected.book.slug,
      rating: summarizeExternalRatings(projected.book.externalRatings) };
    return { status: 'review', warnings, current, duplicates, token, preview: { ...publicationPreview(projected, payload, check), series, slugOwners, characterMatches } };
  }
  for (const hero of payload.characters ?? []) {
    const selected = choices?.get(hero.key!);
    if (selected) hero.characterId = selected;
  }
  const merging = matches.filter(m => confirmation?.duplicates.some(d => d.id === m.id && d.action === 'merge'));
  const main = row.status === 'published' ? row : merging.find(m => m.status === 'published') ?? row;
  const others = [row, ...merging].filter(m => m.id !== main.id);
  const data = id === main.id ? payload : forCanonicalBook(payload, main.id);
  if (id !== main.id && main.slug) data.book.slug = main.slug;
  const finalErrors = publicationIntegrityErrors(data);
  if (finalErrors.length) return { status: 'invalid', errors: finalErrors };
  const version = main.id === id ? input.expectedVersion : main.editorialDraft?.version ?? main.editorialPublications[0]?.version ?? (await catalogView(main.id, tx)).version;
  const { book, authors, characters } = projectEditorial(data, { ...main,
    searchTitles: [...main.searchTitles, ...others.flatMap(o => [o.title, ...o.searchTitles])] });
  const owner = await tx.book.findUnique({ where: { slug: book.slug }, select: { id: true } });
  const history = await tx.bookSlugHistory.findUnique({ where: { oldSlug: book.slug } });
  if ([owner?.id, history?.bookId].some(value => value && value !== main.id && !others.some(o => o.id === value))) {
    return { status: 'invalid', errors: ['Адрес книги уже занят. Укажите другой slug.'] };
  }
  if (confirmation) {
    // Исходные замечания уже есть в снимке. Длинный журнал не должен мешать его повторному открытию.
    const { duplicates } = confirmation;
    let comment = JSON.stringify({ warnings, duplicates, sourceId: id });
    if (comment.length > editorialTextLimit) {
      const summary = { sourceId: id, warningCount: warnings.length, duplicateCount: duplicates.length };
      comment = JSON.stringify({ ...summary, duplicates });
      if (comment.length > editorialTextLimit) comment = JSON.stringify(summary);
    }
    data.decisions = [...(data.decisions ?? []), { path: 'publication', action: 'confirmed', comment }];
  }
  const replaced = main.id !== id ? { draft: main.editorialDraft, catalog: originals.get(main.id) } : undefined;
  const publication = await recordEditorialPublication(tx, main.id, editor, { payload: data, expectedVersion: version }, replaced);
  const affectedTierListIds = await mergeRecords(tx, main, others);
  if (main.slug && main.slug !== book.slug && main.publishedAt) {
    await tx.bookSlugHistory.upsert({ where: { oldSlug: main.slug }, create: { oldSlug: main.slug, bookId: main.id }, update: { bookId: main.id } });
  }
  await tx.bookSlugHistory.deleteMany({ where: { bookId: main.id, oldSlug: book.slug } });
  await tx.book.update({ where: { id: main.id }, data: { ...book, readingGuide: book.readingGuide ?? Prisma.DbNull,
    readingProfile: book.readingProfile ?? Prisma.DbNull, bookInsights: book.bookInsights ?? Prisma.DbNull,
    status: 'published', publishedAt: main.publishedAt ?? publication.publishedAt, userId: null,
    ...(others.length && { likesCount: await tx.bookLike.count({ where: { bookId: main.id } }) }),
  } });
  await tx.bookAuthor.deleteMany({ where: { bookId: main.id } });
  if (authors.length) await tx.bookAuthor.createMany({ data: authors.map(a => ({ ...a, bookId: main.id })) });
  const ids = await replaceCharacters(tx, main.id, characters);
  if (data.characters?.some(c => !c.characterId)) {
    data.characters.forEach((c, index) => { c.characterId = ids[index]; });
    await tx.bookEditorialPublication.update({ where: { bookId_version: { bookId: main.id, version: publication.version } }, data: { snapshot: data } });
  }
  return { status: 'published', bookId: main.id, slug: book.slug, version: publication.version, warnings, affectedTierListIds };
}

export async function publishEditorial(id: number, editor: number, input: EditorialPublishInput): Promise<PublicationResult | Invalid> {
  const errors = publicationIntegrityErrors(input.payload);
  if (errors.length) return { status: 'invalid', errors };
  try {
    return await editorialTransaction(id, tx => publishTx(tx, id, editor, input));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') throw new ValidationError('Конфликт уникальности. Проверьте адрес книги, издание и дубли.');
      if (['P2003', 'P2025'].includes(error.code)) throw new ConflictError('Привязка к каталогу изменилась. Сверьте выбранные записи.');
    }
    throw error;
  }
}

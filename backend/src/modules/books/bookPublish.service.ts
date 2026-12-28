// backend/src/modules/books/bookPublish.service.ts
import { prisma } from "../../lib/prisma.js";
import type { Prisma } from "@prisma/client";
import type { EditorialPayload } from '../admin-books/editorialDraft.schema.js';
import type { PublicationNotice } from '../../shared/editorial/publication.js';
import { reviewOverview } from '../../shared/editorial/overview.js';
import { factLimitErrors } from '../../shared/editorial/factLimits.js';
import { buildReviewSnapshot } from '../../shared/editorial/reviewSnapshot.js';
import { validateInput } from '../../shared/editorial/validate.js';
import { dnaCount } from '../../shared/editorial/progress.js';
import { explainError } from '../../shared/editorial/fields.js';
import { sourcePolicyIssue } from '../../lib/sourcePolicy.js';
import { canWriteLegacyBook } from './legacyWrite.js';
import { ConflictError } from '../../lib/errors.js';

/** Повторная проверка формы на сервере. Ручные отметки готовности не являются разрешением. */
export function checkEditorialPublication(id: number, data: EditorialPayload) {
  const { book, cover, sources, characters = [] } = data;
  const errors: string[] = [], warnings: string[] = [], attention: string[] = [];
  // Плоский журнал сохраняется для аудита. В интерфейс отдельно от истории идут только текущие вопросы.
  const notices: PublicationNotice[] = [];
  function notice(message: string, path?: string) {
    notices.push({ message, ...(path && { path }) });
    attention.push(path ? `${path}: ${message}` : message);
  }
  let publicChain: NonNullable<EditorialPayload['contextChain']> = [];
  if (!book.title?.trim() || book.title.trim() === 'Новая книга') errors.push('Заполните название');
  if (!book.anonymous && !book.authors?.some(a => a.trim())) errors.push('Укажите автора или отметьте анонимное произведение');
  if (book.anonymous && book.authors?.some(a => a.trim())) errors.push('У анонимной книги не должно быть авторов');
  if (!book.genre?.trim()) errors.push('Укажите жанр');
  if (!book.description?.trim()) errors.push('Заполните описание');
  if (!cover.coverImageUrl?.trim() || cover.coverImageUrl === '/images/books/default-cover.jpg') errors.push('Добавьте обложку');
  if (!book.slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(book.slug)) errors.push('Укажите адрес книги (slug)');
  if (book.unofficialTitle && !book.originalTitle?.trim()) errors.push('Для неофициального перевода укажите оригинальное название');
  if (!sources?.some(s => (s.step ?? 'passport') === 'passport' && s.status === 'read' && s.id && s.url &&
    s.fields?.some(path => /^(book\.)?(title|authors|originalTitle|description|genre|firstYear|edition)(\b|\[)/.test(path)))) {
    errors.push('Нужен прочитанный источник основных сведений с указанием проверенных полей');
  }
  const linked = characters.flatMap(c => c.characterId ? [c.characterId] : []);
  const authors = book.authorIds?.filter(Boolean) ?? [];
  if (new Set(linked).size !== linked.length) errors.push('Персонаж каталога выбран несколько раз');
  if (new Set(authors).size !== authors.length) errors.push('Автор каталога выбран несколько раз');
  const hidden = new Set(characters.flatMap(c => c.privateAliases ?? []).map(a => a.trim().toLowerCase()));
  if (characters.some(c => c.name && hidden.has(c.name.trim().toLowerCase()))) errors.push('Служебное имя указано как публичное');
  const publicSources = [...(data.contextChain ?? []), ...(data.insights?.evidence?.claims ?? [])];
  for (const item of publicSources) {
    for (const source of item.sources ?? []) {
      const issue = source.url && sourcePolicyIssue(source.url);
      if (issue) errors.push(issue);
    }
  }
  const snapshot = buildReviewSnapshot(id, data, [], 'publish');
  const invalid = validateInput(7, snapshot);
  for (const issue of invalid.slice(0, 10)) errors.push(`${issue.path}: ${explainError(issue.message)}`);
  if (!data.reviews?.some(r => r.report && !r.snapshot.focus.length && r.snapshot.id === String(id))) {
    errors.push('Нужна полная независимая проверка №7');
  } else if (!invalid.length) {
    const report = reviewOverview(data, id);
    if (!report.hasFull || report.changes.full) errors.push('Для этого произведения и автора нужна новая полная независимая проверка №7');
    // Подтверждение предупреждений разрешает выпустить книгу, но не неподтверждённые факты.
    publicChain = (data.contextChain ?? []).filter((item, i) => item.quoteKind || report.facts.some(f => f.index === i && f.verified));
    errors.push(...factLimitErrors(publicChain));
    const pending = report.facts.filter(f => !f.verified);
    if (pending.length) attention.push(`Без подтверждения №7 не будут опубликованы: ${pending.map(f => `«${f.item.title}»`).join(', ')}. Они останутся в редакторе.`);
    const changed = report.changes.paths.filter(path => !pending.some(f => f.path === path));
    if (changed.length) attention.push(`После проверки изменились: ${changed.join(', ')}`);
    for (const item of report.issues) {
      if (pending.some(f => f.issues.includes(item))) continue;
      if (item.decision && item.decision.action !== 'deferred' && (item.decision.action !== 'rejected' || item.decision.comment?.trim())) continue;
      if (item.status !== 'suggestion') notice(item.problem, item.path);
    }
    attention.push(...report.alerts);
  }
  if (!book.firstYear) warnings.push('Не указан год первой публикации');
  if (!book.tags?.some(t => t.trim())) warnings.push('Нет тегов');
  if (!book.edition?.pages) warnings.push('Не указан объём издания');
  if (!book.edition?.publisher) warnings.push('Не указано издательство');
  if (!book.edition?.age) warnings.push('Нет подтверждённой маркировки');
  if (book.originalTitle && book.originalTitle !== book.title && !book.edition?.translators?.length) warnings.push('Проверьте переводчика');
  if (book.series && !book.series.id) warnings.push('Цикл не привязан к каталогу');
  if (!data.guide?.short_hook) warnings.push('Нет полного гида по чтению');
  if (dnaCount(data) < 6) warnings.push('ДНК заполнен частично. Прогноз BookMatch недоступен');
  const restrictions = book.service?.restrictionsRU;
  if (restrictions?.status === 'possible' || restrictions?.status === 'confirmed') notice(`Возможны правовые ограничения: ${restrictions.note}`);
  if (restrictions?.status === 'unverified') notices.push({ message: 'Правовые ограничения не проверены' });
  for (const omission of data.omissions ?? []) if (omission.reason === 'conflicting_data') {
    attention.push(`Противоречивые данные: ${omission.path}`);
    notices.push({ message: 'Противоречивые данные', path: omission.path });
  }
  for (const messages of Object.values(data.alerts ?? {})) attention.push(...messages ?? []);
  notices.push(...warnings.map(message => ({ message })));
  return { errors, notices, warnings: [...new Set([...attention, ...warnings])], needsConfirmation: attention.length > 0, publicChain };
}

/** Поля, обязательные для перехода книги в published */
export const PUBLISH_REQUIRED_FIELDS = [
  "title",
  "author",
  "genre",
  "tags",
  "description",
  "coverImageUrl",
  "publishedYear",
] as const;

export type PublishRequiredField = (typeof PUBLISH_REQUIRED_FIELDS)[number];

/** Ошибка: книга неполная для публикации (список недостающих полей в details) */
export class IncompleteBookError extends Error {
  constructor(public missingFields: PublishRequiredField[]) {
    super(`Книга неполная для публикации: ${missingFields.join(", ")}`);
    this.name = "IncompleteBookError";
  }
}

/**
 * Процедурный инвариант публикации: status = published присваивается ТОЛЬКО через эту команду.
 * Внутри транзакции проверяет полноту обязательных полей, проставляет status и publishedAt.
 * publishedAt — дата ПЕРВОГО перехода в published, не перезаписывается при повторной публикации.
 */
export async function publishBookTx(tx: Prisma.TransactionClient, bookId: number) {
  const book = await tx.book.findUnique({ where: { id: bookId } });
  if (!book) {
    throw new Error("book_not_found");
  }

  const missing = PUBLISH_REQUIRED_FIELDS.filter((field) => {
    const value = book[field];
    if (Array.isArray(value)) return value.length === 0;
    return !value;
  });
  if (missing.length > 0) {
    throw new IncompleteBookError(missing as PublishRequiredField[]);
  }

  return tx.book.update({
    where: { id: bookId },
    data: {
      status: "published",
      publishedAt: book.publishedAt ?? new Date(),
    },
  });
}

export async function publishBook(bookId: number) {
  return prisma.$transaction((tx) => publishBookTx(tx, bookId));
}

/**
 * Возврат в черновик: publishedAt сохраняется (это дата первого перехода в published,
 * она же вернётся при повторной публикации).
 */
export async function unpublishBook(bookId: number, editorialEnabled: boolean) {
  return prisma.$transaction(async (tx) => {
    if (!editorialEnabled && !await canWriteLegacyBook(tx, bookId)) {
      throw new ConflictError('Нельзя снять книгу с публикации, пока редактор отключён.');
    }
    const book = await tx.book.findUnique({ where: { id: bookId } });
    if (!book) {
      throw new Error("book_not_found");
    }
    return tx.book.update({
      where: { id: bookId },
      data: { status: "draft" },
    });
  });
}

// backend/src/modules/books/bookPublish.service.ts
import { prisma } from "../../lib/prisma.js";
import { CharacterRole, type Prisma } from "@prisma/client";
import type { EditorialPayload } from '../admin-books/editorialDraft.schema.js';
import { publicationFacts, type PublicationNotice } from '../../shared/editorial/publication.js';
import { reviewOverview } from '../../shared/editorial/overview.js';
import { factLimitErrors } from '../../shared/editorial/factLimits.js';
import { privateNameConflicts } from '../../shared/editorial/characterRules.js';
import { characterErrors } from '../../shared/editorial/groups.js';
import { buildReviewSnapshot } from '../../shared/editorial/reviewSnapshot.js';
import { validateInput } from '../../shared/editorial/validate.js';
import { axisKeys, dnaCount } from '../../shared/editorial/progress.js';
import { sourcePolicyIssue } from '../../lib/sourcePolicy.js';
import { canWriteLegacyBook } from './legacyWrite.js';
import { ConflictError } from '../../lib/errors.js';

/** Условия безопасной записи не зависят от наличия или валидности отчёта №7. */
export function publicationIntegrityErrors({ book, characters = [], dna }: EditorialPayload) {
  const errors: string[] = [];
  if (!book.slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(book.slug)) errors.push('Укажите адрес книги (slug)');
  const linked = characters.flatMap(c => c.characterId ? [c.characterId] : []);
  const authors = (book.authors ?? []).map((_, i) => book.authorIds?.[i] ?? (i === 0 ? book.authorId : null)).filter(Boolean);
  if (new Set(linked).size !== linked.length) errors.push('Персонаж каталога выбран несколько раз');
  if (!book.anonymous && new Set(authors).size !== authors.length) errors.push('Автор каталога выбран несколько раз');
  for (const issue of [...characterErrors(characters), ...privateNameConflicts(characters)]) errors.push(`${issue.path}: ${issue.message}`);
  for (const [i, hero] of characters.entries()) {
    if (!hero.name?.trim()) errors.push(`Персонаж №${i + 1}: укажите имя для записи в каталог`);
    if (hero.role && hero.role !== 'main' && !Object.hasOwn(CharacterRole, hero.role)) errors.push(`Персонаж №${i + 1}: неизвестная роль`);
    if (hero.relations?.some(link => !link.label?.trim())) errors.push(`Персонаж №${i + 1}: укажите название связи`);
  }
  if (dna && (axisKeys.some(key => {
    const value = dna[key]?.value;
    return value != null && (value < 0 || value > 100);
  }) || (dna.genreConfidence != null && (dna.genreConfidence < 0 || dna.genreConfidence > 1)))) {
    errors.push('ДНК: оценки должны быть от 0 до 100, уверенность в жанре — от 0 до 1');
  }
  return errors;
}

/** Рекомендации отображаются перед подтверждением и сохраняются в журнале. */
export function checkEditorialPublication(id: number, data: EditorialPayload) {
  const { book, cover, sources } = data;
  const errors = publicationIntegrityErrors(data);
  const warnings: string[] = [], attention: string[] = [];
  // Плоский журнал сохраняется для аудита. В интерфейс отдельно от истории идут только текущие вопросы.
  const notices: PublicationNotice[] = [];
  function notice(message: string, path?: string) {
    notices.push({ message, ...(path && { path }) });
    attention.push(path ? `${path}: ${message}` : message);
  }
  const publicChain = publicationFacts(data);
  if (!book.title?.trim() || book.title.trim() === 'Новая книга') notice('На странице будет временное название «Новая книга»');
  if (!book.anonymous && !book.authors?.some(a => a.trim())) notice('Автор не указан');
  if (book.anonymous && book.authors?.some(a => a.trim())) notice('Книга отмечена как анонимная. Указанные авторы не будут показаны');
  if (!book.genre?.trim()) notice('Жанр не указан');
  if (!book.description?.trim()) notice('Нет описания');
  if (!cover.coverImageUrl?.trim() || cover.coverImageUrl === '/images/books/default-cover.jpg') notice('Будет использована стандартная обложка');
  if (book.unofficialTitle && !book.originalTitle?.trim()) notice('Для неофициального перевода не указано оригинальное название');
  if (!sources?.some(s => (s.step ?? 'passport') === 'passport' && s.status === 'read' && s.id && s.url &&
    s.fields?.some(path => /^(book\.)?(title|authors|originalTitle|description|genre|firstYear|edition)(\b|\[)/.test(path)))) {
    notice('Не отмечен изученный источник основных сведений с указанием проверенных полей');
  }
  const publicSources = [...publicChain, ...(data.insights?.evidence?.claims ?? [])];
  for (const item of publicSources) {
    for (const source of item.sources ?? []) {
      const issue = source.url && sourcePolicyIssue(source.url);
      if (issue && !attention.includes(issue)) notice(issue);
    }
  }
  for (const message of factLimitErrors(publicChain)) notice(message);
  const report = reviewOverview(data, id);
  if (!report.hasFull) notice('Полная независимая проверка №7 не проводилась');
  else if (report.changes.full) notice('После проверки №7 изменились сведения о произведении или авторе');
  if (validateInput(7, buildReviewSnapshot(id, data, [], 'publish')).length) {
    notice('Не все поля соответствуют формату запроса №7. Для публикации повторная проверка не требуется.');
  }
  const pending = report.facts.filter(f => !f.verified && publicChain.includes(f.item));
  if (pending.length) notice(`Будут опубликованы без подтверждения №7: ${pending.map(f => `«${f.item.title || `Факт ${f.index + 1}`}»`).join(', ')}`);
  const changed = report.changes.paths.filter(path => !pending.some(f => f.path === path));
  if (changed.length) attention.push(`После проверки изменились: ${changed.join(', ')}`);
  for (const item of report.issues) {
    if (item.decision && item.decision.action !== 'deferred' && (item.decision.action !== 'rejected' || item.decision.comment?.trim())) continue;
    if (item.status !== 'suggestion') notice(item.problem, item.path);
  }
  attention.push(...report.alerts);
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

/** Требования к автоматической публикации без решения редактора. */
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
 * Синхронизация каталога требует полную карточку. В прежней админке решает редактор.
 * publishedAt — дата ПЕРВОГО перехода в published, не перезаписывается при повторной публикации.
 */
export async function publishBookTx(tx: Prisma.TransactionClient, bookId: number, mode: 'automatic' | 'editor' = 'automatic') {
  const book = await tx.book.findUnique({ where: { id: bookId } });
  if (!book) {
    throw new Error("book_not_found");
  }

  if (mode === 'automatic') {
    const missing = PUBLISH_REQUIRED_FIELDS.filter(field => {
      const value = book[field];
      return Array.isArray(value) ? !value.length : !value;
    });
    if (missing.length) throw new IncompleteBookError(missing);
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

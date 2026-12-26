import { createHash } from "node:crypto";
import { type BookEditorialDraft, Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { extractStorageKey } from "../../lib/storage/file-cleanup.js";
import { ConflictError, NotFoundError, ValidationError } from "../../lib/errors.js";
import { getBookAdmin } from "./admin-books.service.js";
import { draftFromCatalog } from "./editorialDraft.catalog.js";
import {
  draftSchemaVersion, editorialPayloadSchema, type EditorialDraftBody, type EditorialPayload,
} from "./editorialDraft.schema.js";

const latest = { orderBy: { version: "desc" }, take: 1 } as const;

export interface EditorialDraftView {
  source: "catalog" | "publication" | "draft";
  bookId: number;
  version: EditorialDraftBody["expectedVersion"];
  basePublicationVersion: number | null;
  updatedAt: Date | null;
  updatedById: number | null;
  payload: EditorialPayload;
}

function checkBook<T extends { mergedIntoId: number | null }>(book: T | null): T {
  if (!book) throw new NotFoundError("Книга не найдена");
  if (book.mergedIntoId != null) throw new ConflictError("Книга уже объединена с другой записью");
  return book;
}

function checkFormat(row: { schemaVersion: number } | undefined) {
  if (row && row.schemaVersion !== draftSchemaVersion) {
    throw new ConflictError("Эта версия редактора не поддерживает сохранённый формат");
  }
}

function draftView(row: BookEditorialDraft, payload: EditorialPayload): EditorialDraftView {
  return {
    source: "draft", bookId: row.bookId, version: row.version, basePublicationVersion: row.basePublicationVersion,
    updatedAt: row.updatedAt, updatedById: row.updatedById, payload,
  };
}

// До первой редакции сравниваем данные формы, включая связи персонажей.
// Поле Book.updatedAt меняется и при операциях, не затрагивающих форму.
export async function catalogView(bookId: number, tx?: Prisma.TransactionClient): Promise<EditorialDraftView> {
  const catalog = checkBook(await getBookAdmin(bookId, tx));
  const payload = draftFromCatalog(catalog);
  const digest = createHash("sha256").update(JSON.stringify([bookId, payload])).digest("hex");
  return {
    source: "catalog", bookId, version: `catalog:${digest}`, basePublicationVersion: null,
    updatedAt: null, updatedById: null, payload,
  };
}

/** Чтение, включая первое открытие, не создаёт черновика. */
export async function getEditorialDraft(bookId: number): Promise<EditorialDraftView> {
  const book = checkBook(await prisma.book.findUnique({
    where: { id: bookId },
    select: { mergedIntoId: true, editorialDraft: true, editorialPublications: latest },
  }));
  const draft = book.editorialDraft;
  const publication = book.editorialPublications[0];
  checkFormat(draft ?? publication);
  if (draft) return draftView(draft, editorialPayloadSchema.parse(draft.payload));
  if (publication) {
    return {
      source: "publication", bookId, version: publication.version, basePublicationVersion: publication.version,
      updatedAt: publication.publishedAt, updatedById: publication.publishedById,
      payload: editorialPayloadSchema.parse(publication.snapshot),
    };
  }
  return catalogView(bookId);
}

// До первого сохранения строки черновика ещё нет. Обе операции сначала
// блокируют одну и ту же книгу, затем читают версии в этой транзакции.
export async function prepareWrite(tx: Prisma.TransactionClient, bookId: number, input: EditorialDraftBody) {
  const { expectedVersion, payload } = input;
  if (payload.reviews?.some(review => review.snapshot.id !== String(bookId))) {
    throw new ValidationError("Снимок проверки относится к другой книге");
  }
  await tx.$queryRaw`SELECT id FROM "Book" WHERE id = ${bookId} FOR UPDATE`;
  const book = checkBook(await tx.book.findUnique({
    where: { id: bookId },
    select: {
      mergedIntoId: true,
      editorialDraft: { select: { version: true, schemaVersion: true, basePublicationVersion: true } },
      editorialPublications: { ...latest, select: { version: true, schemaVersion: true } },
    },
  }));
  const draft = book.editorialDraft;
  const publication = book.editorialPublications[0];
  const basePublicationVersion = publication?.version ?? null;
  const currentVersion = draft?.version ?? basePublicationVersion ?? (await catalogView(bookId, tx)).version;
  if (expectedVersion !== currentVersion || (draft && draft.basePublicationVersion !== basePublicationVersion)) {
    throw new ConflictError("Книга изменилась. Сравните версии перед сохранением", { currentVersion });
  }
  checkFormat(draft ?? publication);
  const { coverImageUrl, ogImageUrl, animatedCoverUrl } = payload.cover;
  const coverKeys = [coverImageUrl, ogImageUrl, animatedCoverUrl].map(extractStorageKey).filter(key => key !== null);
  return { version: typeof currentVersion === "number" ? currentVersion + 1 : 1,
    basePublicationVersion, hasDraft: !!draft, coverKeys };
}

// Первое сохранение и публикация пишут в разные таблицы. FOR UPDATE на Book
// не обновляет снимок уже начатой публикации, поэтому обе операции должны
// участвовать в проверке сериализуемости PostgreSQL.
export async function editorialTransaction<T>(bookId: number, write: (tx: Prisma.TransactionClient) => Promise<T>) {
  try {
    return await prisma.$transaction(write, { isolationLevel: "Serializable", timeout: 30_000 });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError)) throw error;
    // В Prisma 4 конфликт на SELECT FOR UPDATE приходит как ошибка сырого SQL.
    const rawConflict = error.code === "P2010" && (error.meta?.code === "40001" || error.meta?.code === "40P01");
    if (error.code !== "P2034" && !rawConflict) throw error;
    const { version } = await getEditorialDraft(bookId);
    throw new ConflictError("Записи изменились. Сравните версии и повторите действие.", { currentVersion: version });
  }
}

export async function saveEditorialDraft(bookId: number, editorId: number, input: EditorialDraftBody): Promise<EditorialDraftView> {
  return editorialTransaction(bookId, async tx => {
    const { version, basePublicationVersion, coverKeys } = await prepareWrite(tx, bookId, input);
    const data = {
      version, basePublicationVersion, schemaVersion: draftSchemaVersion, updatedById: editorId,
      payload: input.payload, coverKeys,
    };
    const saved = await tx.bookEditorialDraft.upsert({
      where: { bookId }, create: { bookId, ...data }, update: data,
    });
    return draftView(saved, input.payload);
  });
}

/** Только для транзакции публикации после проверок. Записывает принятую форму,
 * включая последние правки, решения и источники. Саму карточку не публикует. */
export async function recordEditorialPublication(
  tx: Prisma.TransactionClient, bookId: number, editorId: number, input: EditorialDraftBody,
  replaced?: { draft: BookEditorialDraft | null; catalog?: EditorialPayload },
) {
  const { version, hasDraft, coverKeys } = await prepareWrite(tx, bookId, input);
  const previousKeys = Object.values(replaced?.catalog?.cover ?? {}).map(extractStorageKey).filter(key => key !== null);
  const publication = await tx.bookEditorialPublication.create({
    data: { bookId, version, schemaVersion: draftSchemaVersion, publishedById: editorId, snapshot: input.payload,
      ...(replaced && { replacedDraft: JSON.parse(JSON.stringify(replaced)) as Prisma.InputJsonObject }),
      coverKeys: [...new Set([...coverKeys, ...(replaced?.draft?.coverKeys ?? []), ...previousKeys])] },
  });
  if (hasDraft) await tx.bookEditorialDraft.delete({ where: { bookId } });
  return publication;
}

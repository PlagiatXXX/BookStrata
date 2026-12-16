import { prisma, getTierListWhereClause } from "./tierList.utils.js";
import { NotFoundError, ValidationError } from "../../lib/errors.js";
import { sanitize } from "../../lib/sanitizer.js";
import {
  createAuthorService,
  type AuthorResult,
} from "../authors/authors.service.js";
import { resolveSharedBook } from "../books/sharedBook.service.js";
import { decide, type Decision } from './saveConflict.js';
import type { BookSource } from '@prisma/client';
import { migrateBookCoversByIds } from "../../lib/external-covers.js";
import { createLogger } from "../../lib/logger.js";

const logger = createLogger("TierListSave", { color: "magenta" });

const authorService = createAuthorService(prisma);

// Лимит отключён до введения подписок Pro

export async function saveAll(
  tierListId: string,
  userId: number,
  payload: {
    tiers?: {
      added?: Array<{
        tempId: string;
        title: string;
        color: string;
        rank: number;
        labelSize?: string;
        labelWeight?: string;
        labelStyle?: string;
        labelColor?: string;
      }>;
      updated?: Array<{
        id: number;
        title: string;
        color: string;
        rank: number;
        labelSize?: string;
        labelWeight?: string;
        labelStyle?: string;
        labelColor?: string;
      }>;
      deletedIds?: number[];
    };
    decisions?: Decision[];
    newBooks?: Array<{
      catalogId?: number;
      source?: BookSource;
      externalId?: string;
      publishedYear?: number;
      tempId: string;
      title: string;
      author?: string | null;
      coverImageUrl: string;
      description?: string | null;
      thoughts?: string | null;
      genre?: string | null;
      tags?: string[];
    }>;
    placements?: Array<{
      bookId: string | number;
      tierId: string | number | null;
      rank: number;
    }>;
    deletedBookIds?: number[];
  },
) {
  const result = await prisma.$transaction(async (tx) => {
    const tierList = await tx.tierList.findUnique({
      where: getTierListWhereClause(tierListId),
      select: { id: true },
    });

    if (!tierList) {
      throw new NotFoundError("Tier list not found");
    }

    const realTierListId = tierList.id;

    const tierReplacements: { tempId: string; realId: string }[] = [];
    const bookReplacements: { tempId: string; realId: string; thoughts?: string; coverImageUrl?: string }[] = [];
    const createdIds = new Map<number, string>();
    let savedCounts: { total: number; ranked: number } | undefined;
    let missingBookIds: number[] = [];

    // --- 1. ОБРАБОТКА ТИРОВ ---
    if (payload.tiers) {
      if (payload.tiers.deletedIds?.length) {
        await tx.tier.deleteMany({
          where: {
            id: { in: payload.tiers.deletedIds },
            tierListId: realTierListId,
          },
        });
      }

      // Оптимизация: Параллельное обновление тиров
      if (payload.tiers.updated?.length) {
        await Promise.all(
          payload.tiers.updated.map((tier) =>
            tx.tier.updateMany({
              where: { id: tier.id, tierListId: realTierListId },
              data: {
                title: tier.title,
                color: tier.color,
                rank: tier.rank,
                ...(tier.labelSize != null && { labelSize: tier.labelSize }),
                ...(tier.labelWeight != null && {
                  labelWeight: tier.labelWeight,
                }),
                ...(tier.labelStyle != null && { labelStyle: tier.labelStyle }),
                ...(tier.labelColor != null && { labelColor: tier.labelColor }),
              },
            }),
          ),
        );
      }

      // Оптимизация: Параллельное создание тиров
      if (payload.tiers.added?.length) {
        const addedResults = await Promise.all(
          payload.tiers.added.map(async (tier) => {
            const created = await tx.tier.create({
              data: {
                tierListId: realTierListId,
                title: tier.title,
                color: tier.color,
                rank: tier.rank,
                labelSize: tier.labelSize ?? "sm",
                labelWeight: tier.labelWeight ?? "black",
                labelStyle: tier.labelStyle ?? "normal",
                labelColor: tier.labelColor,
              },
            });
            return { tempId: tier.tempId, realId: String(created.id) };
          }),
        );
        tierReplacements.push(...addedResults);
      }
    }

    // --- 2. ОБРАБОТКА НОВЫХ КНИГ ---
    const resolvedBooks = new Map<
      string,
      {
        id: number;
        thoughts?: string | null;
        coverImageUrl: string;
      }
    >();
    if (payload.newBooks?.length) {
      const newBooksData = payload.newBooks;
      const catalogIds = new Set(newBooksData.flatMap(b => b.catalogId == null ? [] : [b.catalogId]));
      if (catalogIds.size) {
        const active = await tx.book.findMany({
          where: { id: { in: [...catalogIds] }, status: 'published', mergedIntoId: null }, select: { id: true },
        });
        if (active.length !== catalogIds.size) throw new ValidationError('Книга больше недоступна в каталоге. Выберите её заново.');
      }
      const authorNames = newBooksData
        .filter(b => b.catalogId == null)
        .map((b) => b.author)
        .filter(Boolean) as string[];
      const authorMap =
        authorNames.length > 0
          ? await authorService.findOrCreateMany(authorNames)
          : new Map<string, AuthorResult>();

      // Следующий поиск должен видеть draft, созданный ранее в этой транзакции.
      for (const book of newBooksData) {
        const bookData = {
          ...book,
          authorId: book.author
            ? (authorMap.get(book.author)?.id ?? null)
            : null,
        };
        const { id, created } = book.catalogId != null ? { id: book.catalogId, created: false } : await resolveSharedBook(tx, userId, {
          ...bookData,
          confirmMatch: candidate => decide(payload.decisions, {
            kind: 'identity', left: createdIds.get(candidate.id) ?? String(candidate.id),
            right: book.tempId, title: candidate.title, author: candidate.author, year: candidate.publishedYear,
          }) === 'merge',
        });
        // Последовательности PostgreSQL не откатываются. Для повторов нужен tempId.
        if (created) createdIds.set(id, book.tempId);
        resolvedBooks.set(book.tempId, {
          id,
          thoughts: book.thoughts,
          coverImageUrl: book.coverImageUrl,
        });
        bookReplacements.push({ tempId: book.tempId, realId: String(id) });
      }
    }

    // --- 3. ОБРАБОТКА РАЗМЕЩЕНИЙ (PLACEMENTS) ---
    if (payload.placements?.length) {
      const tierReplacementMap = new Map(
        tierReplacements.map((r) => [r.tempId, r.realId]),
      );

      const requestedIds = new Set<number>();
      for (const { bookId } of payload.placements) {
        if (typeof bookId === "string") {
          if (resolvedBooks.has(bookId)) continue;
          if (!/^\d+$/.test(bookId))
            throw new Error(`Real ID not found for temp book ID: ${bookId}`);
        }
        requestedIds.add(Number(bookId));
      }
      const existingBookIds = [...requestedIds];

      // Проверяем существование книг и фильтруем «призрачные» (удалённые из каталога).
      // Склеенные книги ремапим на канон: в открытом редакторе мог остаться
      // старый bookId, и сохранение не должно падать или терять вхождение.
      const mergedBookMap = new Map<number, number>();
      let validBookIds = new Set<number>();
      if (existingBookIds.length > 0) {
        const existingBooks = await tx.book.findMany({
          where: { id: { in: existingBookIds }, mergedIntoId: null },
          select: { id: true },
        });
        const existingBookIdSet = new Set(existingBooks.map((b) => b.id));
        const missingIds = existingBookIds.filter(
          (id) => !existingBookIdSet.has(id),
        );
        if (missingIds.length > 0) {
          const archived = await tx.book.findMany({
            where: { id: { in: missingIds } },
            select: { id: true, mergedIntoId: true },
          });
          const mergedByOldId = new Map(
            archived
              .filter((b) => b.mergedIntoId != null)
              .map((b) => [b.id, b.mergedIntoId!]),
          );
          // Канон мог быть склеен дальше — разрешаем цепочку mergedIntoId.
          const canonMergedInto = new Map<number, number | null>();
          let frontier = new Set(mergedByOldId.values());
          while (frontier.size > 0) {
            const rows = await tx.book.findMany({
              where: { id: { in: [...frontier] } },
              select: { id: true, mergedIntoId: true },
            });
            const next = new Set<number>();
            for (const row of rows) {
              canonMergedInto.set(row.id, row.mergedIntoId);
              if (
                row.mergedIntoId != null &&
                !canonMergedInto.has(row.mergedIntoId)
              ) {
                next.add(row.mergedIntoId);
              }
            }
            frontier = next;
          }
          const resolveCanon = (oldId: number): number | null => {
            let current: number | null = mergedByOldId.get(oldId) ?? null;
            const seen = new Set<number>();
            while (current != null && !seen.has(current)) {
              seen.add(current);
              if (!canonMergedInto.has(current)) return null;
              const next = canonMergedInto.get(current);
              if (next == null) return current;
              current = next;
            }
            return null;
          };
          for (const oldId of mergedByOldId.keys()) {
            const canonId = resolveCanon(oldId);
            if (canonId != null) mergedBookMap.set(oldId, canonId);
          }
          const ghostIds = missingIds.filter((id) => !mergedBookMap.has(id));
          if (ghostIds.length > 0) {
            logger.warn(
              `Призрачные книги в tier list ${realTierListId}: ${ghostIds.join(", ")} — пропускаем`,
            );
            missingBookIds = ghostIds;
          }
        }
        validBookIds = new Set([
          ...existingBookIdSet,
          ...mergedBookMap.values(),
        ]);
      }
      // resolveSharedBook возвращает только активные книги.
      for (const book of resolvedBooks.values()) {
        validBookIds.add(book.id);
      }

      const existingTierIds = Array.from(
        new Set(
          payload.placements
            .filter(
              (p) =>
                p.tierId !== null &&
                (typeof p.tierId !== "string" || !p.tierId.includes("-")),
            )
            .map((p) =>
              typeof p.tierId === "string" ? parseInt(p.tierId, 10) : p.tierId!,
            ),
        ),
      );

      if (existingTierIds.length > 0) {
        const tierCount = await tx.tier.count({
          where: { id: { in: existingTierIds }, tierListId: realTierListId },
        });

        if (tierCount !== existingTierIds.length) {
          throw new ValidationError(
            "One or more tiers do not belong to this tier list",
          );
        }
      }

      // Фаза 2.4: update/upsert вместо delete/recreate — reorder не должен
      // уничтожать личные данные вхождений (thoughts, coverImageUrl)
      const existingPlacements = await tx.bookPlacement.findMany({
        where: { tierListId: realTierListId },
        select: { bookId: true, thoughts: true, coverImageUrl: true },
      });
      const existingPlacementMap = new Map(
        existingPlacements.map((p) => [p.bookId, p]),
      );

      const rawPlacements = payload.placements
        .map((p) => {
          const newBook =
            typeof p.bookId === "string"
              ? resolvedBooks.get(p.bookId)
              : undefined;
          const rawBookId = Number(p.bookId);
          const finalBookId = newBook?.id ?? mergedBookMap.get(rawBookId) ?? rawBookId;

          let finalTierId: number | null = null;
          if (p.tierId !== null) {
            if (typeof p.tierId === "string" && p.tierId.includes("-")) {
              const realId = tierReplacementMap.get(p.tierId);
              if (!realId)
                throw new Error(
                  `Real ID not found for temp tier ID: ${p.tierId}`,
                );
              finalTierId = parseInt(realId, 10);
            } else {
              finalTierId =
                typeof p.tierId === "string"
                  ? parseInt(p.tierId, 10)
                  : p.tierId;
            }
          }

          return {
            tierListId: realTierListId,
            bookId: finalBookId,
            ref: String(p.bookId),
            tierId: finalTierId,
            rank: p.rank,
            ...(newBook?.thoughts && { thoughts: sanitize(newBook.thoughts) }),
            ...(newBook?.coverImageUrl && {
              coverImageUrl: newBook.coverImageUrl,
            }),
          };
        })
        .filter((p) => {
          // Пропускаем призрачные книги (удалены из каталога)
          if (!validBookIds.has(p.bookId)) {
            logger.warn(
              `Пропускаем placement с призрачной книгой bookId=${p.bookId} в tier list ${realTierListId}`,
            );
            return false;
          }
          return true;
        });

      const byId = new Map<number, typeof rawPlacements[number]>();
      const titles = new Map(payload.newBooks?.map(b => [b.tempId, b.title]));
      const notes = new Map<number, Set<string>>();
      const separator = '\n\n—\n\n';
      const merged = new Set<number>();
      const covers = new Map<number, { ref: string; url: string }>();
      for (const p of rawPlacements) {
        const previous = byId.get(p.bookId);
        if (previous || existingPlacementMap.has(p.bookId)) merged.add(p.bookId);
        if (previous?.tierId != null && p.tierId != null && previous.tierId !== p.tierId) {
          decide(payload.decisions, { kind: 'tier', left: String(previous.tierId), right: String(p.tierId),
            title: titles.get(p.ref) ?? String(p.bookId) });
        }
        if (!previous || (previous.tierId == null && p.tierId != null) ||
          (previous.tierId === p.tierId && p.rank < previous.rank)) byId.set(p.bookId, p);
        const existing = existingPlacementMap.get(p.bookId);
        if (!previous) {
          notes.set(p.bookId, new Set(existing?.thoughts ? [existing.thoughts] : []));
          if (existing?.coverImageUrl) covers.set(p.bookId, { ref: String(p.bookId), url: existing.coverImageUrl });
        }
        if (p.thoughts && !existing?.thoughts?.split(separator).includes(p.thoughts)) notes.get(p.bookId)!.add(p.thoughts);
        if (!p.coverImageUrl) continue;
        const cover = covers.get(p.bookId);
        if (cover && cover.url !== p.coverImageUrl && decide(payload.decisions, {
          kind: 'cover', left: cover.ref, right: p.ref, title: titles.get(p.ref) ?? String(p.bookId),
          covers: [cover.url, p.coverImageUrl],
        }) === 'left') continue;
        covers.set(p.bookId, { ref: p.ref, url: p.coverImageUrl });
      }
      const finalPlacements = Array.from(byId.values(), ({ bookId, tierId, rank }) => {
        const thoughts = [...notes.get(bookId)!].join(separator);
        const coverImageUrl = covers.get(bookId)?.url;
        return { bookId, tierId, rank, tierListId: realTierListId,
          ...(thoughts && { thoughts }), ...(coverImageUrl && { coverImageUrl }) };
      });
      savedCounts = { total: byId.size, ranked: finalPlacements.filter(p => p.tierId != null).length };
      const personal = new Map(finalPlacements.map(p => [p.bookId, p]));
      for (const replacement of bookReplacements) {
        const p = personal.get(Number(replacement.realId));
        const original = resolvedBooks.get(replacement.tempId);
        const combined = merged.has(Number(replacement.realId));
        if (p?.thoughts && (combined || p.thoughts !== original?.thoughts)) replacement.thoughts = p.thoughts;
        if (p?.coverImageUrl && (combined || p.coverImageUrl !== original?.coverImageUrl)) replacement.coverImageUrl = p.coverImageUrl;
      }

      // При совпадении с существующим вхождением сохраняем его личные поля.
      for (const p of finalPlacements) {
        const existing = existingPlacementMap.get(p.bookId);
        if (!existing) continue;
        await tx.bookPlacement.update({
          where: {
            tierListId_bookId: { tierListId: realTierListId, bookId: p.bookId },
          },
          data: { tierId: p.tierId, rank: p.rank,
            ...(p.thoughts && p.thoughts !== existing.thoughts && { thoughts: p.thoughts }),
            ...(p.coverImageUrl && p.coverImageUrl !== existing.coverImageUrl && { coverImageUrl: p.coverImageUrl }),
          },
        });
      }

      // Новые — CREATE
      const newPlacements = finalPlacements.filter(
        (p) => !existingPlacementMap.has(p.bookId),
      );
      if (newPlacements.length > 0) {
        await tx.bookPlacement.createMany({ data: newPlacements });
      }

      // Исчезнувшие из итогового состояния — DELETE
      const deletedIds = existingPlacements
        .filter((p) => !byId.has(p.bookId))
        .map((p) => p.bookId);
      if (deletedIds.length > 0) {
        await tx.bookPlacement.deleteMany({
          where: { tierListId: realTierListId, bookId: { in: deletedIds } },
        });
      }
    } else if (payload.deletedBookIds?.length) {
      // При полном снимке выше книга могла вернуться в лист под временным ID.
      // Без снимка удаляем только явно перечисленные связи.
      await tx.bookPlacement.deleteMany({
        where: {
          bookId: { in: payload.deletedBookIds },
          tierListId: realTierListId,
        },
      });
    }

    await tx.tierList.update({
      where: getTierListWhereClause(tierListId),
      data: { updatedAt: new Date() },
    });

    return {
      bookReplacements,
      savedCounts,
      tierReplacements,
      ...(missingBookIds.length > 0 ? { missingBookIds } : {}),
    };
  });

  // Обложки созданных книг переводим на наш CDN после коммита: сетевой fetch
  // внутри транзакции держал бы коннект и мог исчерпать пул.
  void migrateBookCoversByIds(
    result.bookReplacements.map((replacement) => Number(replacement.realId)),
  );

  return result;
}

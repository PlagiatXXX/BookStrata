import { prisma } from "../../lib/prisma.js";

export const RATING_CATEGORIES = ["style", "plot", "design", "atmosphere", "characters"] as const;

export type RatingCategory = typeof RATING_CATEGORIES[number];

export const CATEGORY_LABELS: Record<RatingCategory, string> = {
  style: "Слог автора",
  plot: "Сюжет",
  design: "Дизайн книги",
  atmosphere: "Атмосфера",
  characters: "Персонажи",
};

export async function rateBook(
  bookId: number,
  userId: number,
  ratings: Record<string, number>,
) {
  // upsert — создать или обновить существующую оценку
  return prisma.bookRating.upsert({
    where: { bookId_userId: { bookId, userId } },
    create: {
      bookId,
      userId,
      ratings: ratings as Record<string, number>,
    },
    update: {
      ratings: ratings as Record<string, number>,
    },
  });
}

export interface BookRatingsAggregate {
  /** Число оценок читателей (записи с ключом `overall`). */
  count: number;
  /** Средние редакторские оценки по категориям (админка), в `overall` не входят. */
  averages: Record<string, number>;
  /** Средний балл читателей 0–10; null, если читательских оценок ещё нет. */
  overall: number | null;
}

/**
 * Агрегаты оценок книги.
 *
 * `overall` считается ТОЛЬКО по оценкам читателей (ключ `overall` в JSON).
 * Каталожная оценка `Book.rating` (синхронизируется из подборок и знаменитостей)
 * в расчёт не попадает — решение §3 спецификации редизайна страницы книги,
 * приложение 3.4: старые значения каталога не переносятся в рейтинг сообщества.
 * Редакторские оценки по категориям остаются отдельным полем `averages`.
 */
export async function getBookRatings(bookId: number): Promise<BookRatingsAggregate> {
  const ratings = await prisma.bookRating.findMany({
    where: { bookId },
    select: { ratings: true },
  });

  const totals: Record<string, number> = {};
  const counts: Record<string, number> = {};
  let votesSum = 0;
  let votesCount = 0;

  for (const r of ratings) {
    const entry = (r.ratings ?? {}) as Record<string, number>;
    for (const [category, value] of Object.entries(entry)) {
      if (!Number.isFinite(value)) continue;
      if (category === "overall") {
        votesSum += value;
        votesCount += 1;
        continue;
      }
      totals[category] = (totals[category] || 0) + value;
      counts[category] = (counts[category] || 0) + 1;
    }
  }

  const averages: Record<string, number> = {};
  for (const category of Object.keys(totals)) {
    averages[category] = Math.round(((totals[category] as number) / (counts[category] as number)) * 10) / 10;
  }

  return {
    count: votesCount,
    averages,
    overall: votesCount > 0 ? Math.round((votesSum / votesCount) * 10) / 10 : null,
  };
}

export async function getUserBookRating(bookId: number, userId: number) {
  return prisma.bookRating.findUnique({
    where: { bookId_userId: { bookId, userId } },
  });
}

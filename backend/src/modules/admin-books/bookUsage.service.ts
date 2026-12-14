import { prisma } from "../../lib/prisma.js";

export async function getBookUsage(bookId: number) {
  const book = await prisma.book.findUnique({
    where: { id: bookId },
    select: {
      createdBy: { select: { id: true, username: true } },
      statuses: { select: { userId: true } },
      placements: { select: { tierList: { select: { userId: true } } } },
      _count: { select: { ratings: true } },
    },
  });
  if (!book) return null;

  const shelfUsers = new Set(book.statuses.map(({ userId }) => userId));
  const tierListUsers = new Set(book.placements.map(({ tierList }) => tierList.userId));
  return {
    createdBy: book.createdBy,
    shelfUsers: shelfUsers.size,
    tierListUsers: tierListUsers.size,
    uniqueUsers: new Set([...shelfUsers, ...tierListUsers]).size,
    ratings: book._count.ratings,
  };
}

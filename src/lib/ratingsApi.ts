import { apiClient } from "./api-client";

export const RATING_CATEGORIES = [
  { key: "style", label: "Слог автора" },
  { key: "plot", label: "Сюжет" },
  { key: "design", label: "Дизайн книги" },
  { key: "atmosphere", label: "Атмосфера" },
  { key: "characters", label: "Персонажи" },
] as const;

export interface BookRatingsResult {
  /** Число оценок читателей */
  count: number;
  /** Средние редакторские оценки по категориям (в overall не входят) */
  averages: Record<string, number>;
  /** Средний балл читателей 0–10; null — оценок ещё нет («Пока нет оценок») */
  overall: number | null;
}

export async function rateBook(bookId: number, ratings: Record<string, number>) {
  return apiClient.post("/ratings", { bookId, ratings });
}

export async function getBookRatings(bookId: number) {
  return apiClient.get<BookRatingsResult>(`/ratings/${bookId}`);
}

export async function getUserBookRating(bookId: number) {
  return apiClient.get<{ ratings: Record<string, number> } | null>(`/ratings/${bookId}/mine`);
}

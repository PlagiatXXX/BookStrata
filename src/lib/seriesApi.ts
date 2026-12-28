import { apiClient, ApiRequestError } from "./api-client";
import type { SeriesRole } from "./seriesRoles";

export interface SeriesAuthor {
  id: number;
  name: string;
  slug: string | null;
}

export interface SeriesSummary {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  coverImageUrl: string | null;
  authorId: number | null;
  author: SeriesAuthor | null;
  _count?: { books: number };
  createdAt: string;
  updatedAt: string;
}

export interface SeriesBookDnaAxes {
  storyFocus: number;
  emotionalWeight: number;
  pace: number;
  darkness: number;
  scope: number;
  complexity: number;
}

export interface SeriesBookReadingMeta {
  pace?: string;
  difficulty?: string;
  vibe?: string;
}

export interface SeriesBookItem {
  id: number;
  slug: string | null;
  title: string;
  author: string | null;
  coverImageUrl: string;
  genre: string | null;
  rating: number | null;
  publishedYear: number | null;
  ageRating: string | null;
  seriesOrder: number | null;
  seriesRole?: SeriesRole;
  summary?: string | null;
  summarySource?: "dna" | "hook" | "description" | null;
  dnaAxes?: SeriesBookDnaAxes | null;
  readingMeta?: SeriesBookReadingMeta | null;
}

export interface SeriesDetail extends SeriesSummary {
  books: SeriesBookItem[];
}

export interface PublicSeriesSummary {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  coverImageUrl: string | null;
  authorId: number | null;
  author: SeriesAuthor | null;
  booksCount: number;
  previewCovers: string[];
  avgRating: number | null;
  yearRange: { from: number; to: number } | null;
  genres: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PublicSeriesListResult {
  items: PublicSeriesSummary[];
  total: number;
  page: number;
  limit: number;
  availableGenres: string[];
}

export type PublicSeriesSort = "popular" | "books" | "name";

export interface SeriesListResult {
  items: SeriesSummary[];
  total: number;
  page: number;
  limit: number;
}

export interface CreateSeriesPayload {
  name: string;
  description?: string | null;
  coverImageUrl?: string | null;
  authorId?: number | null;
  authorName?: string;
  findOrCreate?: boolean;
}

export interface UpdateSeriesPayload {
  name?: string;
  description?: string | null;
  coverImageUrl?: string | null;
  authorId?: number | null;
}

/** Хаб цикла книг. null — 404 (цикл не найден). */
export async function getSeries(slug: string): Promise<SeriesDetail | null> {
  try {
    return await apiClient.get<SeriesDetail>(`/series/${slug}`);
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

/** Публичный список циклов для хаба /series (только с ≥2 опубликованными книгами). */
export async function listSeries(params?: {
  q?: string;
  page?: number;
  limit?: number;
  authorId?: number;
  sort?: PublicSeriesSort;
  genre?: string;
}): Promise<PublicSeriesListResult> {
  const query = new URLSearchParams();
  if (params?.q?.trim()) query.set("q", params.q.trim());
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.authorId != null) query.set("authorId", String(params.authorId));
  if (params?.sort) query.set("sort", params.sort);
  if (params?.genre?.trim()) query.set("genre", params.genre.trim());
  const qs = query.toString();
  return apiClient.get<PublicSeriesListResult>(qs ? `/series?${qs}` : "/series");
}

/** Список циклов в админке. */
export async function listAdminSeries(params?: {
  q?: string;
  page?: number;
  limit?: number;
}): Promise<SeriesListResult> {
  const query = new URLSearchParams();
  if (params?.q?.trim()) query.set("q", params.q.trim());
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiClient.get<SeriesListResult>(
    qs ? `/admin/series?${qs}` : "/admin/series",
  );
}

/** Создать цикл (или найти существующий при findOrCreate: true). */
export async function createAdminSeries(
  payload: CreateSeriesPayload,
): Promise<SeriesSummary> {
  return apiClient.post<SeriesSummary>("/admin/series", payload);
}

/** Обновить цикл (slug не меняется). */
export async function updateAdminSeries(
  id: number,
  payload: UpdateSeriesPayload,
): Promise<SeriesSummary> {
  return apiClient.patch<SeriesSummary>(`/admin/series/${id}`, payload);
}

/** Удалить цикл (вернёт 409, если есть привязанные книги). */
export async function deleteAdminSeries(
  id: number,
): Promise<{ success: boolean }> {
  return apiClient.delete<{ success: boolean }>(`/admin/series/${id}`);
}

// src/lib/adminBooksApi.ts
// API админки каталога книг (Фаза 7, seobook.md): листинг с фильтрами,
// правка полей + slug с историей, публикация, merge дублей, обогащение
// из Google Books, топ по просмотрам, модерация комментариев.
import { apiClient } from "./api-client";
import { type BookCharacterView, type BookInsights, type CharacterRole } from "./bookApi";
import type { SeriesRole } from "./seriesRoles";
import type { BookSource, ContextQuoteKind } from "./bookApi";
import type { EditorialDraftBody, EditorialPublishInput } from "../../backend/src/modules/admin-books/editorialDraft.schema";
import type { PublicationResult } from '../../backend/src/shared/editorial/publication';
import type { CharacterBookContext } from '../../backend/src/shared/editorial/characterMatch';
export type { PublicationCandidate, PublicationCharacterMatch, PublicationResult } from '../../backend/src/shared/editorial/publication';
export type PublicationConfirmation = NonNullable<EditorialPublishInput['confirmation']>;

// Только типы. Серверная схема и её валидаторы в браузер не попадают.
export type EditorialChanges = EditorialDraftBody;
export type EditorialPayload = EditorialChanges["payload"];
export interface EditorialDraft {
  source: "catalog" | "publication" | "draft";
  bookId: number;
  version: EditorialChanges["expectedVersion"];
  basePublicationVersion: number | null;
  updatedAt: string | null;
  updatedById: number | null;
  payload: EditorialPayload;
}

export interface BookEditorMode {
  editorialEnabled: boolean;
  editorialLocked: boolean;
}

export function setBookEditorMode(enabled: boolean) {
  return apiClient.put<BookEditorMode>('/admin/books/editorial-mode', { enabled });
}

export function getEditorialDraft(bookId: number) {
  return apiClient.get<EditorialDraft>(`/admin/books/${bookId}/editorial-draft`);
}

export function saveEditorialDraft(bookId: number, changes: EditorialChanges) {
  return apiClient.put<EditorialDraft>(`/admin/books/${bookId}/editorial-draft`, changes);
}

export function publishEditorialBook(bookId: number, input: EditorialPublishInput) {
  return apiClient.post<PublicationResult>(`/admin/books/${bookId}/publish`, input);
}

export interface ContextChainItem {
  icon: string;
  title: string;
  text: string;
  /** Источники факта или цитаты (§2.2) */
  sources?: BookSource[];
  /** Вид цитаты — только у блока с иконкой format_quote (§1.3) */
  quoteKind?: ContextQuoteKind;
}

/** AI-паспорт «Гид по чтению» (Book.readingGuide). Значения темпа/сложности
 *  валидируются enum'ами на бэке; на фронте unknown-значения рендерятся
 *  нейтральным текстом (см. BookReadingGuide). */
export interface ReadingGuide {
  short_hook: string;
  target_audience: string;
  friction_points: string;
  /** @deprecated Старое поле (до rename). Встречается в старых записях — отображаем через fallback. */
  not_recommended_for?: string;
  reading_pace: string;
  difficulty: string;
  vibe: string;
  key_takeaways: string[];
}

/** Reading DNA — профиль книги для Book Match (Book.readingProfile). */
export interface ReadingProfile {
  storyFocus: number;
  emotionalWeight: number;
  pace: number;
  darkness: number;
  scope: number;
  complexity: number;
  /** Точность жанра от ИИ (0–1); у старых профилей отсутствует → 0.5. */
  genreConfidence?: number;
  confidence: {
    storyFocus: number;
    emotionalWeight: number;
    pace: number;
    darkness: number;
    scope: number;
    complexity: number;
  };
  source: "ai" | "manual" | "calibrated";
}

/** Заключение итогового ревью рубрики «За страницами книги» (этап 3) */
export type ContextReviewConclusion =
  | "ready"
  | "attention_needed"
  | "fix_required"
  | "unverified";

export interface AdminBookListItem {
  id: number;
  editorialProtected?: boolean;
  draftTitle?: string | null;
  title: string;
  author: string | null;
  slug: string | null;
  status: "draft" | "published";
  genre: string | null;
  tags: string[];
  coverImageUrl: string;
  animatedCoverUrl?: string | null;
  rating: number | null;
  likesCount: number;
  views: number;
  publishedAt: string | null;
  updatedAt: string;
  mergedIntoId: number | null;
  source: string | null;
  externalId: string | null;
  /** Владелец личной книги (draft из тир-листа) — единый каталог (19.08) */
  ownerUsername: string | null;
  /** Названия тир-листов, где книга размещена (≤5) */
  tierListNames: string[];
  _count: { comments: number; placements: number; statuses: number };
  isTrending: boolean;
  ageRating?: string | null;
  /** Готовность карточки по ревью фактов; null — ревью не проводилось */
  contextReviewConclusion?: ContextReviewConclusion | null;
  contextReviewedAt?: string | null;
  /** Первая цитата лонгрида (блок format_quote) — автозаполнение
   *  «Избранных книг» админки авторов (отдаётся только при фильтре authorId) */
  pullQuote?: string | null;
}

export interface AdminBookUsage {
  createdBy: { id: number; username: string } | null;
  shelfUsers: number;
  tierListUsers: number;
  uniqueUsers: number;
  ratings: number;
}

/** Исходные данные площадки внешнего рейтинга (спека §3.3) */
export interface ExternalRatingSourceInput {
  platform: string;
  score: number;
  scale: number;
  votes: number;
}

export interface AdminBookDetail extends AdminBookListItem {
  /** Только в GET /admin/books/:id. */
  usage?: AdminBookUsage | null;
  authorId: number | null;
  description: string | null;
  publishedYear: number | null;
  pageCount: number | null;
  isbn: string | null;
  contextChain: ContextChainItem[] | null;
  readingGuide: ReadingGuide | null;
  readingProfile: ReadingProfile | null;
  seriesId?: number | null;
  seriesOrder?: number | null;
  seriesRole?: SeriesRole | null;
  series?: { id: number; name: string; slug: string } | null;
  createdAt: string;
  authorRel: { name: string } | null;
  slugHistory: { id: number; oldSlug: string; createdAt: string }[];
  characters?: BookCharacterView[];
  bookInsights?: BookInsights | null;
  /** Внешние оценки площадок: [{ platform, score, scale, votes }] */
  externalRatings?: ExternalRatingSourceInput[] | null;
}

export interface AdminCharacterSearchItem {
  contexts?: CharacterBookContext[];
  id: number;
  slug: string;
  name: string;
  aliases: string[];
  universeSlug: string | null;
  traits: string[];
  bookCount: number;
}

export interface BookCharacterInput {
  /** undefined — не выбрано, null — явно «создать нового», число — привязка к существующему */
  characterId?: number | null;
  name: string;
  aliases: string[];
  universeSlug?: string | null;
  role: CharacterRole;
  summary: string;
  /** Короткая цитата персонажа (опционально, до 300 символов) */
  quote?: string | null;
  traits: string[];
  sortOrder?: number;
  relations: Array<{ targetName: string; label: string }>;
}

export interface BookListParams {
  q?: string;
  status?: string;
  genre?: string;
  duplicatesOnly?: boolean;
  /** Происхождение книги: "tier-list" — есть вхождения в тир-листы пользователей */
  origin?: "tier-list" | "catalog";
  /** Фильтр по автору (для выбора книг в админ-редакторе контента автора) */
  authorId?: number;
  /** Фильтр по роли книги в цикле */
  seriesRole?: SeriesRole;
  /** Фильтр по заключению ревью: "none" — ревью не проводилось */
  review?: ContextReviewConclusion | "none";
  sort?: string;
  offset?: number;
  limit?: number;
}

export interface BookUpdateInput {
  title?: string;
  author?: string | null;
  description?: string | null;
  genre?: string | null;
  tags?: string[];
  coverImageUrl?: string;
  ogImageUrl?: string | null;
  animatedCoverUrl?: string | null;
  publishedYear?: number | null;
  pageCount?: number | null;
  ageRating?: string | null;
  slug?: string;
  contextChain?: ContextChainItem[] | null;
  /** Заключение ревью фактов (null — снять отметку) */
  contextReviewConclusion?: ContextReviewConclusion | null;
  readingGuide?: ReadingGuide | null;
  readingProfile?: ReadingProfile | null;
  bookInsights?: BookInsights | null;
  isTrending?: boolean;
  /** Рейтинг каталога 0–10 */
  rating?: number | null;
  /** Внешние оценки площадок (null — очистить) */
  externalRatings?: ExternalRatingSourceInput[] | null;
  /** ID цикла (null — отвязать) */
  seriesId?: number | null;
  /** Номер книги в цикле */
  seriesOrder?: number | null;
  /** Роль книги в цикле (main/prequel/spin_off) */
  seriesRole?: SeriesRole | null;
}

export interface AdminComment {
  id: number;
  content: string;
  likesCount: number;
  editedAt: string | null;
  createdAt: string;
  parentId: number | null;
  book: { id: number; title: string; slug: string | null };
  user: { id: number; username: string; avatarUrl: string | null };
}

export async function listAdminBooks(params: BookListParams = {}) {
  const query = new URLSearchParams();
  if (params.q) query.set("q", params.q);
  if (params.status) query.set("status", params.status);
  if (params.genre) query.set("genre", params.genre);
  if (params.duplicatesOnly) query.set("duplicatesOnly", "true");
  if (params.origin) query.set("origin", params.origin);
  if (params.authorId != null) query.set("authorId", String(params.authorId));
  if (params.seriesRole) query.set("seriesRole", params.seriesRole);
  if (params.review) query.set("review", params.review);
  if (params.sort) query.set("sort", params.sort);
  if (params.offset) query.set("offset", String(params.offset));
  if (params.limit) query.set("limit", String(params.limit));

  const qs = query.toString();
  return apiClient.get<{ items: AdminBookListItem[]; total: number } & Partial<BookEditorMode>>(
    qs ? `/admin/books?${qs}` : "/admin/books",
  );
}

export async function createAdminBook(
  data: { title?: string; coverImageUrl?: string } = {},
) {
  return apiClient.post<AdminBookDetail & { editorialEnabled?: boolean }>("/admin/books", data);
}

export async function getAdminBook(
  id: number,
): Promise<AdminBookDetail | null> {
  return apiClient.get<AdminBookDetail>(`/admin/books/${id}`);
}

export async function updateAdminBook(
  id: number,
  patch: BookUpdateInput,
): Promise<AdminBookDetail> {
  return apiClient.patch<AdminBookDetail>(`/admin/books/${id}`, patch);
}

export interface PublishResult {
  book: AdminBookDetail;
  affectedTierListIds: string[];
}

export async function publishAdminBook(id: number): Promise<PublishResult> {
  return apiClient.post<PublishResult>(`/admin/books/${id}/publish`);
}

export async function unpublishAdminBook(id: number) {
  return apiClient.post(`/admin/books/${id}/unpublish`);
}

export async function enrichAdminBook(
  id: number,
): Promise<{ updated: string[] }> {
  return apiClient.post<{ updated: string[] }>(`/admin/books/${id}/enrich`);
}

// Загрузить обложку книги (файл → base64 → S3/CDN)
export async function uploadBookCover(
  file: File,
): Promise<{ coverImageUrl: string; ogImageUrl?: string }> {
  const base64 = await fileToBase64(file);
  return apiClient.post<{ coverImageUrl: string; ogImageUrl?: string }>(
    "/admin/books/upload-cover",
    { coverImageUrl: base64 },
  );
}

export type CropPosition = "center" | "left" | "right";
export type VideoProcessingMode = "crop" | "fit-blur" | "original";
export type VideoAspectRatio = "2:3" | "fit-blur" | "original";

export interface UploadAnimatedCoverOptions {
  mode?: VideoProcessingMode;
  cropOffset?: number;
  cropPosition?: CropPosition;
  aspectRatio?: VideoAspectRatio;
}

export interface UploadAnimatedCoverResponse {
  animatedCoverUrl: string;
  coverImageUrl: string;
  ogImageUrl?: string;
}

// Загрузить анимированную обложку книги (видео → base64 → ffmpeg сжатие на сервере + постер WebP)
export async function uploadBookAnimatedCover(
  file: File,
  options?: UploadAnimatedCoverOptions,
): Promise<UploadAnimatedCoverResponse> {
  const base64 = await fileToBase64(file);
  return apiClient.post<UploadAnimatedCoverResponse>(
    "/admin/books/upload-animated-cover",
    {
      videoBase64: base64,
      mode: options?.mode,
      cropOffset: options?.cropOffset,
      cropPosition: options?.cropPosition,
      aspectRatio: options?.aspectRatio,
    },
  );
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function mergeAdminBooks(dupId: number, targetId: number) {
  return apiClient.post(`/admin/books/${dupId}/merge`, { targetId });
}

export async function listAdminComments(params: {
  bookId?: number;
  q?: string;
  offset?: number;
  limit?: number;
}) {
  const query = new URLSearchParams();
  if (params.bookId) query.set("bookId", String(params.bookId));
  if (params.q) query.set("q", params.q);
  if (params.offset) query.set("offset", String(params.offset));
  if (params.limit) query.set("limit", String(params.limit));

  const qs = query.toString();
  return apiClient.get<{ items: AdminComment[]; total: number }>(
    qs ? `/admin/books/comments?${qs}` : "/admin/books/comments",
  );
}

export async function updateAdminComment(id: number, content: string) {
  return apiClient.patch(`/admin/books/comments/${id}`, { content });
}

export async function deleteAdminComment(id: number) {
  return apiClient.delete(`/admin/books/comments/${id}`);
}

export async function searchAdminCharacters(q: string) {
  const qs = new URLSearchParams({ q });
  return apiClient.get<{ items: AdminCharacterSearchItem[] }>(
    `/admin/characters?${qs.toString()}`,
  );
}

export async function listAdminUniverseSlugs(q = "") {
  const qs = new URLSearchParams(q ? { q } : {});
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiClient.get<{ items: string[] }>(
    `/admin/characters/universe-slugs${suffix}`,
  );
}

export async function replaceAdminBookCharacters(
  bookId: number,
  items: BookCharacterInput[],
) {
  return apiClient.put<{ characters: BookCharacterView[] }>(
    `/admin/books/${bookId}/characters`,
    { items },
  );
}

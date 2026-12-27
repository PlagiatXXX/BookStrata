// src/lib/bookApi.ts
// Сервис данных страницы книги (GET /api/books/:slug и связанные эндпоинты).
// Паттерн: api-client.ts (HTTP) → bookApi.ts (DAO/типы) → хуки TanStack Query → компоненты.
import { apiClient, ApiRequestError } from "./api-client";
import type { SeriesRole } from "./seriesRoles";

/** Вид цитаты в рубрике «За страницами книги» (§1.3) */
export type ContextQuoteKind = "work" | "dedication" | "epigraph" | "author_words";

/** Источник факта или цитаты (§2.2): название и URL обязательны, место опционально */
export interface BookSource {
  title: string;
  url: string;
  /** Страница или раздел: «с. 7», «гл. 3» */
  place?: string | null;
}

/**
 * Блок рубрики «За страницами книги» (Book.contextChain).
 * icon === "format_quote" — цитата (одна на книгу, §1.1), остальные — факты.
 */
export interface BookContextChainItem {
  icon: string;
  /** Заголовок, называющий саму деталь (у цитаты — подпись-атрибуция) */
  title: string;
  text: string;
  /** Источники факта или цитаты (§2.1) */
  sources?: BookSource[];
  /** Только у цитаты */
  quoteKind?: ContextQuoteKind;
}

/** AI-паспорт «Гид по чтению» (Book.readingGuide). Структура валидируется
 *  на бэке; тут только транспортный тип (значения enum — строки). */
export interface ReadingGuide {
  short_hook: string;
  likes?: ReadingPreference[];
  friction?: ReadingPreference[];
  howToRead?: string | null;
  before?: string[];
  target_audience: string;
  friction_points: string;
  /** @deprecated Старое поле (до rename). Встречается в старых записях — отображаем через fallback. */
  not_recommended_for?: string;
  reading_pace: string;
  difficulty: string;
  vibe: string;
  key_takeaways: string[];
}

export interface ReadingPreference {
  preference: string;
  reason: string;
}

/** У старых книг и частично обновлённых гидов текст может быть только у одной из групп. */
export function getReadingGuideAudience(guide: ReadingGuide) {
  const likes = guide.likes?.length ? guide.likes : guide.target_audience;
  const friction = guide.friction?.length ? guide.friction : guide.friction_points || guide.not_recommended_for;
  return { likes, friction, hasBoth: Boolean(likes && friction) };
}

/** Старая публикация копировала советы в акценты. Скрываем только точную копию всего списка. */
export function getReadingGuideTakeaways(guide: ReadingGuide) {
  const takeaways = (guide.key_takeaways ?? []).filter(Boolean);
  if (!takeaways.length) return [];
  const tips = [...new Set([guide.howToRead, ...(guide.before ?? [])].map(text => text?.trim()).filter(Boolean))];
  const duplicate = takeaways.length === tips.length && takeaways.every((item, i) => item === tips[i]);
  return duplicate ? [] : takeaways;
}

/** Смысловые блоки книги (Book.bookInsights) — структура см. backend bookInsights.schema */
export interface BookInsights {
  terms?: Array<{ term: string; definition: string; context?: string }>;
  frameworks?: Array<{
    name: string;
    essence: string;
    steps: string[];
    useCase?: string;
  }>;
  practices?: Array<{
    title: string;
    duration?: string;
    steps: string[];
    effect?: string;
  }>;
  evidence?: {
    strength: string;
    summary: string;
    supports: string[];
    limitations: string[];
    critique: string[];
    sources: Array<{ title: string; url: string }>;
    checkedAt: string;
  } | null;
  questions?: string[];
}

/** Есть ли содержательные данные в секции «Насколько это доказательно». */
export function hasBookInsightEvidence(
  evidence: BookInsights["evidence"] | null | undefined,
): evidence is NonNullable<BookInsights["evidence"]> {
  if (!evidence) return false;
  return Boolean(
    evidence.strength ||
    evidence.summary ||
    evidence.supports?.length ||
    evidence.limitations?.length ||
    evidence.critique?.length ||
    evidence.sources?.length ||
    evidence.checkedAt,
  );
}

/** Есть ли хотя бы одна заполненная смысловая секция книги. */
export function hasBookInsights(
  insights: BookInsights | null | undefined,
): insights is BookInsights {
  if (!insights) return false;
  return Boolean(
    insights.terms?.length ||
    insights.frameworks?.length ||
    insights.practices?.length ||
    hasBookInsightEvidence(insights.evidence) ||
    insights.questions?.length,
  );
}

/** Reading DNA — профиль книги для Book Match (нормализованные значения по 6 осям). */
export interface ReadingProfile {
  storyFocus: number;
  emotionalWeight: number;
  pace: number;
  darkness: number;
  scope: number;
  complexity: number;
  /** Точность жанра от ИИ (0–1); у старых профилей отсутствует → 0.5. */
  genreConfidence?: number;
  /** Редакционный анализ книги (страница цикла использует его как summary). */
  analysis?: string;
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

/** Карточка книги (similarBooks / otherBooksByAuthor) */
export interface BookCard {
  id: number;
  slug: string | null;
  title: string;
  author: string | null;
  coverImageUrl: string;
  genre: string | null;
  tags: string[];
  rating: number | null;
  publishedYear: number | null;
  ageRating?: string | null;
  /** Настоящий процент BookMatch (0–100) — только при Книжном ДНК */
  matchScore?: number;
  /** До трёх общих с текущей книгой тегов — объяснение подборки (§8) */
  commonTags?: string[];
  /** Книга уже отмечена прочитанной или брошенной (§8) */
  isRead?: boolean;
}

/** Статус книги на полке читателя (в «Других книгах автора», §7) */
export type AuthorBookShelfStatus = "want_to_read" | "reading" | "read" | "anhol" | null;

/** Карточка «Другие книги автора» (§7): полка, продолжение цикла, BookMatch */
export interface AuthorBookCard extends BookCard {
  matchScore?: number;
  shelfStatus: AuthorBookShelfStatus;
  /** Следующая часть цикла после текущей книги */
  isSeriesContinuation?: boolean;
}

/** Накопительные голоса за книгу по статусам чтения */
export interface ReadingStatusCounts {
  wantToRead: number;
  reading: number;
  read: number;
}

/** Площадка во внешнем рейтинге книги (§3.3) */
export interface ExternalRatingPlatform {
  key: string;
  label: string;
  score: number;
  scale: number;
  votes: number;
  normalized: number;
}

/** Внешний средневзвешенный рейтинг: балл 0–10 и учтённые площадки (§3.3) */
export interface ExternalRatingSummary {
  value: number;
  votes: number;
  platforms: ExternalRatingPlatform[];
}

/** Статусы, участвующие в голосовании (без «Анхола») */
export type ReadingVoteStatus = "want_to_read" | "reading" | "read";

export interface BookCommentAuthor {
  id: number;
  username: string;
  avatarUrl: string | null;
}

export interface BookComment {
  id: number;
  content: string;
  likesCount: number;
  editedAt: string | null;
  createdAt: string;
  parentId?: number | null;
  isDeleted?: boolean;
  user: BookCommentAuthor;
}

export interface BookPageCommentList {
  items: BookComment[];
  total: number;
}

export type CharacterRole =
  "protagonist" | "antagonist" | "supporting" | "minor";

export interface BookCharacterRelationView {
  targetCharacterId: number;
  targetName: string;
  label: string;
}

export interface BookCharacterOtherBook {
  id: number;
  slug: string;
  title: string;
}

export interface BookCharacterView {
  id: number;
  characterId: number;
  slug: string;
  name: string;
  aliases: string[];
  universeSlug: string | null;
  role: CharacterRole;
  summary: string;
  /** Цитата персонажа (опционально; старые ответы могут её не содержать) */
  quote?: string | null;
  traits: string[];
  relations: BookCharacterRelationView[];
  otherBooks: BookCharacterOtherBook[];
}

/** Место книги в своём тир-листе пользователя */
export interface BookPageTierListMembership {
  tierListId: string;
  title: string;
  slug: string | null;
  isPublic: boolean;
  /** Лежит ли книга в этом списке (false — список есть, книги в нём нет) */
  isInList: boolean;
  /** Ряд, в который поставлена книга; null — «Без ряда» */
  tierId: number | null;
  tierTitle: string | null;
  tierColor: string | null;
}

/** Публичный тир-лист с этой книгой — карточка раздела «Встречается в тир-листах». */
export interface BookPageTierList {
  id: string;
  slug: string | null;
  title: string;
  isPublic: boolean;
  authorUsername: string;
  coverImageUrl?: string | null;
  likesCount: number;
  booksCount: number;
  /** Количество комментариев показываем, только если бэкенд его отдал */
  commentsCount?: number;
  publishedAt?: string | null;
  /** Ряд, в который поставлена именно эта книга; null — «Без ряда» */
  bookTier: { title: string; color: string } | null;
}

/** Полный ответ GET /api/books/:slug */
export interface BookPageData {
  book: {
    id: number;
    slug: string | null;
    title: string;
    author: string | null;
    coverImageUrl: string;
    ogImageUrl: string | null;
    animatedCoverUrl?: string | null;
    description: string | null;
    genre: string | null;
    tags: string[];
    status: string;
    rating: number | null;
    likesCount: number;
    publishedYear: number | null;
    pageCount: number | null;
    ageRating: string | null;
    authorLinks?: { position: number; slug: string | null }[];
    editorialInfo?: {
      authorNames?: string[];
      originalTitle?: string | null; unofficialTitle?: boolean; alternateTitles?: string[]; anonymous?: boolean;
      serialYears?: string | null; firstVolumeYear?: number | null; contents?: { title: string; year?: number | null }[];
      seriesName?: string; seriesType?: string | null; originalSeriesName?: string | null;
      edition: { year?: number | null; publisher?: string | null; translators?: string[]; illustrators?: string[]; compilers?: string[] };
    } | null;
    isbn: string | null;
    seriesOrder?: number | null;
    seriesRole?: SeriesRole | null;
    contextChain: BookContextChainItem[] | null;
    readingGuide: ReadingGuide | null;
    readingProfile: ReadingProfile | null;
    /** Смысловые блоки; optional для совместимости со старыми ответами/фикстурами */
    bookInsights?: BookInsights | null;
    /** Накопительные голоса по статусам чтения (опционально для старых фикстур) */
    readingStatusCounts?: ReadingStatusCounts;

    /** Внешний рейтинг площадок (§3.3); нет данных — строку не показываем */
    externalRating?: ExternalRatingSummary | null;
  };
  author: { id: number; name: string; slug: string | null } | null;
  series?: { id: number; name: string; slug: string } | null;
  tierLists: BookPageTierList[];
  collections: {
    id: number; slug: string; title: string; type: string;
    coverImageUrl: string; booksCount: number;
  }[];
  celebrities: {
    id: number; slug: string; name: string; photoUrl: string; category: string;
    focalX?: number; focalY?: number;
  }[];
  similarBooks: BookCard[];
  /** До четырёх других книг автора в порядке §7 */
  otherBooksByAuthor: AuthorBookCard[];
  /** Всего других книг автора — показывать «Все книги автора →», если больше четырёх */
  otherBooksByAuthorTotal?: number;
  /**
   * Свои тир-листы пользователя и место этой книги в каждом из них
   * (меню «В тир-лист» / «В тир-листах: N»). Пустой массив для гостя.
   * `tierId === null` — «Без ряда».
   */
  myTierListMemberships?: BookPageTierListMembership[];
  comments: BookPageCommentList;
  userLike: boolean;
  characters?: BookCharacterView[];
}

export interface LikeToggleResult {
  liked: boolean;
  likesCount: number;
}

export interface BookPlacementResult {
  placement: { bookId: number; tierId: number | null; rank: number } | null;
}

/** Страница книги. null — 404 (draft или не существует). */
export async function getBook(slug: string): Promise<BookPageData | null> {
  try {
    return await apiClient.get<BookPageData>(`/books/${slug}`);
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

/** Комментарии книги (пагинация offset/limit, newest first). */
export async function getBookComments(
  slug: string,
  offset: number,
  limit = 10,
): Promise<BookPageCommentList> {
  return apiClient.get<BookPageCommentList>(`/books/${slug}/comments`, {
    offset,
    limit,
  });
}

/** Создать комментарий (auth). parentId — для ответов на комментарии. */
export async function createBookComment(
  slug: string,
  content: string,
  parentId?: number,
): Promise<{ comment: BookComment }> {
  return apiClient.post<{ comment: BookComment }>(`/books/${slug}/comments`, {
    content,
    ...(parentId !== undefined ? { parentId } : {}),
  });
}

/** Редактировать свой комментарий (или админ). */
export async function updateBookComment(
  slug: string,
  commentId: number,
  content: string,
): Promise<{ comment: BookComment }> {
  return apiClient.patch<{ comment: BookComment }>(
    `/books/${slug}/comments/${commentId}`,
    { content },
  );
}

/** Удалить комментарий (свой или admin/moderator). */
export async function deleteBookComment(
  slug: string,
  commentId: number,
): Promise<{ success: boolean; softDeleted?: boolean }> {
  return apiClient.delete(`/books/${slug}/comments/${commentId}`);
}

/** Лайк/анлайк комментария (auth). Нельзя лайкнуть свой. */
export async function toggleBookCommentLike(
  slug: string,
  commentId: number,
): Promise<LikeToggleResult> {
  return apiClient.post<LikeToggleResult>(
    `/books/${slug}/comments/${commentId}/like`,
  );
}

/** Лайк/анлайк книги (auth). */
export async function toggleBookLike(slug: string): Promise<LikeToggleResult> {
  return apiClient.post<LikeToggleResult>(`/books/${slug}/like`);
}

/** Добавить книгу в тир-лист пользователя (auth). */
export async function addBookToTierList(
  slug: string,
  tierListId: string,
): Promise<BookPlacementResult> {
  return apiClient.post<BookPlacementResult>(`/books/${slug}/tier-lists`, {
    tierListId,
  });
}

/** Голос за статус чтения (страница книги). Для гостя передаётся guestToken. */
export async function castReadingStatusVote(
  bookRef: string,
  status: ReadingVoteStatus,
  guestToken?: string,
): Promise<{ counts: ReadingStatusCounts }> {
  return apiClient.post<{ counts: ReadingStatusCounts }>(
    `/books/${encodeURIComponent(bookRef)}/reading-status`,
    {
      status,
      ...(guestToken ? { guestToken } : {}),
    },
  );
}

/** Перенести гостевые голоса в аккаунт после входа (auth). */
export async function claimGuestReadingVotes(
  guestToken: string,
): Promise<{ moved: number }> {
  return apiClient.post<{ moved: number }>("/books/reading-votes/claim-guest", {
    guestToken,
  });
}

/** Книга в блоке «Тренды недели» на /rankings */
export interface TrendingBook {
  id: number;
  slug: string | null;
  title: string;
  author: string | null;
  coverImageUrl: string;
}

/** Получить трендовые книги (admin отмечает через isTrending) */
export async function getTrendingBooks(): Promise<TrendingBook[]> {
  const { books } = await apiClient.get<{ books: TrendingBook[] }>(
    "/books/trending",
  );
  return books;
}

/** Компактная карточка для каталог-поиска */
export interface CatalogBook {
  id: number;
  title: string;
  author: string | null;
  slug: string | null;
  coverImageUrl: string;
  rating: number | null;
}

/** Публичный поиск по каталогу книг (без авторизации) */
export async function searchCatalogBooks(
  query: string,
  limit = 10,
): Promise<CatalogBook[]> {
  if (!query || query.trim().length < 2) return [];
  const result = await apiClient.get<{ books: CatalogBook[] }>(
    "/books/catalog-search",
    { q: query.trim(), limit },
  );
  return result.books;
}

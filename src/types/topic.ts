// Типы ответа GET /api/topics/:categoryId (новые поля books/insights/stats).
// Зеркалят экспорты backend/src/modules/collections/topic.service.ts —
// держать синхронно (бэкенд shared/types не импортирует из-за rootDir).
import type { CollectionItem } from "@/types/collection";

export interface TopicBookStats {
  votes: number;
  overall: number | null;
  stddev: number | null;
  /** ровно 5 корзин: [9–10, 7–8, 5–6, 3–4, 0–2] */
  histogram: number[];
  readers: number;
  shelved: number;
  dropped: number;
}

/** Настроение книги топика по шести осям Книжного ДНК (0–100). */
export interface TopicMoodAxes {
  storyFocus: number;
  emotionalWeight: number;
  pace: number;
  darkness: number;
  scope: number;
  complexity: number;
}

export interface TopicBook {
  id: number;
  slug: string | null;
  title: string;
  author: string | null;
  authorRef: { name: string; slug: string } | null;
  series: { name: string; slug: string } | null;
  coverImageUrl: string;
  publishedYear: number | null;
  tags: string[];
  editorialRating: number | null;
  collectionsCount: number;
  mood: TopicMoodAxes | null;
  stats: TopicBookStats;
}

export interface TopicAuthor {
  name: string;
  slug: string;
  booksCount: number;
}

export interface TopicInsights {
  topBookIds: number[];
  controversialId: number | null;
  underratedId: number | null;
  mostDroppedId: number | null;
  authors: TopicAuthor[];
  totalVotes: number;
}

/** Новые поля необязательные: фронт работает и со старым бэкендом без них */
export interface TopicResponse {
  data: CollectionItem[];
  meta: { totalItems: number };
  books?: TopicBook[];
  insights?: TopicInsights;
  stats?: { collections: number; books: number };
}

import type { ExternalRatingSummary } from '../../modules/books/externalRating.js';
import type { EditorialPayload } from '../../modules/admin-books/editorialDraft.schema.js';

/** Видимость задаёт редактор, а не заключение проверки №7. */
export function publicationFacts(data: EditorialPayload) {
  return (data.contextChain ?? []).filter(item => !item.hidden && (item.title?.trim() || item.text?.trim()));
}

export interface PublicationNotice { message: string; path?: string }
export interface PublicationCharacterMatch {
  key: string;
  position: number;
  name: string;
  summary: string;
  universeSlug: string | null;
  automaticId: number | null;
  candidates: {
    id: number; name: string; universeSlug: string | null; match: 'name' | 'alias';
    otherAuthor: boolean; otherSeries: boolean; bookCount: number;
    books: { title: string; author: string | null; series: string | null }[];
  }[];
}
export interface PublicationPreview {
  notices: PublicationNotice[];
  slugOwners?: number[];
  series?: { name: string; slug: string; author: { id: number; name: string } | null } | null;
  guide: boolean; dna: boolean; facts: number; quotes: number; excludedFacts: string[];
  insights: number; characters: number; relations: number;
  characterMatches?: PublicationCharacterMatch[];
}

export interface PublicationCandidate {
  id: number; title: string; author: string | null; publishedYear: number | null; coverImageUrl: string;
  status: string; slug: string | null; canSeparate: boolean; hasDraft: boolean; conflicts: string[];
  rating?: ExternalRatingSummary | null;
}
export type PublicationResult =
  | { status: 'review'; token: string; warnings: string[]; current: PublicationCandidate; duplicates: PublicationCandidate[]; preview?: PublicationPreview }
  | { status: 'published'; bookId: number; slug: string; version: number; warnings: string[]; affectedTierListIds: string[] };

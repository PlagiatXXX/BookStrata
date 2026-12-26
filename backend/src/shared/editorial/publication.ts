export interface PublicationCandidate {
  id: number; title: string; author: string | null; publishedYear: number | null; coverImageUrl: string;
  status: string; slug: string | null; canSeparate: boolean; hasDraft: boolean; conflicts: string[];
}
export type PublicationResult =
  | { status: 'review'; token: string; warnings: string[]; current: PublicationCandidate; duplicates: PublicationCandidate[] }
  | { status: 'published'; bookId: number; slug: string; version: number; warnings: string[]; affectedTierListIds: string[] };

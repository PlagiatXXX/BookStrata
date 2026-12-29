export type Confidence = 'high' | 'medium' | 'low';
export type Decision = 'pending' | 'confirmed' | 'dismissed';

export interface RegistryImport {
  id: number;
  importedAt: string;
  active: number;
  added: number;
  changed: number;
  removed: number;
  checked: number;
  newMatches: number;
}

export interface RegistrySummary {
  history: RegistryImport[];
  pendingHigh: number;
  flaggedBookIds: number[];
}

export interface RegistryMatch {
  id: number;
  number: number;
  material: string;
  confidence: Confidence;
  reason: string;
  decision: Decision;
  version: number;
  book: {
    id: number;
    title: string;
    author: string | null;
    status: 'published' | 'draft';
    coverImageUrl: string;
    shelves: number;
    tierLists: number;
  };
}

export interface RegistryFilters {
  decision?: Decision;
  confidence?: Confidence;
  offset: number;
  limit: number;
}

export interface RegistryMatchPage {
  items: RegistryMatch[];
  total: number;
}

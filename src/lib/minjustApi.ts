import type { Decision, RegistryFilters, RegistryImport, RegistryMatchPage, RegistrySummary } from '../../backend/src/shared/minjust';
import { apiClient } from './api-client';

export type { Confidence, Decision, RegistryFilters, RegistryImport, RegistryMatch } from '../../backend/src/shared/minjust';
export type MatchDecision = { id: number; version: number; decision: Decision };

const base = '/admin/minjust';

export function getRegistrySummary() {
  return apiClient.get<RegistrySummary>(`${base}/summary`);
}

export function importRegistryCsv(file: File) {
  return apiClient.post<RegistryImport>(`${base}/import`, file.slice(0, file.size, 'text/csv'));
}

export function getRegistryMatches(filters: RegistryFilters) {
  return apiClient.get<RegistryMatchPage>(`${base}/matches`, { ...filters });
}

export function decideRegistryMatch({ id, version, decision }: MatchDecision) {
  return apiClient.patch<{ ok: true }>(`${base}/matches/${id}`, { decision, version });
}

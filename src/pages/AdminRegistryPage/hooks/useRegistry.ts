import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  decideRegistryMatch, getRegistryMatches, getRegistrySummary, importRegistryCsv,
  type MatchDecision, type RegistryFilters,
} from '@/lib/minjustApi';

const registryKey = ['admin-minjust'] as const;
const queryOptions = { refetchInterval: 15_000, retry: 1, gcTime: 0 };

export function useRegistrySummary(enabled: boolean) {
  return useQuery({
    ...queryOptions, queryKey: [...registryKey, 'summary'], queryFn: () => getRegistrySummary(), enabled,
  });
}

export function useRegistryImport() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => importRegistryCsv(file),
    gcTime: 0, retry: false, networkMode: 'always',
    onSuccess: () => client.invalidateQueries({ queryKey: registryKey }),
  });
}

export function useRegistryQueue(filters: RegistryFilters) {
  const client = useQueryClient();
  const matches = useQuery({
    ...queryOptions, queryKey: [...registryKey, 'matches', filters], queryFn: () => getRegistryMatches(filters),
  });
  const decision = useMutation({
    mutationFn: (change: MatchDecision) => decideRegistryMatch(change),
    retry: false, networkMode: 'always',
    // В том числе при 409: решение из другой вкладки уже могло изменить очередь.
    onSettled: () => client.invalidateQueries({ queryKey: registryKey }),
  });
  return { matches, decision };
}

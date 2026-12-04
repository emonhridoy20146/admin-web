import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import { newIdempotencyKey } from '@/shared/api/client';
import type { components } from '@/shared/api/schema';

type S = components['schemas'];
export type MfCollection = S['MfCollection'];
const K = 'mf-collections';

export interface CollectionFilters { from?: string; to?: string; method?: string; status?: string; flag?: string }
export const useCollections = (f: CollectionFilters) =>
  useQuery({ queryKey: [K, 'list', f], queryFn: () => unwrapMf(mfApi.GET('/mf/collections', { params: { query: { ...f, limit: 100 } as never } })) });
export const useConflicts = () =>
  useQuery({ queryKey: [K, 'conflicts'], queryFn: () => unwrapMf(mfApi.GET('/mf/collections/conflicts', { params: { query: { limit: 100 } as never } })) });

export function useCollectionMutations() {
  const qc = useQueryClient();
  const done = () => {
    void qc.invalidateQueries({ queryKey: [K] });
    void qc.invalidateQueries({ queryKey: ['mf-loans'] });
    void qc.invalidateQueries({ queryKey: ['mf-customers'] });
  };
  return {
    // Money actions are not optimistic (CLAUDE.md §2.6): the lists show the server's answer.
    void: useMutation({
      mutationFn: ({ id, reason }: { id: string; reason: string }) => unwrapMf(mfApi.POST('/mf/collections/{id}/void', { params: { path: { id }, header: { 'Idempotency-Key': newIdempotencyKey() } }, body: { reason } })),
      onSuccess: done,
    }),
    resolve: useMutation({
      mutationFn: ({ id, body }: { id: string; body: S['MfCollectionResolve'] }) => unwrapMf(mfApi.POST('/mf/collections/{id}/resolve', { params: { path: { id }, header: { 'Idempotency-Key': newIdempotencyKey() } }, body })),
      onSuccess: done,
    }),
  };
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import type { components } from '@/shared/api/schema';

export type MfPlace = components['schemas']['MfPlace'];
const K = 'mf-places';

export const usePlaces = (q = '') =>
  useQuery({ queryKey: [K, q], staleTime: 30_000, queryFn: () => unwrapMf(mfApi.GET('/mf/places', { params: { query: q ? { q } : {} } })) });

export function usePlaceMutations() {
  const qc = useQueryClient();
  const done = () => void qc.invalidateQueries({ queryKey: [K] });
  return {
    create: useMutation({ mutationFn: (body: components['schemas']['MfPlaceCreate']) => unwrapMf(mfApi.POST('/mf/places', { body })), onSuccess: done }),
    edit: useMutation({ mutationFn: ({ id, body }: { id: string; body: components['schemas']['MfPlacePatch'] }) => unwrapMf(mfApi.PATCH('/mf/places/{id}', { params: { path: { id } }, body })), onSuccess: done }),
    remove: useMutation({ mutationFn: ({ id, reason }: { id: string; reason?: string }) => unwrapMf(mfApi.DELETE('/mf/places/{id}', { params: { path: { id }, query: reason ? { reason } : {} } })), onSuccess: done }),
  };
}

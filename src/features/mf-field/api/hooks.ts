import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import { newIdempotencyKey } from '@/shared/api/client';
import type { components } from '@/shared/api/schema';

type S = components['schemas'];
export type MfVisit = S['MfVisit'];
export type MfPromise = S['MfPromise'];
export type MfPinProposal = S['MfPinProposal'];
const K = 'mf-field';

export interface VisitFilters { from?: string; to?: string; outcome?: string }
export const useVisits = (f: VisitFilters) =>
  useQuery({ queryKey: [K, 'visits', f], queryFn: () => unwrapMf(mfApi.GET('/mf/visits', { params: { query: { ...f, limit: 100 } as never } })) });

export interface PromiseFilters { status?: string; withoutFollowUp?: boolean }
export const usePromises = (f: PromiseFilters) =>
  useQuery({ queryKey: [K, 'promises', f], queryFn: () => unwrapMf(mfApi.GET('/mf/promises', { params: { query: { ...f, limit: 100 } as never } })) });

export const usePendingPins = () =>
  useQuery({ queryKey: [K, 'pins'], queryFn: () => unwrapMf(mfApi.GET('/mf/pin-proposals', { params: { query: { status: 'pending' } as never } })) });

export function usePinDecision() {
  const qc = useQueryClient();
  return useMutation({
    // Not optimistic: the queue shows the server's answer; one key per decision.
    mutationFn: ({ id, decision, reason }: { id: string; decision: 'approve' | 'reject'; reason?: string }) =>
      unwrapMf(mfApi.POST('/mf/pin-proposals/{id}/decision', { params: { path: { id }, header: { 'Idempotency-Key': newIdempotencyKey() } } as never, body: { decision, ...(reason ? { reason } : {}) } })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: [K] }); void qc.invalidateQueries({ queryKey: ['mf-customers'] }); },
  });
}

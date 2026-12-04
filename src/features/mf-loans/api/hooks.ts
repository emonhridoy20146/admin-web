import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import { newIdempotencyKey } from '@/shared/api/client';
import type { components } from '@/shared/api/schema';

type S = components['schemas'];
export type MfLoanDetail = S['MfLoanDetail'];
const K = 'mf-loans';

export interface LoanFilters { q?: string; branchId?: string; status?: string; maturedUnpaid?: boolean; dueToday?: boolean; overdue?: boolean }
export const useLoans = (f: LoanFilters) =>
  useQuery({ queryKey: [K, 'list', f], queryFn: () => unwrapMf(mfApi.GET('/mf/loans', { params: { query: { ...f, limit: 100 } as never } })) });
export const useLoan = (id: string | null) =>
  useQuery({ queryKey: [K, 'one', id], enabled: !!id, queryFn: () => unwrapMf(mfApi.GET('/mf/loans/{id}', { params: { path: { id: id! } } })) });

export function useLoanMutations() {
  const qc = useQueryClient();
  const done = () => {
    void qc.invalidateQueries({ queryKey: [K] });
    void qc.invalidateQueries({ queryKey: ['mf-customers'] });
  };
  return {
    // Money actions are not optimistic (CLAUDE.md §2.6): the page shows the server's answer. One key per dialog opening.
    adjust: useMutation({
      mutationFn: ({ id, body, key }: { id: string; body: S['MfAdjustmentCreate']; key: string }) =>
        unwrapMf(mfApi.POST('/mf/loans/{id}/adjustments', { params: { path: { id }, header: { 'Idempotency-Key': key } }, body })),
      onSuccess: done,
    }),
    status: useMutation({
      mutationFn: ({ id, action, reason }: { id: string; action: 'close' | 'write-off' | 'cancel' | 'reopen'; reason: string }) =>
        unwrapMf(
          action === 'close' ? mfApi.POST('/mf/loans/{id}/close', { params: { path: { id } }, body: { reason } })
          : action === 'write-off' ? mfApi.POST('/mf/loans/{id}/write-off', { params: { path: { id } }, body: { reason } })
          : action === 'cancel' ? mfApi.POST('/mf/loans/{id}/cancel', { params: { path: { id } }, body: { reason } })
          : mfApi.POST('/mf/loans/{id}/reopen', { params: { path: { id } }, body: { reason } }),
        ),
      onSuccess: done,
    }),
  };
}
export { newIdempotencyKey };

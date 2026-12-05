import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import { newIdempotencyKey } from '@/shared/api/client';

/** The office leave queue (field-api 1.73.0: person, branch, days, the year's approved days, counts per status). */
const K = 'mf-attendance';
type Name = { bn?: string; en?: string } | null | undefined;
export interface LeaveRow {
  id: string;
  userId: string;
  from: string;
  to: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  reason?: string;
  days?: number;
  user?: { id: string; name?: Name; employeeCode?: string };
  branch?: { id: string; code: string };
  approvedDaysThisYear?: number;
  annualDays?: number | null;
  createdAt?: string;
  decidedAt?: string;
  decisionReason?: string;
}
export interface LeaveFilters { status?: string; userId?: string; branchId?: string; from?: string; to?: string }

const clean = (q: LeaveFilters) => Object.fromEntries(Object.entries(q as Record<string, unknown>).filter(([, v]) => v !== undefined && v !== '' && v !== null));

export const useLeaveQueue = (f: LeaveFilters) =>
  useQuery({
    queryKey: [K, 'leave', f],
    placeholderData: keepPreviousData,
    queryFn: () => unwrapMf((mfApi as never as { GET: (p: string, o: unknown) => Promise<{ data?: { items: LeaveRow[]; counts?: Record<string, number> }; error?: unknown; response: Response }> }).GET('/mf/leave-requests', { params: { query: clean(f) } })),
  });

export function useLeaveDecide() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision, reason }: { id: string; decision: 'approve' | 'reject'; reason?: string }) =>
      unwrapMf(mfApi.POST('/mf/leave-requests/{id}/decision', { params: { path: { id }, header: { 'Idempotency-Key': newIdempotencyKey() } } as never, body: { decision, ...(reason ? { reason } : {}) } as never })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: [K] }); },
  });
}

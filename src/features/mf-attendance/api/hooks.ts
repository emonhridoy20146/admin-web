import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import { newIdempotencyKey } from '@/shared/api/client';
import type { components } from '@/shared/api/schema';

export type MfAttendanceDay = components['schemas']['MfAttendanceDay'];
export type MfLeaveRequest = components['schemas']['MfLeaveRequest'];
const K = 'mf-attendance';

export const useDays = (date: string) =>
  useQuery({ queryKey: [K, 'days', date], queryFn: () => unwrapMf(mfApi.GET('/mf/attendance/days', { params: { query: { date } as never } })) });

/** id → name and code of the MF staff, so the pages show a person and not an id. Same keys as Microfinance → Users (`mf.user.view`). */
export function useStaffNames() {
  const q = useQuery({ queryKey: [K, 'staff-names'], staleTime: 60_000, queryFn: () => unwrapMf(mfApi.GET('/mf/users', { params: { query: { limit: 100 } as never } })) });
  const map = new Map<string, { name?: { bn?: string; en?: string }; code?: string }>();
  for (const u of (q.data?.items ?? []) as { id: string; name?: { bn?: string; en?: string }; employeeCode?: string }[]) map.set(u.id, { name: u.name, code: u.employeeCode });
  return map;
}

export interface FieldStaff { id: string; name?: { bn?: string; en?: string }; code?: string }
/** The active field staff (the only people who clock in), for the day and month views. */
export function useFieldStaff() {
  const q = useQuery({ queryKey: [K, 'field-staff'], staleTime: 60_000, queryFn: () => unwrapMf(mfApi.GET('/mf/users', { params: { query: { role: 'mf_field_staff', limit: 100 } as never } })) });
  const list: FieldStaff[] = ((q.data?.items ?? []) as { id: string; name?: { bn?: string; en?: string }; employeeCode?: string; active?: boolean }[])
    .filter((u) => u.active !== false)
    .map((u) => ({ id: u.id, name: u.name, code: u.employeeCode }));
  return { list, isLoading: q.isLoading, error: q.error };
}

/** The days of a range (a month) of everyone in scope. */
export const useDaysRange = (from: string, to: string) =>
  useQuery({ queryKey: [K, 'range', from, to], queryFn: () => unwrapMf(mfApi.GET('/mf/attendance/days', { params: { query: { from, to } as never } })) });

/** Adds a missing punch (the original events stay; the correction is audited with its reason). */
export function useCorrection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { userId: string; date: string; type: string; at: string; reason: string }) =>
      unwrapMf(mfApi.POST('/mf/attendance/corrections', { params: { header: { 'Idempotency-Key': newIdempotencyKey() } } as never, body: b as never })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: [K] }); },
  });
}

export const useLeaves = () =>
  useQuery({ queryKey: [K, 'leave'], queryFn: () => unwrapMf(mfApi.GET('/mf/leave-requests', {})) });

export const useLatest = () =>
  useQuery({ queryKey: [K, 'latest'], refetchInterval: 30_000, queryFn: () => unwrapMf(mfApi.GET('/mf/location/latest', { params: { query: {} as never } })) });

export function useOverride() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, date, status, reason }: { userId: string; date: string; status: string; reason: string }) =>
      unwrapMf(mfApi.PUT('/mf/attendance/days/{userId}/{date}/override', { params: { path: { userId, date }, header: { 'Idempotency-Key': newIdempotencyKey() } } as never, body: { status, reason } as never })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: [K] }); },
  });
}

export function useLeaveDecision() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision, reason }: { id: string; decision: 'approve' | 'reject'; reason?: string }) =>
      unwrapMf(mfApi.POST('/mf/leave-requests/{id}/decision', { params: { path: { id }, header: { 'Idempotency-Key': newIdempotencyKey() } } as never, body: { decision, ...(reason ? { reason } : {}) } as never })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: [K] }); },
  });
}

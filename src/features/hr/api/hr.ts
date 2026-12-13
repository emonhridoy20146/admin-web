import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchAllUsers } from '@/shared/api/all-users';
import { create } from 'zustand';
import { api, unwrap } from '@/shared/api/client';
import { useSession } from '@/shared/auth/session';
import { useBranchId } from '@/shared/lib/ui-store';
import { isHrOff, isNotLinked, type HrPayslips, type RulesBody, type TargetBody } from '../model/hr';

/**
 * FR-W-081: whether field-api answered 403 FEATURE_DISABLED (setting `erp.hrSync` off). Learned from any HR answer,
 * forgotten on the next successful one; never stored anywhere but memory.
 */
export const useHrSwitch = create<{ off: boolean; set: (off: boolean) => void }>((set) => ({ off: false, set: (off) => set({ off }) }));

async function hr<T>(p: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  try {
    const r = await unwrap(p);
    if (useHrSwitch.getState().off) useHrSwitch.getState().set(false);
    return r;
  } catch (e) {
    if (isHrOff(e)) useHrSwitch.getState().set(true);
    throw e;
  }
}

const STALE = 60_000;

export function useHrAttendance(userId: string | null, month: string, enabled = true) {
  return useQuery({
    queryKey: ['hr', 'attendance', { userId, month }],
    queryFn: () => hr(api.GET('/hr/users/{id}/attendance', { params: { path: { id: userId! }, query: { month } } })),
    enabled: !!userId && enabled,
    placeholderData: keepPreviousData,
    staleTime: STALE,
  });
}

export function useHrPayslips(userId: string | null, month: string, enabled = true) {
  return useQuery({
    queryKey: ['hr', 'payslips', { userId, month }],
    queryFn: () => hr(api.GET('/users/{id}/payslips', { params: { path: { id: userId! }, query: { month } } })),
    enabled: !!userId && enabled,
    placeholderData: keepPreviousData,
    staleTime: STALE,
  });
}

export function useHrPerformance(userId: string | null, month: string, enabled = true) {
  return useQuery({
    queryKey: ['hr', 'performance', { userId, month }],
    queryFn: () => hr(api.GET('/hr/users/{id}/performance', { params: { path: { id: userId! }, query: { month } } })),
    enabled: !!userId && enabled,
    placeholderData: keepPreviousData,
    staleTime: STALE,
  });
}

export function useHrRules(userId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['hr', 'rules', { userId }],
    queryFn: () => hr(api.GET('/hr/users/{id}/rules', { params: { path: { id: userId! } } })),
    enabled: !!userId && enabled,
    staleTime: STALE,
  });
}

export function useHrSettings(enabled = true) {
  return useQuery({
    queryKey: ['hr', 'settings', {}],
    queryFn: () => hr(api.GET('/hr/settings', {})),
    enabled,
    staleTime: 5 * 60_000,
  });
}

/** The person's branch (for "branch rule" next to their own rule). */
export function useHrUser(userId: string | null) {
  return useQuery({
    queryKey: ['hr', 'user', { userId }],
    queryFn: () => unwrap(api.GET('/users/{id}', { params: { path: { id: userId! } } })),
    enabled: !!userId,
    staleTime: 5 * 60_000,
  });
}

export function useHrDataQuality() {
  const branchId = useBranchId();
  return useQuery({
    queryKey: ['hr', 'data-quality', { branchId }],
    queryFn: () => hr(api.GET('/hr/data-quality', { params: { query: { branchId } } })),
    placeholderData: keepPreviousData,
    staleTime: STALE,
  });
}

/** Active field staff of the selected branch (the team views read each person's ERP answer). */
export function useHrStaff() {
  const branchId = useBranchId();
  return useQuery({
    queryKey: ['hr', 'staff', { branchId }],
    queryFn: () => fetchAllUsers({ branchId, role: 'field_staff', active: true }),
    staleTime: 5 * 60_000,
  });
}

type Per<T> = { data: T | undefined; error: unknown; isLoading: boolean };
/**
 * FR-HR-012 (contract 1.62.0): the team's ERP month in ONE request (one ERP call on field-api's side), with the field
 * month next to it. Under the `['hr', 'performance']` prefix, so saving a person's target refreshes it.
 */
export function useHrTeamPerformance(month: string) {
  const branchId = useBranchId();
  return useQuery({
    queryKey: ['hr', 'performance', { team: true, branchId, month }],
    queryFn: () => hr(api.GET('/hr/performance', { params: { query: { branchId, month } } })),
    placeholderData: keepPreviousData,
    staleTime: STALE,
  });
}
/**
 * ADR-W38: field-api has no team-wide payslip list yet (GET /hr/payroll comes in 1.99.0), so the payroll view reads
 * each person's month (≤ 100 staff of the branch, cached by field-api for `erp.hrCacheMin`).
 */
export function useTeamPayslips(userIds: string[], month: string): Per<HrPayslips>[] {
  return useQueries({
    queries: userIds.map((id) => ({
      queryKey: ['hr', 'payslips', { userId: id, month }],
      queryFn: () => hr(api.GET('/users/{id}/payslips', { params: { path: { id }, query: { month } } })),
      staleTime: STALE,
    })),
  });
}

/** Not optimistic: target totals are money figures and wait for the server (CLAUDE.md §2.6). */
export function useSetHrTarget(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: TargetBody) => hr(api.PUT('/hr/users/{id}/target', { params: { path: { id: userId } }, body })),
    onSuccess: (data, body) => {
      qc.setQueryData(['hr', 'performance', { userId, month: body.month }], data);
      void qc.invalidateQueries({ queryKey: ['hr', 'performance'] });
    },
  });
}

export function useSetHrRules(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: RulesBody) => hr(api.PUT('/hr/users/{id}/rules', { params: { path: { id: userId } }, body })),
    onSuccess: (data) => {
      qc.setQueryData(['hr', 'rules', { userId }], data);
      // the ERP recounts the month with the new shift / off days
      void qc.invalidateQueries({ queryKey: ['hr', 'attendance'] });
      void qc.invalidateQueries({ queryKey: ['hr', 'settings'] });
    },
  });
}

export function useIsSuperAdmin() {
  return useSession((s) => s.user?.role === 'super_admin');
}

export { isNotLinked };

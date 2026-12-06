/**
 * Queries of the Ashar Alo dashboard. Everything is composed on the client from the MF endpoints that exist
 * (`/mf/dashboard/overview`, `/mf/reports/*`, customers, attendance, tracking, inbox); the server scopes every answer to
 * the branches of the signed-in user, `branchId` only narrows it. Local types: the generated ones lack some shapes.
 */
import { useQueries, useQuery } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import type { AgeingRow } from '../model/dashboard';
import { PAY_STATES } from '../model/dashboard';

const K = 'mf-dash';
type Q = Record<string, string | number | boolean | undefined>;
// the generated client types every path; these reads use paths and queries typed loosely on purpose (local casts)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const get = async <T,>(path: string, query: Q = {}): Promise<T> => (await unwrapMf((mfApi as any).GET(path, { params: { query } }))) as T;
const clean = (q: Q): Q => Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== ''));

export interface DashOverview { date: string; collections: { todayPoisha: number; count: number }; portfolio: { outstandingPoisha: number; loans: number }; promises: { brokenCount: number }; pinsWaiting: number; conflicts: number }
export interface Named { bn?: string; en?: string }
export interface PortfolioDash { totals: { loans: number; outstandingPoisha: number; principalPoisha: number }; branches: { branchId: string; name?: Named | null; loans: number; outstandingPoisha: number }[]; ageing?: AgeingRow[] }
export interface CollItem { key: string; name?: Named | string | null; count: number; totalPoisha: number }
export interface CollReport { from: string; to: string; groupBy: string; totals: { count: number; totalPoisha: number }; items: CollItem[] }
export interface PromisesReport { month: string; rows: { status: string; count: number; promisedPoisha: number; paidPoisha: number }[]; totals: { count: number; promisedPoisha: number; paidPoisha: number } }
export interface CustomerRow { id: string; name?: Named; code?: string; branch?: { code?: string }; payState?: string; totals?: { arrearsPoisha?: number; daysOverdue?: number; outstandingPoisha?: number } }
export interface TrackItem { userId: string; name?: Named; employeeCode?: string; state?: string; issues?: string[] }
export interface InboxRow { id: string; type: string; severity: string; title?: string; link?: string }

const branch = (branchId?: string) => ({ branchId: branchId || undefined });

export const useDashOverview = (branchId?: string) =>
  useQuery({ queryKey: [K, 'overview', branchId ?? ''], refetchInterval: 120_000, queryFn: () => get<DashOverview>('/mf/dashboard/overview', clean(branch(branchId))) });

export const useDashPortfolio = (branchId?: string) =>
  useQuery({ queryKey: [K, 'portfolio', branchId ?? ''], queryFn: () => get<PortfolioDash>('/mf/reports/portfolio', clean(branch(branchId))) });

/** One request: per-day collections of the previous month and the last 60 days (period independent, so a period change does not refetch). */
export const useDaySeries = (range: { from: string; to: string }, branchId?: string) =>
  useQuery({ queryKey: [K, 'days', range, branchId ?? ''], staleTime: 60_000, queryFn: () => get<CollReport>('/mf/reports/collections', clean({ groupBy: 'day', ...range, ...branch(branchId) })) });

export const useCollectionsBy = (groupBy: 'method' | 'staff', range: { from: string; to: string }, branchId?: string) =>
  useQuery({ queryKey: [K, 'by', groupBy, range, branchId ?? ''], queryFn: () => get<CollReport>('/mf/reports/collections', clean({ groupBy, ...range, ...branch(branchId) })) });

export const usePromisesReport = (month: string, branchId?: string) =>
  useQuery({ queryKey: [K, 'promises', month, branchId ?? ''], queryFn: () => get<PromisesReport>('/mf/reports/promises', clean({ month, ...branch(branchId) })) });

/** Promises due today (flag mf.module.promises, key mf.promise.view). */
export const usePromisesDueToday = (today: string, branchId: string | undefined, enabled: boolean) =>
  useQuery({ queryKey: [K, 'due-today', today, branchId ?? ''], enabled, queryFn: () => get<{ items: { id: string; status: string }[] }>('/mf/promises', clean({ status: 'open', from: today, to: today, limit: 200, ...branch(branchId) })) });

/** Members per pay state (one row each: only the total counts) and members in arrears (key mf.customer.view). */
export function usePayStateCounts(branchId: string | undefined, enabled: boolean) {
  const base = { includeTotal: true, limit: 1, ...branch(branchId) };
  const results = useQueries({
    queries: [
      ...PAY_STATES.map((s) => ({ queryKey: [K, 'pay', s, branchId ?? ''], enabled, staleTime: 120_000, queryFn: () => get<{ total?: number }>('/mf/customers', clean({ ...base, payState: s})) })),
      { queryKey: [K, 'arrears-members', branchId ?? ''], enabled, staleTime: 120_000, queryFn: () => get<{ total?: number; totals?: { arrearsPoisha?: number } }>('/mf/customers', clean({ ...base, overdue: true})) },
    ],
  });
  const pay = results.slice(0, PAY_STATES.length);
  const arrears = results[PAY_STATES.length]!;
  return {
    isLoading: pay.some((r) => r.isLoading),
    error: pay.find((r) => r.error)?.error ?? null,
    refetch: () => results.forEach((r) => void r.refetch()),
    counts: pay.every((r) => r.data) ? (Object.fromEntries(PAY_STATES.map((s, i) => [s, pay[i]!.data!.total ?? 0])) as Record<string, number>) : null,
    arrearsMembers: arrears.data?.total ?? null,
  };
}

export const useWorstArrears = (branchId: string | undefined, enabled: boolean) =>
  useQuery({ queryKey: [K, 'worst', branchId ?? ''], enabled, queryFn: () => get<{ items: CustomerRow[] }>('/mf/customers', clean({ overdue: true, sort: '-daysOverdue', limit: 5, ...branch(branchId) })) });

export const useAttendanceToday = (date: string, branchId: string | undefined, enabled: boolean) =>
  useQuery({ queryKey: [K, 'att', date, branchId ?? ''], enabled, refetchInterval: 120_000, queryFn: () => get<{ items: { userId: string; status: string; late?: boolean }[] }>('/mf/attendance/days', clean({ date, ...branch(branchId) })) });

/** Active field staff: the denominator of "not started" (key mf.user.view). */
export const useFieldStaffCount = (branchId: string | undefined, enabled: boolean) =>
  useQuery({ queryKey: [K, 'staff', branchId ?? ''], enabled, staleTime: 120_000, queryFn: () => get<{ items: { id: string; active?: boolean; branchIds?: string[] }[] }>('/mf/users', clean({ role: 'mf_field_staff', limit: 100, ...branch(branchId) })) });

export const useLeavePending = (enabled: boolean) =>
  useQuery({ queryKey: [K, 'leave'], enabled, queryFn: () => get<{ items: { id: string; status: string; branchId?: string }[] }>('/mf/leave-requests') });

export const useTrackingStatus = (branchId: string | undefined, enabled: boolean) =>
  useQuery({ queryKey: [K, 'tracking', branchId ?? ''], enabled, refetchInterval: 60_000, queryFn: () => get<{ at: string; items: TrackItem[] }>('/mf/tracking/status', clean(branch(branchId))) });

export const useConflicts = (branchId: string | undefined, enabled: boolean) =>
  useQuery({ queryKey: [K, 'conflicts', branchId ?? ''], enabled, queryFn: () => get<{ items: { id: string; customer?: { name?: Named }; amountPoisha: number; conflictCode?: string; collector?: { name?: Named } }[] }>('/mf/collections', clean({ status: 'conflict', limit: 5, ...branch(branchId) })) });

export const useInboxOpen = (enabled: boolean) =>
  useQuery({ queryKey: [K, 'inbox'], enabled, queryFn: () => get<{ items: InboxRow[] }>('/mf/inbox', { status: 'open', limit: 50 }) });

/** Per branch: counted collections of the period and the arrears of the active loans (only asked for when the user sees several branches). */
export function useBranchComparison(branchIds: string[], range: { from: string; to: string }, enabled: boolean) {
  const colls = useQueries({ queries: branchIds.map((id) => ({ queryKey: [K, 'br-coll', id, range], enabled, queryFn: () => get<CollReport>('/mf/reports/collections', { groupBy: 'method', ...range, branchId: id }) })) });
  const ports = useQueries({ queries: branchIds.map((id) => ({ queryKey: [K, 'br-port', id], enabled, queryFn: () => get<PortfolioDash>('/mf/reports/portfolio', { branchId: id }) })) });
  const rows = branchIds.map((id, i) => ({
    id,
    collectedPoisha: colls[i]?.data?.totals.totalPoisha ?? 0,
    arrearsPoisha: (ports[i]?.data?.ageing ?? []).reduce((s, r) => s + r.arrearsPoisha, 0),
    outstandingPoisha: ports[i]?.data?.totals.outstandingPoisha ?? 0,
  }));
  const all = [...colls, ...ports];
  return { rows, isLoading: enabled && all.some((r) => r.isLoading), error: all.find((r) => r.error)?.error ?? null, refetch: () => all.forEach((r) => void r.refetch()) };
}

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import { newIdempotencyKey } from '@/shared/api/client';

/**
 * Field work of Ashar Alo: promises, visits and pin approvals. Types are written here (not taken from the generated
 * schema) because the office fields came with field-api 1.73.0; the rows follow `docs/openapi.yaml` of that version.
 */
const K = 'mf-field';
type Name = { bn?: string; en?: string } | null | undefined;
export interface PersonRef { id: string; name?: Name; employeeCode?: string }
export interface MemberRef { id: string; name?: Name; code?: string; village?: string }
export interface BranchRef { id: string; code: string; name?: Name }
export interface Page<T> { items: T[]; nextCursor?: string | null }

type Raw<T> = Promise<{ data?: T; error?: unknown; response: Response }>;
const clean = (q?: Record<string, unknown>) => Object.fromEntries(Object.entries(q ?? {}).filter(([, v]) => v !== undefined && v !== '' && v !== null));
// A thin typed GET/POST: the paths that came with 1.73.0 are not in the generated schema yet.
const get = <T,>(path: string, query?: Record<string, unknown>) =>
  unwrapMf((mfApi as never as { GET: (p: string, o: unknown) => Raw<T> }).GET(path, { params: { query: clean(query) } }));
const post = <T,>(path: string, params: Record<string, string>, body: unknown) =>
  unwrapMf((mfApi as never as { POST: (p: string, o: unknown) => Raw<T> }).POST(path, { params: { path: params, header: { 'Idempotency-Key': newIdempotencyKey() } }, body }));

// ---- people for the filters -----------------------------------------------------------------------------------------
export const useMfBranches = () => useQuery({ queryKey: [K, 'branches'], staleTime: 5 * 60_000, queryFn: async () => (await get<{ items: BranchRef[] }>('/mf/branches')).items });
export const useMfFieldStaff = (branchId?: string) =>
  useQuery({ queryKey: [K, 'staff', branchId ?? ''], staleTime: 5 * 60_000, queryFn: async () => (await get<{ items: PersonRef[] }>('/mf/users', { role: 'mf_field_staff', branchId, limit: 100 })).items });

// ---- promises -------------------------------------------------------------------------------------------------------
export type PromiseStatus = 'open' | 'kept' | 'partially_kept' | 'broken' | 'resolved' | 'cancelled' | 'superseded';
export const PROMISE_STATUSES: PromiseStatus[] = ['open', 'kept', 'partially_kept', 'broken', 'resolved', 'cancelled', 'superseded'];
export const CANCEL_CODES = ['customer_asked', 'wrong_amount', 'wrong_date', 'member_unreachable', 'entered_by_mistake', 'other'] as const;
export const RESOLVE_CODES = ['paid_outside_app', 'rescheduled', 'member_unreachable', 'waived', 'other'] as const;

export interface MfPromiseRow {
  id: string;
  clientId: string;
  customerId: string;
  loanId?: string;
  branchId?: string;
  customer?: MemberRef;
  branch?: BranchRef;
  createdBy?: PersonRef;
  promisedDate: string;
  promisedAmountPoisha: number;
  paidTowardPoisha: number;
  shortfallPoisha?: number;
  daysLate?: number;
  status: PromiseStatus;
  attempt?: number;
  followUpOf?: string;
  followUpId?: string | null;
  chainRootId?: string;
  note?: string;
  createdAt?: string;
  closedAt?: string | null;
  cancelReason?: string;
  reasonCode?: string;
  cancelledBy?: PersonRef;
  resolveNote?: string;
  resolvedBy?: PersonRef;
  resolvedAt?: string | null;
  resolvedFrom?: string | null;
}
export interface MfPromiseDetail extends MfPromiseRow { chain: MfPromiseRow[] }
export interface PromiseSummary {
  counts: Record<PromiseStatus, number>;
  total: number;
  openToday: number;
  dueThisWeek: number;
  noFollowUp: number;
  keptRatePct: number | null;
  judgedPromisedPoisha: number;
  judgedCollectedPoisha: number;
}
/** The filters shared by the list and the counts; `status` is a comma list and only the list takes it. */
export interface PromiseFilters { from?: string; to?: string; branchId?: string; userId?: string; q?: string }
export interface PromiseListFilters extends PromiseFilters { status?: string; noFollowUp?: boolean; cursor?: string; limit?: number }

const promiseQuery = (f: PromiseListFilters) => ({ ...f, noFollowUp: f.noFollowUp ? 'true' : undefined, limit: f.limit ?? 25 });

export const usePromises = (f: PromiseListFilters) =>
  useQuery({ queryKey: [K, 'promises', f], placeholderData: keepPreviousData, queryFn: () => get<Page<MfPromiseRow>>('/mf/promises', promiseQuery(f)) });
export const usePromiseSummary = (f: PromiseFilters) =>
  useQuery({ queryKey: [K, 'promise-summary', f], placeholderData: keepPreviousData, queryFn: () => get<PromiseSummary>('/mf/promises/summary', f as Record<string, unknown>) });
export const usePromise = (id: string | null) =>
  useQuery({ queryKey: [K, 'promise', id], enabled: !!id, queryFn: () => get<MfPromiseDetail>(`/mf/promises/${id}`) });

/** Every row of the current filters for the CSV (pages of 100, at most 2 000 rows). */
export async function fetchAllPromises(f: PromiseListFilters): Promise<MfPromiseRow[]> {
  const out: MfPromiseRow[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 20; i++) {
    const r = await get<Page<MfPromiseRow>>('/mf/promises', promiseQuery({ ...f, cursor, limit: 100 }));
    out.push(...r.items);
    if (!r.nextCursor) break;
    cursor = r.nextCursor;
  }
  return out;
}

export function usePromiseActions() {
  const qc = useQueryClient();
  const done = () => { void qc.invalidateQueries({ queryKey: [K] }); void qc.invalidateQueries({ queryKey: ['mf-customers'] }); void qc.invalidateQueries({ queryKey: ['mf-reports'] }); };
  return {
    cancel: useMutation({ mutationFn: (v: { id: string; reason: string; reasonCode?: string }) => post<MfPromiseRow>('/mf/promises/{id}/cancel', { id: v.id }, { reason: v.reason, ...(v.reasonCode ? { reasonCode: v.reasonCode } : {}) }), onSuccess: done }),
    resolve: useMutation({ mutationFn: (v: { id: string; note: string; reasonCode?: string }) => post<MfPromiseRow>('/mf/promises/{id}/resolve', { id: v.id }, { note: v.note, ...(v.reasonCode ? { reasonCode: v.reasonCode } : {}) }), onSuccess: done }),
    // `clientId` is made once per dialog by the caller, so a retry cannot make two promises
    followUp: useMutation({
      mutationFn: (v: { clientId: string; customerId: string; loanId: string; followUpOf: string; promisedDate: string; promisedAmountPoisha: number; note?: string }) =>
        post<MfPromiseRow>('/mf/promises', {}, v),
      onSuccess: done,
    }),
  };
}

// ---- visits ---------------------------------------------------------------------------------------------------------
export interface MfVisitRow {
  id: string;
  customerId: string;
  customer?: MemberRef;
  branch?: BranchRef;
  user: PersonRef;
  checkInAt: string;
  checkOutAt?: string;
  outcome: string;
  note?: string;
  geo?: { lat: number; lng: number; accuracyM?: number; mock?: boolean };
  distanceToPinM?: number;
  flags?: string[];
  photos?: { mediaId: string }[];
}
export interface VisitFilters { from?: string; to?: string; branchId?: string; userId?: string; flag?: string }
export interface VisitSummary { total: number; byOutcome: Record<string, number>; staff: number; members: number; flagged: number; farFromPin: number; noLocation: number }
export const useVisits = (f: VisitFilters & { outcome?: string; cursor?: string; limit?: number }) =>
  useQuery({ queryKey: [K, 'visits', f], placeholderData: keepPreviousData, queryFn: () => get<Page<MfVisitRow>>('/mf/visits', { ...f, limit: f.limit ?? 25 }) });
export const useVisitSummary = (f: VisitFilters) =>
  useQuery({ queryKey: [K, 'visit-summary', f], placeholderData: keepPreviousData, queryFn: () => get<VisitSummary>('/mf/visits/summary', f as Record<string, unknown>) });
export async function fetchAllVisits(f: VisitFilters & { outcome?: string }): Promise<MfVisitRow[]> {
  const out: MfVisitRow[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 20; i++) {
    const r = await get<Page<MfVisitRow>>('/mf/visits', { ...f, cursor, limit: 100 });
    out.push(...r.items);
    if (!r.nextCursor) break;
    cursor = r.nextCursor;
  }
  return out;
}

// ---- pin approvals --------------------------------------------------------------------------------------------------
export interface MfPinRow {
  id: string;
  customerId: string;
  customer?: MemberRef;
  branch?: BranchRef;
  status: 'pending' | 'approved' | 'rejected' | 'superseded';
  method: 'gps' | 'map';
  point: { lat: number; lng: number };
  currentPoint?: { lat: number; lng: number } | null;
  distanceM?: number;
  accuracyM?: number;
  mock?: boolean;
  proposedBy?: PersonRef;
  createdAt?: string;
  decidedBy?: PersonRef;
  decidedAt?: string;
  reason?: string;
}
export interface PinFilters { status?: string; branchId?: string; userId?: string }
export const usePins = (f: PinFilters) =>
  useQuery({ queryKey: [K, 'pins', f], placeholderData: keepPreviousData, queryFn: () => get<{ items: MfPinRow[]; counts?: Record<string, number> }>('/mf/pin-proposals', f as Record<string, unknown>) });

export function usePinDecision() {
  const qc = useQueryClient();
  return useMutation({
    // Not optimistic: the queue shows the server's answer; one key per decision.
    mutationFn: ({ id, decision, reason }: { id: string; decision: 'approve' | 'reject'; reason?: string }) =>
      post<MfPinRow>('/mf/pin-proposals/{id}/decision', { id }, { decision, ...(reason ? { reason } : {}) }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: [K] }); void qc.invalidateQueries({ queryKey: ['mf-customers'] }); },
  });
}

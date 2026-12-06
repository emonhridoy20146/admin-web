import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import type { components } from '@/shared/api/schema';
import { useMfSession } from '@/shared/auth/mf-session';
import type { Lookups } from '../model/detail';
import { useSamityNames } from './samity';

type S = components['schemas'];
export type MfCollectionRow = S['MfCollection'];
export type MfVisitRow = S['MfVisit'];
export type MfNoteRow = S['MfNote'];
export type MfPromiseRow = S['MfPromise'];
export type MfPinProposalRow = S['MfPinProposal'];
export type MfScheduleLine = { seq: number; dueDate: string; amountPoisha: number; paidPoisha: number; status: string };
export type MfHistoryRow = { id: string; at: string; actor?: { id: string }; action: string; before?: unknown; after?: unknown };
export type MfTimelineRow = { kind: string; at: string; summary: string; ref?: string; by?: { id: string; name: { bn?: string; en?: string } } };
const K = 'mf-customers';

interface Page<T> { items: T[]; nextCursor?: string | null }

/** A cursor-paged list of one member's rows (`customerId` is a server filter on these collections). */
function useMemberList<T>(kind: string, path: '/mf/collections' | '/mf/visits' | '/mf/promises', customerId: string | null, enabled = true) {
  return useInfiniteQuery({
    queryKey: [K, kind, customerId],
    enabled: !!customerId && enabled,
    initialPageParam: '' as string,
    queryFn: async ({ pageParam }) => (await unwrapMf(mfApi.GET(path, { params: { query: { customerId: customerId!, limit: 50, ...(pageParam ? { cursor: pageParam } : {}) } as never } }))) as unknown as Page<T>,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
}
export const useMemberCollections = (id: string | null, on = true) => useMemberList<MfCollectionRow>('collections', '/mf/collections', id, on);
export const useMemberVisits = (id: string | null, on = true) => useMemberList<MfVisitRow>('visits', '/mf/visits', id, on);
export const useMemberPromises = (id: string | null, on = true) => useMemberList<MfPromiseRow>('promises', '/mf/promises', id, on);

export const useMemberNotes = (id: string | null, on = true) =>
  useInfiniteQuery({
    queryKey: [K, 'notes', id],
    enabled: !!id && on,
    initialPageParam: '' as string,
    queryFn: async ({ pageParam }) => (await unwrapMf(mfApi.GET('/mf/customers/{id}/notes', { params: { path: { id: id! }, query: (pageParam ? { cursor: pageParam } : {}) as never } }))) as unknown as Page<MfNoteRow>,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });

/** Pin proposals of this member: the server lists them by branch/status, so they are filtered here (the newest 200). */
export const useMemberPinProposals = (id: string | null, on = true) =>
  useQuery({
    queryKey: [K, 'pin-proposals', id],
    enabled: !!id && on,
    queryFn: async () => {
      const r = (await unwrapMf(mfApi.GET('/mf/pin-proposals', {}))) as unknown as { items: MfPinProposalRow[] };
      return r.items.filter((p) => p.customerId === id);
    },
  });

export const useLoanSchedule = (loanId: string | null) =>
  useQuery({
    queryKey: [K, 'schedule', loanId],
    enabled: !!loanId,
    queryFn: async () => (await unwrapMf(mfApi.GET('/mf/loans/{id}/schedule', { params: { path: { id: loanId! } } }))) as unknown as { lines: MfScheduleLine[]; expectedByTodayPoisha: number; arrearsPoisha: number; missedCount: number },
  });

/** Names for ids in the change history (branches from my session, staff from the users list when I may read it). */
export function useNameLookups(locale: 'bn' | 'en', canUsers: boolean): Lookups {
  const branches = useMfSession((s) => s.me?.branches) ?? [];
  const users = useQuery({
    queryKey: [K, 'staff-names'],
    enabled: canUsers,
    retry: false,
    staleTime: 300_000,
    queryFn: async () => (await unwrapMf(mfApi.GET('/mf/users', { params: { query: { limit: 100 } as never } }))) as unknown as { items: { id: string; name: { bn?: string; en?: string } }[] },
  });
  const samityName = useSamityNames();
  const nm = (n: { bn?: string; en?: string } | undefined) => (locale === 'en' ? n?.en || n?.bn : n?.bn || n?.en) || null;
  return {
    branch: (id) => nm(branches.find((b) => b.id === id)?.name),
    user: (id) => nm(users.data?.items.find((u) => u.id === id)?.name),
    samity: samityName,
  };
}

export function useMemberMutations(id: string) {
  const qc = useQueryClient();
  const done = () => void qc.invalidateQueries({ queryKey: [K] });
  return {
    addPhones: useMutation({ mutationFn: (numbers: { number: string; label: string; of: string }[]) => unwrapMf(mfApi.POST('/mf/customers/{id}/phones', { params: { path: { id } }, body: { numbers } })), onSuccess: done }),
    removePhone: useMutation({ mutationFn: (number: string) => unwrapMf(mfApi.DELETE('/mf/customers/{id}/phones/{number}', { params: { path: { id, number } } })), onSuccess: done }),
    assign: useMutation({ mutationFn: (assigneeId: string | null) => unwrapMf(mfApi.PUT('/mf/customers/{id}/assignee', { params: { path: { id } }, body: { assigneeId } })), onSuccess: done }),
    setPin: useMutation({ mutationFn: (p: { lat: number; lng: number }) => unwrapMf(mfApi.POST('/mf/customers/{id}/location', { params: { path: { id } }, body: p })), onSuccess: done }),
    deletePin: useMutation({ mutationFn: (reason: string) => unwrapMf(mfApi.DELETE('/mf/customers/{id}/location', { params: { path: { id } }, body: { reason } })), onSuccess: done }),
    decide: useMutation({
      mutationFn: ({ proposalId, decision, reason }: { proposalId: string; decision: 'approve' | 'reject'; reason?: string }) => unwrapMf(mfApi.POST('/mf/pin-proposals/{id}/decision', { params: { path: { id: proposalId } }, body: { decision, reason } })),
      onSuccess: done,
    }),
  };
}

export const useStaffOptions = (enabled: boolean) =>
  useQuery({
    queryKey: [K, 'staff'],
    enabled,
    retry: false,
    queryFn: async () => (await unwrapMf(mfApi.GET('/mf/users', { params: { query: { role: 'mf_field_staff', limit: 100 } as never } }))) as unknown as { items: { id: string; name: { bn?: string; en?: string }; employeeCode?: string; active?: boolean }[] },
  });
